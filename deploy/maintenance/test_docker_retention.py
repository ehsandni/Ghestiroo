"""Safety contracts; uses fake engine metadata, never a production Docker daemon."""
import copy
import datetime as dt
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

SPEC = importlib.util.spec_from_file_location("docker_retention", Path(__file__).with_name("docker_retention.py"))
retention = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = retention
SPEC.loader.exec_module(retention)
NOW = dt.datetime(2030, 1, 30, tzinfo=dt.timezone.utc)


def image(tag, days=30, digest=None):
    digest = digest or "sha256:" + tag
    return retention.Image(retention.canonical("ghestiroo-web:" + tag), digest,
                           frozenset({digest, "sha256:config-" + digest}), NOW - dt.timedelta(days=days))


def container(project, service, identifier="old"):
    return {"Id": project + service, "Name": f"/{project}-{service}-1", "Image": "sha256:" + identifier,
            "Config": {"Image": "ghestiroo-web:" + identifier, "Labels": {
                "com.docker.compose.project": project, "com.docker.compose.service": service}},
            "State": {"Running": True, "StartedAt": "unchanged", "Status": "running", "Health": {"Status": "healthy"}},
            "Mounts": [{"Type": "volume", "Name": "customer-data", "Source": "/volume", "Destination": "/app/data", "RW": True}]}


def production():
    return [container(project, service) for project, services in retention.REQUIRED.items() for service in sorted(services)]


