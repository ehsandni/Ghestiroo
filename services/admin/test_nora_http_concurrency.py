"""A real single Uvicorn loop must stay responsive while SQL row writers queue."""
import asyncio
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import httpx


def test_parallel_workbooks_presence_and_schema_do_not_block_the_server_loop(tmp_path):
    root=Path(__file__).resolve().parents[2]
    with socket.socket() as listener:
        listener.bind(('127.0.0.1',0));port=listener.getsockname()[1]
    env={**os.environ,'NORA_TEST_PORT':str(port),'PYTHONPATH':str(root)}
    origin=f'http://127.0.0.1:{port}'
    headers={'authorization':'Bearer '+'s'*64,'x-nora-connection':'b'*32,'x-nora-subject':'1'*36,'x-nora-branch':'2'*36,'x-nora-name':'Synthetic'}
    with (tmp_path/'uvicorn.log').open('w') as log:
        process=subprocess.Popen([sys.executable,'tests/nora/server.py'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT)
        try:
            deadline=time.monotonic()+40
            while time.monotonic()<deadline:
                assert process.poll() is None,'Synthetic server exited'
                try:
                    if httpx.get(origin+'/admin/integration/nora/v1/capabilities',headers=headers,timeout=1).status_code==200:break
                except httpx.HTTPError:pass
                time.sleep(.1)
            else:raise AssertionError('Synthetic server did not start')
            async def exercise():
                async with httpx.AsyncClient(base_url=origin,timeout=8) as client:
                    for _ in range(3):
                        responses=await asyncio.gather(*[
                            client.post('/admin/integration/nora/v1/workspace',headers=headers,json={'action':action,'kind':'hotels',**({'format':'advanced'} if action=='template' else {})})
                            for action in ['template','schema','list','template','schema']
                        ],client.get('/admin/integration/nora/v1/presence',headers=headers),client.post('/admin/integration/presence/heartbeat',headers={'origin':origin},json={'browser':'c'*64,'section':'home'}))
                        assert all(r.status_code==200 for r in responses),[(r.status_code,r.text[:200]) for r in responses if r.status_code!=200]
            asyncio.run(exercise())
        finally:
            process.terminate()
            try:process.wait(timeout=8)
            except subprocess.TimeoutExpired:process.kill();process.wait(timeout=5)
