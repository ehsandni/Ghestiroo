#!/usr/bin/python3 -I
"""Root-owned Ghestiroo deployment entrypoint. JSON credentials arrive on stdin.

Install outside the runner workspace. Only releases from current GitHub main are
accepted. Runtime secrets remain on the server; subprocess output is captured.
"""
import base64
import copy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path("/opt/ghestiroo")
RUN_DIR = Path("/run")
REPO = "ehsandni/Ghestiroo"
PROJECT = "ghestiroo"
SERVICES = ("db", "admin-api", "ghestiroo_dev")
WRITERS = ("ghestiroo_dev", "admin-api")
VOLUME_TARGETS = {
    "db": {"/var/lib/postgresql/data"},
    "admin-api": {"/app/data/admin", "/website-data"},
    "ghestiroo_dev": {"/app/data"},
}
IMAGE_REPOS = {"web": "ghcr.io/ehsandni/ghestiroo-web", "admin": "ghcr.io/ehsandni/ghestiroo-admin"}


class DeployError(Exception):
    """A safe error message, containing no command output or secret values."""


def require(condition, message):
    if not condition:
        raise DeployError(message)


def private_write(path, value):
    with open(path, "w", encoding="utf-8", opener=lambda p, flags: os.open(p, flags, 0o600)) as stream:
        if isinstance(value, str):
            stream.write(value)
        else:
            json.dump(value, stream, indent=2)
    path.chmod(0o600)


