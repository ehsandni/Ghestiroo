#!/usr/bin/env python3
"""Conservative, host-local image/cache retention. Never deletes containers or data."""
import argparse
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass

import yaml

UTC = dt.timezone.utc
PREFIXES = ("ghestiroo-", "jahan-bastan-")
PROJECTS = {"ghestiroo", "jahan-bastan"}
REQUIRED = {
    "ghestiroo": {"db", "admin-api", "ghestiroo_dev", "public-delivery"},
    "jahan-bastan": {"postgres", "redis", "backend", "frontend"},
}


class Busy(RuntimeError):
    pass


def command(args, timeout=60, check=True):
    result = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    if check and result.returncode:
        # Do not log subprocess stderr: Compose files can contain private values.
        raise RuntimeError("command_failed:" + args[0])
    return result


def canonical(ref):
    if ref.startswith("sha256:") or re.fullmatch(r"[a-f0-9]{12,64}", ref):
        return ref
    if ref.startswith("docker.io/"):
        return ref
    first = ref.split("/")[0]
    if "/" in ref and ("." in first or ":" in first or first == "localhost"):
        return ref
    return "docker.io/" + (ref if "/" in ref else "library/" + ref)


def owned(ref):
    short = ref.removeprefix("docker.io/library/").removeprefix("docker.io/")
    return short.startswith(PREFIXES)


def timestamp(text):
    return dt.datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone(UTC)


@dataclass(frozen=True)
class Image:
    ref: str
    digest: str
    identities: frozenset
    created: dt.datetime

    @property
    def repository(self):
        return self.ref.rsplit(":", 1)[0]


def policy(images, protected, identities, now, days=7, versions=3):
    keep = {canonical(ref) for ref in protected}
    groups = {}
    for image in images:
        if owned(image.ref):
            groups.setdefault(image.repository, []).append(image)
    for group in groups.values():
        builds = []
        for image in sorted(group, key=lambda x: x.created, reverse=True):
            if image.digest not in builds:
                builds.append(image.digest)
        newest = set(builds[:versions])
        keep.update(i.ref for i in group if i.digest in newest)
    protected_ids = set(identities)
    protected_ids.update(ref for ref in keep if ref.startswith("sha256:"))
    for image in images:
        if image.ref in keep or image.identities & protected_ids:
            protected_ids.update(image.identities)
    # Protect aliases of the same image, including a container pinned by config ID.
    keep.update(i.ref for i in images if i.identities & protected_ids)
    cutoff = now - dt.timedelta(days=days)
    candidates = [i for i in images if owned(i.ref) and i.ref not in keep
                  and not i.identities & protected_ids and i.created < cutoff]
    return keep, sorted(candidates, key=lambda x: x.created)


class Engine:
    def __init__(self):
        self.content_cache = {}

    def containers(self):
        ids = command(["docker", "ps", "-aq"]).stdout.split()
        if not ids:
            raise RuntimeError("no_containers_inspection_refused")
        return json.loads(command(["docker", "inspect", *ids]).stdout)

    def content(self, digest):
        if digest not in self.content_cache:
            self.content_cache[digest] = json.loads(command(
                ["ctr", "--namespace", "moby", "content", "get", digest]).stdout)
        return self.content_cache[digest]

    def images(self):
        # Docker image ls/system df can walk large snapshot trees. ctr is read-only
        # here and reads the same local Docker containerd image metadata instead.
        rows = command(["ctr", "--namespace", "moby", "images", "list"]).stdout.splitlines()
        result = []
        architecture = {"x86_64": "amd64", "aarch64": "arm64"}.get(platform.machine())
        if not architecture:
            raise RuntimeError("unsupported_host_architecture")
        for row in rows[1:]:
            parts = row.split()
            if len(parts) < 3 or not owned(parts[0]):
                continue
            ref, digest = parts[0], parts[2]
            doc = self.content(digest)
            identities = {digest}
            if "manifests" in doc:
                selected = next((m for m in doc["manifests"]
                                 if m.get("platform", {}).get("os") == "linux"
                                 and m.get("platform", {}).get("architecture") == architecture), None)
                if not selected:
                    raise RuntimeError("image_platform_inspection_failed")
                identities.add(selected["digest"])
                doc = self.content(selected["digest"])
            config_digest = doc["config"]["digest"]
            identities.add(config_digest)
            created = timestamp(self.content(config_digest)["created"])
            result.append(Image(ref, digest, frozenset(identities), created))
        if not result:
            raise RuntimeError("empty_image_inventory")
        return result


