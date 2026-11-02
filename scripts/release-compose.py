#!/usr/bin/env python3
"""Immutable image promotion and rollback on one existing Compose host.

Private rendered configuration is saved mode 0600 (contains runtime secrets).
Never downgrade a database or replace volumes. Schema migrations are a separate,
backed-up maintenance action, and rollback refuses a changed migration head.
"""
import argparse
import copy
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import urllib.request

APP_SERVICES=('admin-api','ghestiroo_dev','public-delivery')


def run(args, *, stdout=True):
    result=subprocess.run(args,capture_output=True,text=True,timeout=240)
    if result.returncode: raise RuntimeError('operation failed: '+args[0]+' (diagnostics withheld to protect secrets)')
    return result.stdout if stdout else None


def private_json(path,data):
    with open(path,'w',encoding='utf-8',opener=lambda p,f:os.open(p,f,0o600)) as stream: json.dump(data,stream,indent=2)
    os.chmod(path,0o600)


def schema(compose):
    return run(compose+['exec','-T','db','sh','-c',"psql -U \"$POSTGRES_USER\" -d \"$POSTGRES_DB\" -Atqc 'SELECT version_num FROM alembic_version ORDER BY version_num'"]).strip()


def healthy(url):
    with urllib.request.urlopen(url,timeout=8) as response:
        if response.status!=200 or json.load(response).get('status')!='ok': raise RuntimeError('readiness failed')