def run(args, *, data=None, source=None, output=None, extra_env=None, timeout=300):
    child_env = {key: value for key, value in os.environ.items()
                 if not key.startswith(("DOCKER_", "COMPOSE_", "GIT_CONFIG"))}
    child_env["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
    child_env.update(extra_env or {})
    try:
        result = subprocess.run(args, input=data, stdin=source, stdout=output or subprocess.PIPE,
                                stderr=subprocess.PIPE, timeout=timeout, check=False, env=child_env)
    except (OSError, subprocess.TimeoutExpired):
        raise DeployError(f"{args[0]} could not complete; no subprocess output was published.") from None
    if result.returncode:
        raise DeployError(f"{args[0]} failed with exit code {result.returncode}; inspect the server privately.")
    return result.stdout.decode("utf-8") if output is None else ""


def docker_json(*args):
    try:
        return json.loads(run(["docker", *args]))
    except ValueError:
        raise DeployError("Docker returned invalid JSON.") from None


def validate_request(payload):
    require(isinstance(payload, dict) and payload.get("version") == 1, "Unsupported deployment request.")
    sha = payload.get("sha", "")
    require(isinstance(sha, str) and re.fullmatch(r"[0-9a-f]{40}", sha), "Invalid release revision.")
    for kind, repository in IMAGE_REPOS.items():
        reference = payload.get(kind, "")
        require(isinstance(reference, str) and re.fullmatch(re.escape(repository) + r"@sha256:[0-9a-f]{64}", reference),
                "Only digest-pinned Ghestiroo images are accepted.")
    require(isinstance(payload.get("token"), str) and 0 < len(payload["token"]) <= 4096,
            "A temporary GitHub job token is required.")
    require(isinstance(payload.get("actor"), str) and re.fullmatch(r"[A-Za-z0-9-]+(?:\[bot\])?", payload["actor"]),
            "Invalid registry account.")
    return payload


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def github(path, token):
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + path, headers={
        "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Ghestiroo-Production-Deploy"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=30) as response:
            return json.load(response)
    except (OSError, ValueError, urllib.error.HTTPError):
        raise DeployError("GitHub metadata could not be verified; release was not started.") from None


def trusted_compose(payload):
    current = github("/git/ref/heads/main", payload["token"])
    require(current.get("object", {}).get("sha") == payload["sha"], "This release is no longer the current main revision.")
    content = github("/contents/compose.yaml?ref=" + payload["sha"], payload["token"])
    require(content.get("type") == "file" and content.get("encoding") == "base64", "Main has no supported Compose file.")
    try:
        return base64.b64decode(content["content"], validate=False).decode("utf-8")
    except (ValueError, KeyError, UnicodeError):
        raise DeployError("The main Compose file could not be decoded.") from None


def containers():
    result = {}
    for service in SERVICES:
        ids = run(["docker", "ps", "-aq", "--filter", "label=com.docker.compose.project=" + PROJECT,
                   "--filter", "label=com.docker.compose.service=" + service,
                   "--filter", "label=com.docker.compose.oneoff=False"]).split()
        require(len(ids) == 1, f"Expected one existing production {service} container.")
        result[service] = docker_json("inspect", ids[0])[0]
        require(result[service]["State"].get("Running"), f"Existing production {service} is not running.")
    return result


def active_files(current):
    files = current["ghestiroo_dev"]["Config"].get("Labels", {}).get("com.docker.compose.project.config_files", "")
    require(bool(files), "Cannot identify the current production Compose files.")
    result = []
    for name in files.split(","):
        path = Path(name).resolve()
        require(path.is_file() and path.is_relative_to(ROOT.resolve()), "The active Compose file is outside the production project.")
        result.append(path)
    return result


def compose(files):
    command = ["docker", "compose", "--project-directory", str(ROOT), "-p", PROJECT,
               "--env-file", str(ROOT / ".env.compose.local")]
    for path in files:
        command += ["-f", str(path)]
    return command


def render(files):
    try:
        return json.loads(run(compose(files) + ["config", "--format", "json"]))
    except ValueError:
        raise DeployError("Compose configuration could not be rendered.") from None


def environment(container):
    return dict(entry.split("=", 1) for entry in container["Config"].get("Env", []) if "=" in entry)


def check_config(config, current):
    services = config.get("services", {})
    require(set(services) == set(SERVICES), "Production requires exactly the existing three services.")
    require(config.get("name") == PROJECT, "The Compose project identity changed.")
    volumes = config.get("volumes", {})
    for service, settings in services.items():
        for field in ("privileged", "devices", "cap_add", "volumes_from", "external_links", "use_api_socket"):
            require(not settings.get(field), f"Unsupported production option: {field}.")
        require(settings.get("network_mode") not in ("host", "service:db") and not settings.get("pid") and not settings.get("ipc"),
                "Host or shared process/network namespaces are not supported.")
        mounts = settings.get("volumes", [])
        require({mount.get("target") for mount in mounts} == VOLUME_TARGETS[service],
                f"The persistent mount layout changed for {service}.")
        live = {mount["Destination"]: mount for mount in current[service].get("Mounts", [])}
        for mount in mounts:
            target = mount["target"]
            require(mount.get("type") == "volume", "Host bind mounts are not accepted for production data.")
            name = volumes.get(mount.get("source"), {}).get("name")
            require(name and live.get(target, {}).get("Type") == "volume" and live[target].get("Name") == name,
                    f"A production volume identity changed for {service}.")
            require(bool(mount.get("read_only")) == (not live[target].get("RW", True)),
                    f"A production mount permission changed for {service}.")
        if service != "ghestiroo_dev":
            require(not settings.get("ports"), f"The {service} port must remain private.")
            require(not current[service]["HostConfig"].get("PortBindings"), f"Existing {service} ports must be private.")
        configured_networks = {config.get("networks", {}).get(name, {}).get("name")
                               for name in settings.get("networks", {})}
        require(None not in configured_networks and configured_networks == set(current[service]["NetworkSettings"]["Networks"]),
                f"The production network layout changed for {service}.")
    db = services["db"]
    require(db.get("image") == current["db"]["Config"].get("Image"), "Database image changes require a separate maintenance procedure.")
    db_env = environment(current["db"])
    for key in ("POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD"):
        require(str(db.get("environment", {}).get(key, "")) == db_env.get(key, ""), "Existing database settings must be preserved.")
    live_ports = current["ghestiroo_dev"]["HostConfig"].get("PortBindings") or {}
    expected = [(str(port.get("target")), str(port.get("published")), port.get("host_ip", "0.0.0.0"), port.get("protocol", "tcp"))
                for port in services["ghestiroo_dev"].get("ports", [])]
    actual = [(target.split("/")[0], port["HostPort"], port.get("HostIp") or "0.0.0.0", target.split("/")[1])
              for target, ports in live_ports.items() for port in ports]
    require(sorted(expected) == sorted(actual) and len(expected) == 1 and expected[0][1] == "3030",
            "The production web binding must remain unchanged on port 3030.")
    web_env = services["ghestiroo_dev"].get("environment", {})
    require(web_env.get("NEXT_PUBLIC_APP_URL", "").rstrip("/") == "https://ghestiroo.ir", "The build and runtime public URL must match.")
    for service in WRITERS:
        env = services[service].get("environment", {})
        for key in ("PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "ADMIN_BRIDGE_SECRET"):
            require(str(env.get(key, "")) == environment(current[service]).get(key, ""),
                    "Existing database and bridge credentials must be preserved.")


def schema_heads(db):
    env = environment(db)
    result = run(["docker", "exec", "-e", "PGPASSWORD", db["Id"], "psql", "-U", env.get("POSTGRES_USER", "ghestiroo"),
                  "-d", env.get("POSTGRES_DB", "ghestiroo"), "-At", "-v", "ON_ERROR_STOP=1", "-c",
                  "SELECT version_num FROM alembic_version ORDER BY version_num"],
                 extra_env={"PGPASSWORD": env.get("POSTGRES_PASSWORD", "")})
    heads = result.split()
    require(heads and all(re.fullmatch(r"[A-Za-z0-9_]+", head) for head in heads), "Cannot determine the current database migration heads.")
    return sorted(heads)


def check_migrations(image, heads):
    code = """import json,sys
from alembic.config import Config
from alembic.script import ScriptDirectory
c=Config('/app/services/admin/alembic.ini')
c.set_main_option('script_location','/app/services/admin/migrations')
s=ScriptDirectory.from_config(c)
heads=s.get_heads()
if len(heads)!=1: raise SystemExit('Expected a single migration head')
ancestors={r.revision for r in s.walk_revisions()}
if not set(json.load(sys.stdin)).issubset(ancestors): raise SystemExit('Database contains an unknown or newer migration')
print(json.dumps(sorted(heads)))
"""
    return json.loads(run(["docker", "run", "--rm", "-i", "--network", "none", "--read-only", "--entrypoint", "python",
                           image, "-c", code], data=json.dumps(heads).encode()))


def backup(current, destination):
    destination.mkdir(mode=0o700, parents=True, exist_ok=False)
    db = current["db"]
    env = environment(db)
    with (destination / "database.dump").open("wb") as output:
        run(["docker", "exec", "-e", "PGPASSWORD", db["Id"], "pg_dump", "-U", env.get("POSTGRES_USER", "ghestiroo"),
             "-d", env.get("POSTGRES_DB", "ghestiroo"), "-Fc"], output=output,
            extra_env={"PGPASSWORD": env.get("POSTGRES_PASSWORD", "")}, timeout=1800)
    with (destination / "database.dump").open("rb") as source:
        require(source.read(5) == b"PGDMP", "The PostgreSQL backup has no valid archive header.")
    with (destination / "database.dump").open("rb") as archive:
        run(["docker", "exec", "-i", db["Id"], "pg_restore", "--list"], source=archive, timeout=300)
    seen = set()
    for service in WRITERS:
        for mount in current[service]["Mounts"]:
            if mount.get("Type") != "volume" or mount["Name"] in seen:
                continue
            seen.add(mount["Name"])
            filename = "app-files.tar.gz" if mount["Destination"] in ("/app/data", "/website-data") else "admin-files.tar.gz"
            code = "import sys,tarfile; t=tarfile.open(fileobj=sys.stdout.buffer,mode='w|gz'); t.add('/snapshot',arcname='.'); t.close()"
            with (destination / filename).open("wb") as output:
                run(["docker", "run", "--rm", "--network", "none", "--read-only", "--user", "0", "--entrypoint", "python",
                     "--mount", "type=volume,src=" + mount["Name"] + ",dst=/snapshot,readonly",
                     current["admin-api"]["Image"], "-c", code], output=output, timeout=1800)
    for name in (".env.compose.local", "compose.yaml", "Dockerfile", "services/admin/Dockerfile"):
        source = ROOT / name
        require(source.is_file(), "An existing production configuration file is missing.")
        shutil.copyfile(source, destination / name.replace("/", "--"))
    git = ["git", "-c", "safe.directory=" + str(ROOT), "-C", str(ROOT)]
    private_write(destination / "local-git-status.txt", run(git + ["status", "--short"]))
    private_write(destination / "local-dockerfiles.patch", run(git + ["diff", "HEAD", "--", "Dockerfile", "services/admin/Dockerfile", "compose.yaml"]))


def rollback_config(config, current):
    result = copy.deepcopy(config)
    for service in WRITERS:
        result["services"][service]["image"] = current[service]["Image"]
        result["services"][service].pop("build", None)
        result["services"][service]["pull_policy"] = "never"
    return result


def health():
    for path in ("/api/health", "/admin/health"):
        try:
            with urllib.request.urlopen("http://127.0.0.1:3030" + path, timeout=10) as response:
                require(response.status == 200, "A production health check failed.")
        except OSError:
            raise DeployError("A production health check failed.") from None


def wait_health():
    deadline = time.monotonic() + 180
    while True:
        try:
            health()
            return
        except DeployError:
            if time.monotonic() >= deadline:
                raise
            time.sleep(3)


def recover(current, heads, old_config, mutated, migration_expected=False):
    if not mutated:
        run(["docker", "start", *[current[service]["Id"] for service in reversed(WRITERS)]])
        wait_health()
        return "The existing containers were restarted; no release was applied."
    # A schema rollback can destroy data. Never restore a database automatically.
    for service in WRITERS:
        ids = run(["docker", "ps", "-q", "--filter", "label=com.docker.compose.project=" + PROJECT,
                   "--filter", "label=com.docker.compose.service=" + service]).split()
        if ids:
            run(["docker", "stop", "--time", "30", *ids])
    if migration_expected or schema_heads(current["db"]) != heads:
        return "A schema migration was attempted or detected. Application writers are stopped; inspect the private backup before recovery."
    run(compose([old_config]) + ["up", "-d", "--no-deps", "--no-build", "--pull", "never", "--wait",
                                "--wait-timeout", "180", "admin-api", "ghestiroo_dev"])
    wait_health()
    return "The previous runtime was restored; the database was not restored or downgraded."


def inventory():
    current = containers()
    health()
    git = ["git", "-c", "safe.directory=" + str(ROOT), "-C", str(ROOT)]
    print(json.dumps({"project": PROJECT, "checkout_revision": run(git + ["rev-parse", "HEAD"]).strip(),
                      "local_changes": run(git + ["status", "--short"]).splitlines(),
                      "migration_heads": schema_heads(current["db"]),
                      "volumes": {service: [{"name": m.get("Name"), "target": m["Destination"]} for m in c["Mounts"] if m["Type"] == "volume"]
                                  for service, c in current.items()}, "health": "ok"}, indent=2))


def deploy(payload):
    state = ROOT / ".deploy"
    state.mkdir(mode=0o700, exist_ok=True)
    import fcntl
    with (state / "deployment.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise DeployError("Another production deployment is running.") from None
        # Re-inspect after obtaining the lock; nothing is stopped before all preflight checks pass.
        current = containers()
        health()
        previous = render(active_files(current))
        source = trusted_compose(payload)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        release = state / "releases" / (stamp + "-" + payload["sha"][:12])
        release.mkdir(mode=0o700, parents=True)
        private_write(release / "compose.yaml", source)
        private_write(release / "images.json", {"services": {
            "ghestiroo_dev": {"image": payload["web"], "pull_policy": "never"},
            "admin-api": {"image": payload["admin"], "pull_policy": "never"}}})
        files = [release / "compose.yaml", release / "images.json"]
        candidate = render(files)
        check_config(candidate, current)
        with tempfile.TemporaryDirectory(prefix="ghestiroo-registry-", dir=RUN_DIR) as docker_config:
            login = ["docker", "--config", docker_config]
            run(login + ["login", "ghcr.io", "--username", payload["actor"], "--password-stdin"], data=payload["token"].encode())
            for kind in IMAGE_REPOS:
                run(login + ["pull", payload[kind]], timeout=1800)
                image = docker_json("image", "inspect", payload[kind])[0]
                labels = image["Config"].get("Labels", {})
                require(labels.get("org.opencontainers.image.revision") == payload["sha"] and
                        labels.get("org.opencontainers.image.source") == "https://github.com/" + REPO,
                        "The image revision or source does not match this main release.")
        heads = schema_heads(current["db"])
        target_heads = check_migrations(payload["admin"], heads)
        # A queued older run must not deploy after a newer main revision arrives.
        trusted_compose(payload)
        saved = state / "backups" / release.name
        mutated = False
        stopped = False
        try:
            stopped = True
            run(["docker", "stop", "--time", "30", *[current[service]["Id"] for service in WRITERS]])
            backup(current, saved)
            private_write(saved / "previous-runtime.json", rollback_config(previous, current))
            private_write(saved / "release.json", {"sha": payload["sha"], "before": heads, "target": target_heads})
            # This is the first command that can run application migrations.
            mutated = True
            run(compose(files) + ["up", "-d", "--no-deps", "--no-build", "--pull", "never", "--wait",
                                  "--wait-timeout", "180", "admin-api"], timeout=300)
            run(compose(files) + ["up", "-d", "--no-deps", "--no-build", "--pull", "never", "--wait",
                                  "--wait-timeout", "180", "ghestiroo_dev"], timeout=300)
            require(schema_heads(current["db"]) == target_heads, "Database migrations did not reach the expected head.")
            health()
        except BaseException:
            if stopped:
                try:
                    result = recover(current, heads, saved / "previous-runtime.json", mutated, heads != target_heads)
                except Exception:
                    result = "Automatic recovery could not complete; inspect production through the server account."
                print(result, file=sys.stderr)
                print("Private backup location: " + str(saved), file=sys.stderr)
            raise
        private_write(state / "current.json", {"sha": payload["sha"], "web": payload["web"], "admin": payload["admin"],
                                               "compose_files": [str(p) for p in files], "backup": str(saved),
                                               "migration_heads": target_heads, "deployed_at": stamp})
        print("Production deployed and both health checks passed: " + payload["sha"])


def main():
    os.umask(0o077)
    require(hasattr(os, "geteuid") and os.geteuid() == 0, "Run the installed production helper through sudo.")
    require(ROOT.is_dir() and (ROOT / ".env.compose.local").is_file(), "The existing production project/configuration is missing.")
    if sys.argv[1:] == ["--inventory"]:
        inventory()
        return
    require(len(sys.argv) == 1, "No command arguments are accepted for a deployment.")
    require(os.environ.get("SUDO_USER") == "ghestiroo-actions", "Only the production Actions service account can deploy.")
    import signal
    def interrupted(signum, frame):
        raise DeployError("Production deployment was interrupted.")
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    try:
        payload = json.loads(sys.stdin.buffer.read(16385))
    except (ValueError, UnicodeError):
        raise DeployError("Invalid deployment request.") from None
    deploy(validate_request(payload))


if __name__ == "__main__":
    try:
        main()
    except DeployError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
    except Exception:
        print("Deployment stopped after an unexpected error; inspect the server privately.", file=sys.stderr)
        sys.exit(1)
