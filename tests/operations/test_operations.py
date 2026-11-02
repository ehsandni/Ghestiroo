"""Host tooling contracts: no real Docker, production DB or webhook access."""
import importlib.util
import json
from pathlib import Path
import sys
import types

import pytest

ROOT = Path(__file__).resolve().parents[2]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_watch_failure_threshold_reminders_and_recovery():
    watch = load('operations-watch')
    state, events = {}, []
    for second in (0, 60):
        state, events = watch.update(state, {'health':'down'}, second)
        assert not events
    state, events = watch.update(state, {'health':'down'}, 120)
    assert events == [{'kind':'failure','key':'health','message':'down'}]
    state, events = watch.update(state, {'health':'down'}, 180)
    assert not events
    state, events = watch.update(state, {'health':'down'}, 1920)
    assert events[0]['kind'] == 'failure'
    state, events = watch.update(state, {}, 1980)
    assert not state and events[0]['kind'] == 'recovery'
    assert watch.update({}, {}, 2040) == ({}, [])


def test_webhook_failure_preserves_recovery_and_following_events(monkeypatch, tmp_path):
    watch = load('operations-watch')
    def unavailable(*args, **kwargs): raise OSError('offline')
    monkeypatch.setattr(watch.urllib.request, 'urlopen', unavailable)
    events = [{'event_id':'one','key':'health','kind':'recovery'}, {'event_id':'two','key':'disk','kind':'failure'}]
    assert watch.deliver(events, 'https://alerts.test/hook') == events
    watch.save_state(tmp_path, {'pending_events':events})
    assert json.loads((tmp_path/'state.json').read_text())['pending_events'] == events
    class Response:
        status = 202
        def __enter__(self): return self
        def __exit__(self, *args): pass
    monkeypatch.setattr(watch.urllib.request, 'urlopen', lambda *a, **kw: Response())
    assert watch.deliver(events, 'https://alerts.test/hook') == []


def test_http_webhook_refused_without_request(monkeypatch):
    watch = load('operations-watch')
    def forbidden(*args, **kwargs): pytest.fail('HTTP destination must not be requested')
    monkeypatch.setattr(watch.urllib.request, 'urlopen', forbidden)
    events = [{'key':'health','event_id':'one'}]
    assert watch.deliver(events, 'http://alerts.test') == events


@pytest.fixture
def release(monkeypatch):
    # The release tool is Linux-only; only its orchestration is tested on Windows.
    if sys.platform == 'win32':
        monkeypatch.setitem(sys.modules, 'fcntl', types.SimpleNamespace(flock=lambda *a: None, LOCK_EX=1, LOCK_NB=4))
    return load('release-compose')


def release_host(release, monkeypatch, tmp_path, *, failure=None):
    calls = []
    config = {'services':{s:{'image':'old-'+s, 'build':'.'} for s in (*release.APP_SERVICES, 'db')}, 'volumes':{'keep':{'external':True}}}
    def run(args, **kwargs):
        calls.append(args)
        if args[-3:] == ['config','--format','json']: return json.dumps(config)
        if 'ps' in args: return 'container-' + args[-1]
        if args[:2] == ['docker','inspect']:
            return json.dumps([{'Image':'sha256:old','State':{'Running':True,'Health':{'Status':'healthy'}},
                'Config':{'Env':['PRESERVE=actual'],'Cmd':['server'],'Entrypoint':None}}])
        if args[:3] == ['docker','image','inspect']: return json.dumps([{'Id':'sha256:new'}])
        if args[:2] == ['docker','cp']:
            Path(args[-1]).write_bytes(b'disposable-test-backup')
        if 'up' in args and failure == 'start' and 'candidate.json' in ' '.join(args):
            raise RuntimeError('unhealthy')
        return ''
    monkeypatch.setattr(release, 'run', run)
    schema_calls = []
    def schema(args):
        schema_calls.append(args)
        return 'changed' if failure == 'schema' and len(schema_calls)>1 else 'head-before'
    monkeypatch.setattr(release, 'schema', schema)
    def health(url):
        if failure == 'health' and len([c for c in calls if 'up' in c]) == 1: raise RuntimeError('not ready')
    monkeypatch.setattr(release, 'healthy', health)
    images = tmp_path/'images.json';images.write_text(json.dumps({'admin-api':'candidate:test'}))
    monkeypatch.setattr(sys, 'argv', ['release-compose.py','deploy','--state-dir',str(tmp_path/'state'),
        '--env-file',str(tmp_path/'env'),'-f',str(tmp_path/'compose.yaml'),'--images',str(images)])
    return calls


@pytest.mark.parametrize('failure', ['start','health'])
def test_failed_release_restores_images_and_preserves_volumes(release, monkeypatch, tmp_path, failure):
    calls = release_host(release, monkeypatch, tmp_path, failure=failure)
    with pytest.raises(RuntimeError, match='prior healthy application restored'): release.main()
    ups = [c for c in calls if 'up' in c]
    assert len(ups) == 2 and 'previous.json' in ' '.join(ups[-1])
    assert all('--no-deps' in c and '--wait' in c and 'db' not in c for c in ups)
    assert not any('down' in c for c in calls)
    directory = next(p for p in (tmp_path/'state').iterdir() if p.is_dir())
    before = json.loads((directory/'previous.json').read_text())
    assert before['services']['admin-api']['image'] == 'sha256:old'
    assert before['services']['admin-api']['environment'] == {'PRESERVE':'actual'}
    assert before['volumes'] == {'keep':{'external':True}}
    assert (directory/'database.dump').exists()
    assert next(i for i,c in enumerate(calls) if c[:2]==['docker','cp']) < next(i for i,c in enumerate(calls) if 'up' in c)


def test_schema_change_never_blindly_restores_database(release, monkeypatch, tmp_path):
    calls = release_host(release, monkeypatch, tmp_path, failure='schema')
    with pytest.raises(RuntimeError, match='database not overwritten'): release.main()
    assert len([c for c in calls if 'up' in c]) == 1
    assert not any('pg_restore' in ' '.join(c) for c in calls)


def test_successful_release_has_immutable_rollback_snapshot(release, monkeypatch, tmp_path):
    calls = release_host(release, monkeypatch, tmp_path)
    release.main()
    directory = next(p for p in (tmp_path/'state').iterdir() if p.is_dir())
    candidate = json.loads((directory/'candidate.json').read_text())
    assert candidate['services']['admin-api']['image'] == 'sha256:new'
    assert candidate['services']['admin-api']['logging']['options'] == {'max-size':'20m','max-file':'5'}
    assert candidate['services']['ghestiroo_dev']['image'] == 'sha256:old'
    assert len([c for c in calls if c[:3] == ['docker','image','tag']]) == 3