class RetentionTests(unittest.TestCase):
    def inventory(self):
        return [image(str(n), n + 10) for n in range(7)]

    def test_keeps_three_recent_unique_builds(self):
        keep, candidates = retention.policy(self.inventory(), set(), set(), NOW)
        self.assertEqual({i.ref for i in self.inventory()[:3]}, keep)
        self.assertEqual(len(candidates), 4)

    def test_preserves_used_stopped_and_build_images_even_if_old(self):
        refs = {image("5").ref, image("6").ref}
        keep, candidates = retention.policy(self.inventory(), refs, {"sha256:4"}, NOW)
        self.assertTrue(refs <= keep)
        self.assertEqual([i.ref for i in candidates], [image("3").ref])

    def test_frozen_rollback_digest_is_protected(self):
        keep, candidates = retention.policy(self.inventory(), {"sha256:6"}, set(), NOW)
        self.assertIn(image("6").ref, keep)
        self.assertNotIn(image("6").ref, [i.ref for i in candidates])

    def test_aliases_do_not_count_as_extra_rollback_versions(self):
        images = self.inventory() + [image("alias", 10, "sha256:0")]
        keep, _ = retention.policy(images, set(), set(), NOW)
        self.assertTrue({image(str(n)).ref for n in range(3)} <= keep)

    def test_alias_of_used_image_is_protected(self):
        images = self.inventory() + [image("old-alias", 50, "sha256:6")]
        keep, _ = retention.policy(images, {image("6").ref}, set(), NOW)
        self.assertIn(image("old-alias").ref, keep)

    def test_recent_images_and_external_repositories_never_expire(self):
        fresh = image("fresh", 1)
        external = retention.Image("docker.io/library/postgres:17", "sha256:db", frozenset({"sha256:db"}), NOW-dt.timedelta(days=90))
        _, candidates = retention.policy([*self.inventory(), fresh, external], set(), set(), NOW)
        self.assertNotIn(fresh, candidates)
        self.assertNotIn(external, candidates)

    def test_image_exactly_on_age_boundary_is_retained(self):
        fresh = image("boundary", 7)
        _, candidates = retention.policy([*self.inventory(), fresh], set(), set(), NOW)
        self.assertNotIn(fresh, candidates)

    def test_unknown_reference_does_not_weaken_newest_build_retention(self):
        keep, _ = retention.policy(self.inventory(), {"unknown:tag"}, set(), NOW)
        self.assertEqual(len(keep), 4)

    def test_build_argument_expansion_fails_closed(self):
        self.assertEqual(retention.resolve_default("${BASE:-ghestiroo-web:old}", {}), "ghestiroo-web:old")
        self.assertEqual(retention.resolve_default("$BASE", {"BASE": "image:base"}), "image:base")
        for value in ("${MISSING}", "$MISSING"):
            with self.assertRaises(RuntimeError):
                retention.resolve_default(value, {})

    def test_mount_order_does_not_appear_as_a_container_change(self):
        a = container("ghestiroo", "web")
        a["Mounts"].append({"Type":"bind", "Source":"/config", "Destination":"/config", "RW":False})
        b = copy.deepcopy(a)
        b["Mounts"].reverse()
        self.assertEqual(retention.fingerprint([a]), retention.fingerprint([b]))
        b["State"]["StartedAt"] = "restarted"
        self.assertNotEqual(retention.fingerprint([a]), retention.fingerprint([b]))

    def test_readiness_requires_both_projects(self):
        with self.assertRaises(retention.Busy):
            retention.readiness([container("ghestiroo", "web")])
        all_containers = production()
        retention.readiness(all_containers)
        all_containers[1]["State"]["Health"]["Status"] = "unhealthy"
        with self.assertRaises(retention.Busy):
            retention.readiness(all_containers)

    def test_stopped_core_service_blocks_cleanup_and_completed_helper_does_not(self):
        cs = production()
        extra = container("jahan-bastan", "media-permissions")
        extra["State"].update(Running=False, Status="exited")
        retention.readiness([*cs, extra])
        cs[0]["State"]["Running"] = False
        with self.assertRaises(retention.Busy):
            retention.readiness(cs)

    def test_history_retains_three_observed_production_versions(self):
        history = {}
        for n in range(5):
            history = retention.observe(history, [container("ghestiroo", "web", str(n))])
        self.assertEqual([x["id"] for x in history["ghestiroo/web"]], ["sha256:4", "sha256:3", "sha256:2"])

    def test_preview_container_does_not_replace_production_history(self):
        c = container("jahan-bastan", "backend")
        c["Name"] = "/hotel-preview"
        self.assertEqual(retention.observe({}, [c]), {})

    def test_build_process_prevents_cleanup_but_read_commands_do_not(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            p = root / "123"
            p.mkdir()
            (p / "cmdline").write_bytes(b"/usr/bin/docker-buildx\0build\0.\0")
            self.assertTrue(retention.deployment_busy(root))
            (p / "cmdline").write_bytes(b"docker\0inspect\0a\0")
            self.assertFalse(retention.deployment_busy(root))

    def test_dry_run_never_executes_mutation(self):
        settings = json.loads(Path(__file__).with_name("retention.json").read_text())
        cs = production()
        class Fake:
            def containers(self): return cs
            def images(self): return [image("old", 5000), image("2", 4999), image("3", 4998), image("4", 5001)]
        with tempfile.TemporaryDirectory() as name, patch.object(retention, "deployment_busy", return_value=False), patch.object(retention, "compose_protection", return_value=set()), patch.object(retention, "command", side_effect=AssertionError("No engine mutation allowed")):
            retention.cleanup(Fake(), settings, Path(name), apply=False)
            self.assertFalse((Path(name)/"history.json").exists())

    def test_concurrent_deployment_blocks_removal_and_cache_prune(self):
        settings = json.loads(Path(__file__).with_name("retention.json").read_text())
        cs = production()
        class Fake:
            def __init__(self): self.calls = 0
            def containers(self):
                self.calls += 1
                changed = copy.deepcopy(cs)
                if self.calls > 1: changed[0]["State"]["StartedAt"] = "new-deployment"
                return changed
            def images(self): return [image("old", 5000), image("2", 4999), image("3", 4998), image("4", 5001)]
        with tempfile.TemporaryDirectory() as name, patch.object(retention, "deployment_busy", return_value=False), patch.object(retention, "compose_protection", return_value=set()), patch.object(retention, "command", side_effect=AssertionError("Mutation must be blocked")):
            with self.assertRaises(retention.Busy):
                retention.cleanup(Fake(), settings, Path(name), apply=True)

    def test_apply_only_removes_eligible_images_and_unused_build_cache(self):
        settings = json.loads(Path(__file__).with_name("retention.json").read_text())
        cs = production()
        stopped = container("jahan-bastan", "old-helper", "untagged")
        stopped["State"].update(Running=False, Status="exited")
        cs.append(stopped)
        class Fake:
            def containers(self): return cs
            def images(self): return [image("old", 5000), image("2", 4999), image("3", 4998), image("4", 5001)]
        calls = []
        def fake_command(args, **kwargs):
            calls.append(args)
            return SimpleNamespace(returncode=0, stdout="--max-used-space" if args[-1]=="--help" else "")
        with tempfile.TemporaryDirectory() as name, patch.object(retention, "deployment_busy", return_value=False), patch.object(retention, "compose_protection", return_value=set()), patch.object(retention, "command", side_effect=fake_command):
            retention.cleanup(Fake(), settings, Path(name), apply=True)
            report=json.loads((Path(name)/"latest-report.json").read_text())
            self.assertEqual(len(report["removed"]), 1)
            self.assertTrue(report["containers_unchanged"])
        self.assertEqual(calls[0][:4], ["docker", "image", "rm", "--no-prune"])
        self.assertNotIn("--force", calls[0])
        self.assertEqual(calls[-1][:3], ["docker", "builder", "prune"])
        self.assertTrue(all("volume" not in call and "container" not in call and "system" not in call for call in calls))

    def test_compose_build_bases_and_two_frozen_rollbacks_are_preserved(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name)
            (root/"Dockerfile").write_text("ARG BASE=ghestiroo-web:base\nFROM $BASE AS prior\nFROM prior AS final\nCOPY --from=jahan-bastan-frontend:assets /a /b\n")
            compose=root/"compose.yaml"
            compose.write_text("services:\n  web:\n    image: ghestiroo-web:configured\n    build:\n      context: .\n")
            c=container("ghestiroo", "web")
            c["Config"]["Labels"]["com.docker.compose.project.config_files"]=str(compose)
            releases=root/"releases"
            for n in range(3):
                d=releases/str(n);d.mkdir(parents=True)
                (d/"previous.json").write_text(json.dumps({"services":{"web":{"image":f"sha256:rollback-{n}","environment":{"SECRET":"not-an-image"}}}}))
            refs=retention.compose_protection([c], releases)
            self.assertTrue({"ghestiroo-web:base", "ghestiroo-web:configured", "jahan-bastan-frontend:assets", "sha256:rollback-2", "sha256:rollback-1"} <= refs)
            self.assertNotIn("sha256:rollback-0", refs)
            self.assertNotIn("not-an-image", refs)
            self.assertNotIn("prior", refs)


if __name__ == "__main__":
    unittest.main()