def fingerprint(containers):
    return {c["Id"]: {"image": c["Image"], "started": c["State"]["StartedAt"],
                      "status": c["State"]["Status"], "mounts": sorted(
                          (m["Type"], m.get("Name", m["Source"]), m["Destination"], m["RW"])
                          for m in c.get("Mounts", []))} for c in containers}


def readiness(containers):
    found = set()
    for c in containers:
        labels = c["Config"].get("Labels") or {}
        project = labels.get("com.docker.compose.project")
        service = labels.get("com.docker.compose.service")
        if project not in REQUIRED or service not in REQUIRED[project]:
            continue
        if c["Name"].lstrip("/") != f"{project}-{service}-1":
            continue
        found.add((project, service))
        health = c["State"].get("Health", {}).get("Status", "healthy")
        if not c["State"]["Running"] or health != "healthy" or c["State"].get("Restarting"):
            raise Busy("service_not_ready")
    expected = {(project, service) for project, services in REQUIRED.items() for service in services}
    if found != expected:
        raise Busy("both_projects_core_services_must_be_running")


def deployment_busy(proc=Path("/proc")):
    mutations = {"build", "bake", "up", "create", "pull", "restart", "start",
                 "stop", "down", "load", "import", "commit", "tag", "push"}
    for item in proc.iterdir():
        if not item.name.isdigit():
            continue
        try:
            args = (item / "cmdline").read_bytes().decode().rstrip("\0").split("\0")
        except (OSError, UnicodeError):
            continue
        if args and Path(args[0]).name in {"docker", "docker-compose", "docker-buildx", "buildctl"}:
            if mutations & set(args[1:]):
                return True
    return False


def resolve_default(value, variables):
    def substitute(match):
        key, default = match.group(1), match.group(2)
        result = variables.get(key) or default
        if result is None:
            raise RuntimeError("unresolved_build_reference")
        return str(result)
    result = re.sub(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}", substitute, str(value))
    def plain(match):
        value = variables.get(match.group(1))
        if value is None:
            raise RuntimeError("unresolved_build_reference")
        return str(value)
    result = re.sub(r"\$([A-Za-z_][A-Za-z0-9_]*)", plain, result)
    return result


