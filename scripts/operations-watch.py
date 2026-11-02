#!/usr/bin/env python3
"""Host-side watchdog; no public endpoint or Docker socket exposed to the website."""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import urllib.request
from uuid import uuid4

SERVICES = ("db", "admin-api", "ghestiroo_dev", "public-delivery")
FINANCE = '''
import json
from sqlalchemy import text
from services.admin.db import engine
with engine.begin() as db:
 db.execute(text("SET TRANSACTION READ ONLY"))
 db.execute(text("SET LOCAL statement_timeout = '3s'"))
 counts = dict(review=db.scalar(text("SELECT count(*) FROM gateway_attempts WHERE status='review'")),
 stale=db.scalar(text("SELECT count(*) FROM gateway_attempts WHERE status IN ('created','pending') AND created_at < CURRENT_TIMESTAMP - INTERVAL '30 minutes'")),
 mismatch=db.scalar(text("SELECT count(*) FROM gateway_attempts g LEFT JOIN finance_payments p ON p.id=g.payment_id JOIN installment_cases c ON c.id=g.case_id WHERE g.status='verified' AND (p.id IS NULL OR p.status<>'approved' OR p.case_id<>g.case_id OR p.amount<>g.amount OR g.amount<>c.down_payment OR g.currency<>'IRT')")))
 print(json.dumps(counts))
'''


def command(args, *, input=None):
    result = subprocess.run(args, input=input, capture_output=True, text=True, timeout=20)
    if result.returncode:
        raise RuntimeError("operational command failed")
    return result.stdout


def collect(project, health_url, disk_path):
    faults, details = {}, {}
    disk = shutil.disk_usage(disk_path)
    details["disk_percent"] = round(100 * (disk.total-disk.free)/disk.total, 1)
    if details["disk_percent"] >= 85:
        faults["disk"] = "disk usage >=85%"
    try:
        with urllib.request.urlopen(health_url, timeout=6) as response:
            health = json.load(response)
        if health.get("status") != "ok":
            raise ValueError("unhealthy")
    except Exception:
        faults["health"] = "website readiness probe failed"
    try:
        ids = command(["docker", "ps", "-aq", "--filter", "label=com.docker.compose.project="+project]).split()
        containers = json.loads(command(["docker", "inspect", *ids])) if ids else []
        selected = {}
        for item in containers:
            service = item["Config"]["Labels"].get("com.docker.compose.service")
            if service in SERVICES:
                selected[service] = item
        for service in SERVICES:
            item = selected.get(service)
            if not item or not item["State"]["Running"] or item["State"].get("Health", {}).get("Status") != "healthy":
                faults["service:"+service] = "service stopped or unhealthy: "+service
        details["restarts"] = {name:item["RestartCount"] for name,item in selected.items()}
        admin = selected.get("admin-api")
        if admin and admin["State"]["Running"]:
            finance = json.loads(command(["docker", "exec", "-i", admin["Id"], "python", "-"], input=FINANCE))
            details["finance"] = finance
            for name,count in finance.items():
                if count:
                    faults["finance:"+name] = "financial reconciliation required: "+name+" count="+str(count)
            logs = command_logs(admin["Id"])
            metrics = []
            for line in logs.splitlines():
                pos=line.find('{"event": "http_request"')
                if pos < 0: continue
                try: metrics.append(json.loads(line[pos:]))
                except ValueError: pass
            errors=sum(row.get("status",0)>=500 for row in metrics)
            details["http_5xx_5m"] = errors
            if errors >= 3: faults["http_errors"] = "3 or more backend HTTP 5xx responses in 5 minutes"
            durations = sorted(row.get("duration_ms", 0) for row in metrics)
            if durations:
                details["http_p95_ms_5m"] = durations[min(len(durations)-1, int(len(durations)*0.95))]
                if len(durations) >= 20 and details["http_p95_ms_5m"] >= 5000:
                    faults["latency"] = "backend HTTP p95 latency >=5 seconds"
    except Exception:
        faults["inspection"] = "container, database or financial inspection failed"
    try:
        details["load_per_cpu"]=round(os.getloadavg()[0]/(os.cpu_count() or 1),2)
        if details["load_per_cpu"]>=2: faults["cpu"]="host load >=2 per CPU"
    except (AttributeError,OSError): pass
    try:
        memory = {line.split(':')[0]:int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith(('MemTotal:', 'MemAvailable:'))}
        details["memory_percent"] = round(100*(1-memory['MemAvailable']/memory['MemTotal']),1)
        if details["memory_percent"] >= 92: faults["memory"] = "host memory usage >=92%"
    except (OSError, ValueError, KeyError): pass
    return faults, details


