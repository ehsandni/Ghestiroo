"""Linux Docker smoke: deliberately fail a DISPOSABLE release, prove rollback.

No production project/configuration is accepted. Requires an existing local
Python-containing image (e.g. the admin image); creates no persistent DB volume.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
from uuid import uuid4


def run(args, *, check=True):
    return subprocess.run(args, capture_output=True, text=True, timeout=180, check=check)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--image', required=True)
    parser.add_argument('--release-tool', required=True)
    args = parser.parse_args()
    project = 'ghestiroo_release_test_' + uuid4().hex[:10]
    bad = project + ':bad'
    server = "from http.server import BaseHTTPRequestHandler,HTTPServer\nclass H(BaseHTTPRequestHandler):\n def do_GET(self):\n  self.send_response(200);self.end_headers();self.wfile.write(b'{\"status\":\"ok\"}')\nHTTPServer(('0.0.0.0',8080),H).serve_forever()"
    with tempfile.TemporaryDirectory(prefix=project) as scratch:
        root = Path(scratch)
        config = {'services':{'db':{'image':'postgres:17-bookworm',
            'environment':{'POSTGRES_USER':'test','POSTGRES_PASSWORD':'disposable-only','POSTGRES_DB':'ghestiroo_admin_test_release'},
            'tmpfs':['/var/lib/postgresql/data'],
            'healthcheck':{'test':['CMD-SHELL','pg_isready -U test'],'interval':'1s','timeout':'1s','retries':30}}}}
        for service in ('admin-api','ghestiroo_dev','public-delivery'):
            config['services'][service] = {'image':args.image, 'entrypoint':['python'], 'command':['-c',server],
                'healthcheck':{'test':['CMD','python','-c',"import os;exit(int(os.path.exists('/release-probe-fail')))"],
                    'interval':'1s','timeout':'1s','retries':2,'start_period':'1s'}}
        config['services']['public-delivery']['ports'] = ['127.0.0.1::8080']
        file = root/'compose.json';file.write_text(json.dumps(config))
        env = root/'empty.env';env.touch()
        compose = ['docker','compose','-p',project,'-f',str(file)]
        try:
            run(compose+['up','-d','--wait','--wait-timeout','60'])
            run(compose+['exec','-T','db','psql','-U','test','-d','ghestiroo_admin_test_release','-c',
                "CREATE TABLE alembic_version(version_num varchar(64)); INSERT INTO alembic_version VALUES ('test-head'); CREATE TABLE keep_data(value text); INSERT INTO keep_data VALUES ('preserved');"])
            url = 'http://' + run(compose+['port','public-delivery','8080']).stdout.strip() + '/api/health'
            (root/'Dockerfile').write_text('FROM '+args.image+'\nUSER root\nRUN touch /release-probe-fail\nUSER app\n')
            run(['docker','build','-t',bad,str(root)])
            images = root/'images.json';images.write_text(json.dumps({'admin-api':bad}))
            command = ['python3',str(Path(args.release_tool).resolve()),'deploy','--project',project,'--env-file',str(env),
                '-f',str(file),'--state-dir',str(root/'releases'),'--health-url',url,'--images',str(images),'--wait-timeout','8']
            result = run(command, check=False)
            assert result.returncode != 0 and 'prior healthy application restored' in result.stderr, result.stderr
            admin = run(compose+['ps','-q','admin-api']).stdout.strip()
            restored = json.loads(run(['docker','inspect',admin]).stdout)[0]
            original = json.loads(run(['docker','image','inspect',args.image]).stdout)[0]['Id']
            assert restored['Image'] == original and restored['State']['Health']['Status'] == 'healthy'
            assert run(compose+['exec','-T','db','psql','-U','test','-d','ghestiroo_admin_test_release','-Atqc','SELECT value FROM keep_data']).stdout.strip() == 'preserved'
            snapshots = [p for p in (root/'releases').iterdir() if p.is_dir()]
            assert len(snapshots) == 1 and (snapshots[0]/'database.dump').stat().st_size > 0
            assert (snapshots[0]/'previous.json').stat().st_mode & 0o777 == 0o600
            print(json.dumps({'rollback_smoke':'passed','project':project,'data':'preserved'}))
        finally:
            run(compose+['down','--remove-orphans'],check=False)
            run(['docker','image','rm',bad],check=False)
            images = run(['docker','image','ls','--format','{{.Repository}}:{{.Tag}}']).stdout.splitlines()
            for image in images:
                if image.startswith('ghestiroo-rollback/') and any(p.name in image for p in (root/'releases').glob('*') if p.is_dir()):
                    run(['docker','image','rm',image],check=False)


if __name__ == '__main__': main()