def compose_protection(containers, release_root=Path("/var/lib/ghestiroo-releases")):
    refs = {c["Config"]["Image"] for c in containers}
    config_files = set()
    for c in containers:
        labels = c["Config"].get("Labels") or {}
        config_files.update(p for p in labels.get("com.docker.compose.project.config_files", "").split(",") if p)
    for name in sorted(config_files):
        path = Path(name)
        if not path.is_file():
            raise RuntimeError("compose_file_missing")
        config = yaml.safe_load(path.read_text()) or {}
        for service in config.get("services", {}).values():
            if service.get("image"):
                refs.add(resolve_default(service["image"], {}))
            build = service.get("build")
            if not build:
                continue
            build = {"context": build} if isinstance(build, str) else build
            variables = dict(build.get("args") or {})
            context = path.parent / resolve_default(build.get("context", "."), {})
            dockerfile = context / build.get("dockerfile", "Dockerfile")
            if not dockerfile.is_file():
                raise RuntimeError("build_file_missing")
            stages = set()
            for line in dockerfile.read_text().splitlines():
                argument = re.match(r"\s*ARG\s+(\w+)(?:=(.*))?", line, re.I)
                if argument:
                    key, default = argument.groups()
                    variables.setdefault(key, default)
                base = re.match(r"\s*FROM\s+(?:--\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?", line, re.I)
                if base:
                    image, stage = base.groups()
                    image = resolve_default(image, variables)
                    if image not in stages and image != "scratch":
                        refs.add(image)
                    if stage:
                        stages.add(stage)
                for image in re.findall(r"--from=([^\s]+)", line):
                    if image not in stages and not image.isdigit():
                        refs.add(resolve_default(image, variables))
    # The supported release tool stores frozen images here. Preserve the latest
    # two snapshots; credentials from those files are never logged or copied.
    releases = release_root
    if releases.exists():
        directories = sorted((p for p in releases.iterdir() if p.is_dir()), reverse=True)[:2]
        for directory in directories:
            previous = directory / "previous.json"
            if not previous.is_file():
                raise RuntimeError("rollback_snapshot_incomplete")
            config = json.loads(previous.read_text())
            refs.update(s["image"] for s in config.get("services", {}).values() if s.get("image"))
    return refs


def observe(history, containers):
    history = {key: list(value) for key, value in history.items()}
    for c in containers:
        labels = c["Config"].get("Labels") or {}
        project = labels.get("com.docker.compose.project")
        service = labels.get("com.docker.compose.service")
        if project not in PROJECTS or c["Name"].lstrip("/") != f"{project}-{service}-1":
            continue
        if not c["State"]["Running"]:
            continue
        key = project + "/" + service
        entry = {"ref": c["Config"]["Image"], "id": c["Image"]}
        history[key] = [entry, *[old for old in history.get(key, []) if old["id"] != entry["id"]]][:3]
    return history