def frozen_configuration(compose):
    config=json.loads(run(compose+['config','--format','json']))
    for service in APP_SERVICES:
        identifiers=run(compose+['ps','-q',service]).split()
        if len(identifiers)!=1: raise RuntimeError('expected one existing container: '+service)
        item=json.loads(run(['docker','inspect',identifiers[0]]))[0]
        if not item['State']['Running'] or item['State'].get('Health',{}).get('Status')!='healthy':
            raise RuntimeError('current service must be healthy before release: '+service)
        expected = set()
        for mount in config['services'][service].get('volumes', []):
            source = mount.get('source')
            if mount['type'] == 'volume':
                source = config.get('volumes', {}).get(source, {}).get('name', source)
            expected.add((mount['type'], source, mount['target'], not mount.get('read_only', False)))
        actual = {(m['Type'], m.get('Name') if m['Type']=='volume' else m['Source'], m['Destination'], m['RW']) for m in item.get('Mounts', [])}
        if expected != actual:
            raise RuntimeError('rendered mounts differ from live state; review configuration before release: '+service)
        config['services'][service]['image']=item['Image']
        config['services'][service].pop('build',None)
        config['services'][service]['environment']=dict(value.split('=',1) for value in item['Config']['Env'])
        config['services'][service]['command']=item['Config']['Cmd']
        config['services'][service]['entrypoint']=item['Config']['Entrypoint']
        config['services'][service]['labels']={key:value for key,value in item['Config'].get('Labels',{}).items() if not key.startswith('com.docker.compose.')}
        logging = item.get('HostConfig', {}).get('LogConfig', {})
        if logging.get('Type'):
            config['services'][service]['logging'] = {'driver':logging['Type'], 'options':logging.get('Config') or {}}
    return config


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['snapshot','deploy','rollback'])
    parser.add_argument('--project',default='ghestiroo')
    parser.add_argument('--env-file',default='/opt/ghestiroo/.env.compose.local')
    parser.add_argument('-f','--file',action='append',required=True)
    parser.add_argument('--state-dir',default='/var/lib/ghestiroo-releases')
    parser.add_argument('--release',help='snapshot ID for rollback')
    parser.add_argument('--images',help='JSON file mapping application services to built images')
    parser.add_argument('--health-url',default='http://127.0.0.1:3030/api/health')
    parser.add_argument('--wait-timeout',type=int,default=120)
    args=parser.parse_args()
    if not 5 <= args.wait_timeout <= 180: raise RuntimeError('wait timeout must be 5..180 seconds')
    root=Path(args.state_dir);root.mkdir(parents=True,exist_ok=True,mode=0o700);os.chmod(root,0o700)
    lock=open(root/'release.lock','w');fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    compose=['docker','compose','-p',args.project,'--env-file',str(Path(args.env_file).resolve())]
    for path in args.file: compose+=['-f',str(Path(path).resolve())]
    run(compose+['config','--quiet'])
    before_schema=schema(compose)
    if args.action=='rollback':
        if not args.release or not re.fullmatch(r'[0-9]{8}T[0-9]{12}Z',args.release): raise RuntimeError('valid snapshot ID required')
        directory=root/args.release
        manifest=json.loads((directory/'manifest.json').read_text())
        if manifest['project']!=args.project or manifest['schema']!=before_schema: raise RuntimeError('project or schema changed; automatic rollback refused')
        config=directory/'previous.json'
        target=['docker','compose','-p',args.project,'-f',str(config)]
        run(target+['config','--quiet'])
        run(target+['up','-d','--no-build','--no-deps','--pull','never','--wait','--wait-timeout',str(args.wait_timeout),*manifest['services']])
        healthy(args.health_url)
        print(json.dumps({'rollback':args.release,'status':'healthy'}));return
    stamp=dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    directory=root/stamp;directory.mkdir(mode=0o700)
    config=frozen_configuration(compose)
    previous=directory/'previous.json';private_json(previous,config)
    # Tags keep rollback images reachable by normal image-pruning operations.
    for service in APP_SERVICES:
        run(['docker','image','tag',config['services'][service]['image'],'ghestiroo-rollback/'+service+':'+stamp])
    private_json(directory/'manifest.json',dict(project=args.project,schema=before_schema,created_at=stamp,services=list(APP_SERVICES)))
    print(json.dumps({'snapshot':stamp,'schema':before_schema}),flush=True)
    if args.action=='snapshot': return
    if not args.images: raise RuntimeError('--images required for deployment')
    images=json.loads(Path(args.images).read_text())
    if not images or set(images)-set(APP_SERVICES): raise RuntimeError('only application services may be deployed')
    private_json(directory/'manifest.json',dict(project=args.project,schema=before_schema,created_at=stamp,services=sorted(images)))
    candidate=copy.deepcopy(config)
    for service,image in images.items():
        if not isinstance(image,str) or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_./:@-]{0,240}',image): raise RuntimeError('invalid image reference')
        candidate['services'][service]['image']=json.loads(run(['docker','image','inspect',image]))[0]['Id']
        logging = candidate['services'][service].setdefault('logging', {'driver':'json-file','options':{}})
        if logging['driver'] in {'json-file','local'}:
            logging.setdefault('options', {}).setdefault('max-size','20m')
            logging['options'].setdefault('max-file','5')
    path=directory/'candidate.json';private_json(path,candidate)
    target=['docker','compose','-p',args.project,'-f',str(path)]
    run(target+['config','--quiet'])
    # A backup is required even though this tool never runs migrations.
    dbid=run(compose+['ps','-q','db']).strip()
    dump='/tmp/ghestiroo-release-'+stamp+'.dump'
    run(['docker','exec',dbid,'sh','-c','pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f "$1"','sh',dump])
    run(['docker','cp',dbid+':'+dump,str(directory/'database.dump')]);os.chmod(directory/'database.dump',0o600)
    run(['docker','exec',dbid,'rm','-f',dump])
    try:
        run(target+['up','-d','--no-build','--no-deps','--pull','never','--wait','--wait-timeout',str(args.wait_timeout),*sorted(images)])
        if schema(target)!=before_schema: raise RuntimeError('unexpected schema change')
        healthy(args.health_url)
    except Exception:
        # Revert application images/config only; no blind database restore.
        if schema(target)!=before_schema: raise RuntimeError('schema changed: manual recovery required; database not overwritten')
        old=['docker','compose','-p',args.project,'-f',str(previous)]
        run(old+['up','-d','--no-build','--no-deps','--pull','never','--wait','--wait-timeout',str(args.wait_timeout),*sorted(images)]);healthy(args.health_url)
        raise RuntimeError('release failed; prior healthy application restored')
    print(json.dumps({'release':stamp,'status':'healthy','rollback_snapshot':stamp}))

if __name__=='__main__': main()