def command_logs(identifier):
    result = subprocess.run(["docker","logs","--since","5m","--tail","2000",identifier], capture_output=True, text=True, timeout=15)
    if result.returncode: raise RuntimeError("cannot inspect logs")
    return result.stdout + result.stderr


def update(previous, faults, now):
    state, events = {}, []
    for key in sorted(set(previous)|set(faults)):
        old=previous.get(key,{})
        if key not in faults:
            if old.get("alerted"): events.append(dict(kind="recovery",key=key,message="condition recovered"))
            continue
        count=old.get("count",0)+1
        alert=count>=3 and (not old.get("alerted") or now-old.get("last_alert",0)>=1800)
        entry={"count":count,"alerted":old.get("alerted",False) or alert,"last_alert":now if alert else old.get("last_alert",0)}
        state[key]=entry
        if alert: events.append(dict(kind="failure",key=key,message=faults[key]))
    return state,events


def save_state(directory, document):
    temporary = directory/'state.tmp'
    with open(temporary, 'w', encoding='utf-8', opener=lambda p, f: os.open(p, f, 0o600)) as stream:
        json.dump(document, stream, indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    os.chmod(temporary, 0o600)
    temporary.replace(directory/'state.json')


def deliver(pending, webhook):
    """At-least-once delivery; receiver can deduplicate using event_id."""
    remaining = []
    for index, payload in enumerate(pending):
        try:
            if not webhook.startswith('https://'): raise ValueError('HTTPS required')
            request = urllib.request.Request(webhook, data=json.dumps(payload).encode(), headers={'Content-Type':'application/json'}, method='POST')
            with urllib.request.urlopen(request, timeout=5) as response:
                if not 200 <= response.status < 300: raise ValueError('delivery rejected')
        except Exception:
            remaining.append(payload)
            print(json.dumps({"event":"alert_delivery_failed","key":payload['key']}), flush=True)
            # Avoid unbounded runtime when the destination is down. Keep the
            # remaining recovery and failure events for the next invocation.
            remaining.extend(pending[index+1:])
            break
    return remaining


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--project',default='ghestiroo')
    parser.add_argument('--health-url',default='http://127.0.0.1:3030/api/health')
    parser.add_argument('--state-dir',default='/var/lib/ghestiroo-watch')
    parser.add_argument('--disk-path',default='/opt/ghestiroo')
    args=parser.parse_args()
    directory=Path(args.state_dir);directory.mkdir(parents=True,exist_ok=True,mode=0o700)
    os.chmod(directory, 0o700)
    statefile=directory/'state.json'
    try: previous=json.loads(statefile.read_text())
    except FileNotFoundError: previous={}
    except (ValueError, OSError):
        print(json.dumps({"event":"watch_state_unreadable"}), flush=True)
        return 1
    faults,details=collect(args.project,args.health_url,args.disk_path)
    restarts=details.get('restarts',{})
    for service,count in restarts.items():
        if count>previous.get('restarts',{}).get(service,count): faults['restart:'+service]='container restarted: '+service
    stamp=time.time();conditions,events=update(previous.get('conditions',{}),faults,stamp)
    # Restart events need immediate logging even if the next probe is healthy.
    for service,count in restarts.items():
        if count>previous.get('restarts',{}).get(service,count): events.append(dict(kind='failure',key='restart:'+service,message='container restarted: '+service))
    webhook=os.getenv('GHESTIROO_ALERT_WEBHOOK','')
    pending = previous.get('pending_events', []) if webhook else []
    for event in events:
        payload={"event":"operations_alert","event_id":uuid4().hex,"at":dt.datetime.now(dt.timezone.utc).isoformat(),"project":args.project,**event}
        print(json.dumps(payload),flush=True)
        if webhook: pending.append(payload)
    document=dict(at=dt.datetime.now(dt.timezone.utc).isoformat(),status='degraded' if faults else 'ok',faults=faults,details=details,conditions=conditions,restarts=restarts,external_alerts_configured=bool(webhook),pending_events=pending)
    # Persist before attempting external delivery so an interrupted POST cannot
    # lose an event. Retried POSTs carry the same event_id.
    save_state(directory, document)
    if webhook:
        document['pending_events'] = deliver(pending[:10], webhook) + pending[10:]
        save_state(directory, document)
    print(json.dumps({"event":"operations_probe","status":document['status'],"fault_keys":sorted(faults)}),flush=True)
    return 1 if faults else 0

if __name__=='__main__': raise SystemExit(main())