def private_json(path, value):
    temporary = path.with_suffix(".tmp")
    fd = os.open(temporary, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w") as stream:
        json.dump(value, stream, indent=2)
    temporary.replace(path)


def acquire_locks(state):
    handles = []
    for name in [state / "cleanup.lock", Path("/var/lib/ghestiroo-releases/release.lock"),
                 Path("/opt/jahanbastan/.codex-frontend-deploy.lock")]:
        if name != state / "cleanup.lock" and not name.is_file():
            continue
        handle = name.open("a+" if name == state / "cleanup.lock" else "r")
        try:
            fcntl.flock(handle, (fcntl.LOCK_EX if name == state / "cleanup.lock" else fcntl.LOCK_SH) | fcntl.LOCK_NB)
        except BlockingIOError:
            handle.close()
            raise Busy("deployment_or_cleanup_lock_held")
        handles.append(handle)
    return handles


def cleanup(engine, settings, state, apply=False):
    if deployment_busy():
        raise Busy("deployment_or_build_active")
    before = engine.containers()
    readiness(before)
    stamp = fingerprint(before)
    history_path = state / "history.json"
    history = json.loads(history_path.read_text()) if history_path.exists() else {}
    history = observe(history, before)
    historical = [item for entries in history.values() for item in entries]
    refs = compose_protection(before) | set(settings["pinned_images"])
    refs.update(item["ref"] for item in historical)
    ids = {c["Image"] for c in before} | {item["id"] for item in historical}
    images = engine.images()
    known_ids = set().union(*(i.identities for i in images))
    # Used app images must be visible in the selected containerd namespace.
    if any(c["State"]["Running"] and owned(canonical(c["Config"]["Image"]))
           and c["Image"] not in known_ids for c in before):
        raise RuntimeError("used_image_not_in_inventory")
    keep, candidates = policy(images, refs, ids, dt.datetime.now(UTC),
                              settings["minimum_image_age_days"], settings["versions_per_repository"])
    free = shutil.disk_usage("/").free
    report = {"mode": "apply" if apply else "dry-run", "created": dt.datetime.now(UTC).isoformat(),
              "candidates": [i.ref for i in candidates], "protected": sorted(keep), "removed": [], "skipped": []}
    private_json(state / "latest-plan.json", report)
    if apply:
        private_json(history_path, history)
        for candidate in candidates[:settings["max_image_deletions"]]:
            if deployment_busy():
                raise Busy("deployment_started_during_cleanup")
            current = engine.containers()
            if fingerprint(current) != stamp:
                raise Busy("containers_changed_during_cleanup")
            fresh = engine.images()
            fresh_refs = compose_protection(current) | set(settings["pinned_images"]) | {i["ref"] for i in historical}
            _, eligible = policy(fresh, fresh_refs, ids, dt.datetime.now(UTC),
                                 settings["minimum_image_age_days"], settings["versions_per_repository"])
            if candidate not in eligible:
                report["skipped"].append(candidate.ref)
                continue
            # Never use --force or a global image/system prune. Preserve parents.
            result = command(["docker", "image", "rm", "--no-prune", candidate.ref], timeout=180, check=False)
            report["removed" if result.returncode == 0 else "skipped"].append(candidate.ref)
            private_json(state / "latest-report.json", report)
        if deployment_busy() or fingerprint(engine.containers()) != stamp:
            raise Busy("deployment_started_before_cache_cleanup")
        disk = shutil.disk_usage("/")
        pressure = disk.used / disk.total * 100 >= settings["pressure_percent"]
        hours = settings["pressure_cache_age_hours"] if pressure else settings["cache_age_hours"]
        maximum = settings["pressure_cache_max_bytes"] if pressure else settings["cache_max_bytes"]
        help_text = command(["docker", "builder", "prune", "--help"]).stdout
        if "--max-used-space" in help_text:
            limit = ["--max-used-space", str(maximum)]
        elif "--keep-storage" in help_text:
            limit = ["--keep-storage", str(maximum)]
        else:
            raise RuntimeError("builder_cache_limit_not_supported")
        command(["docker", "builder", "prune", "--all", "--force", "--filter", f"until={hours}h", *limit], timeout=1200)
        if fingerprint(engine.containers()) != stamp:
            raise Busy("containers_changed_during_cache_cleanup")
        readiness(engine.containers())
    report["free_bytes_gained"] = shutil.disk_usage("/").free - free
    report["containers_unchanged"] = fingerprint(engine.containers()) == stamp
    private_json(state / "latest-report.json", report)
    print(json.dumps({"status": "complete", "mode": report["mode"], "candidate_count": len(candidates),
                      "removed_tags": len(report["removed"]), "containers_unchanged": report["containers_unchanged"],
                      "free_bytes_gained": report["free_bytes_gained"]}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Default is read-only planning")
    parser.add_argument("--config", default="/etc/server-docker-retention.json")
    parser.add_argument("--state-dir", default="/var/lib/server-docker-retention")
    args = parser.parse_args()
    state = Path(args.state_dir)
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(state, 0o700)
    settings = json.loads(Path(args.config).read_text())
    if settings["minimum_image_age_days"] < 7 or settings["versions_per_repository"] < 3:
        raise RuntimeError("retention_minimums_must_not_be_reduced")
    handles = acquire_locks(state)
    try:
        cleanup(Engine(), settings, state, args.apply)
    finally:
        for handle in handles:
            handle.close()


if __name__ == "__main__":
    try:
        main()
    except Busy as error:
        print(json.dumps({"status": "skipped", "reason": str(error)}))
    except Exception as error:
        detail = str(error)
        reason = detail if re.fullmatch(r"[a-z_]+(?::[a-z]+)?", detail) else "inspection_failed"
        print(json.dumps({"status": "failed", "error_type": type(error).__name__, "reason": reason}), file=sys.stderr)
        sys.exit(1)
