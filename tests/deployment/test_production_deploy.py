"""Deployment safety checks use fake Docker metadata and never open a database."""
import copy
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location("production_deploy", Path(__file__).parents[2] / "scripts/production/deploy.py")
deploy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deploy)


def request():
    return {"version": 1, "sha": "a" * 40, "web": deploy.IMAGE_REPOS["web"] + "@sha256:" + "b" * 64,
            "admin": deploy.IMAGE_REPOS["admin"] + "@sha256:" + "c" * 64,
            "token": "temporary-test-token", "actor": "ehsandni"}


def fixture():
    db_env = {"POSTGRES_DB": "ghestiroo", "POSTGRES_USER": "ghestiroo", "POSTGRES_PASSWORD": "placeholder-not-real"}
    app_env = {"PGHOST": "db", "PGPORT": "5432", "PGDATABASE": "ghestiroo", "PGUSER": "ghestiroo",
               "PGPASSWORD": "placeholder-not-real", "ADMIN_BRIDGE_SECRET": "placeholder-bridge",
               "NEXT_PUBLIC_APP_URL": "https://ghestiroo.ir"}
    config = {"name": "ghestiroo", "services": {}, "volumes": {},
              "networks": {"database": {"name": "ghestiroo_database"}, "default": {"name": "ghestiroo_default"}}}
    current = {}
    for service in deploy.SERVICES:
        env = db_env if service == "db" else app_env
        image = "postgres:17-bookworm" if service == "db" else "old-" + service
        networks = ["database", "default"] if service == "ghestiroo_dev" else ["database"]
        settings = {"image": image, "environment": dict(env), "volumes": [], "networks": {name: {} for name in networks}}
        container = {"Id": service + "-container", "Image": "sha256:" + "d" * 64,
                     "Config": {"Image": image, "Env": [key + "=" + value for key, value in env.items()], "Labels": {}},
                     "State": {"Running": True}, "Mounts": [], "HostConfig": {"PortBindings": {}},
                     "NetworkSettings": {"Networks": {config["networks"][name]["name"]: {} for name in networks}}}
        for target in sorted(deploy.VOLUME_TARGETS[service]):
            key = "postgres" if service == "db" else "admin" if target == "/app/data/admin" else "app"
            name = "existing-" + key + "-volume"
            read_only = target == "/website-data"
            config["volumes"][key] = {"name": name}
            settings["volumes"].append({"type": "volume", "source": key, "target": target, "read_only": read_only})
            container["Mounts"].append({"Type": "volume", "Name": name, "Destination": target, "RW": not read_only})
        if service == "ghestiroo_dev":
            settings["ports"] = [{"target": 3000, "published": "3030", "host_ip": "127.0.0.1", "protocol": "tcp"}]
            container["HostConfig"]["PortBindings"] = {"3000/tcp": [{"HostIp": "127.0.0.1", "HostPort": "3030"}]}
        config["services"][service] = settings
        current[service] = container
    return config, current


class Guards(unittest.TestCase):
    def setUp(self):
        self.config, self.current = fixture()

    def test_existing_nondefault_volume_names_are_kept(self):
        deploy.check_config(self.config, self.current)

    def test_renaming_a_data_volume_is_rejected(self):
        self.config["volumes"]["app"]["name"] = "empty-replacement"
        with self.assertRaisesRegex(deploy.DeployError, "volume identity"):
            deploy.check_config(self.config, self.current)

    def test_host_bind_mount_is_rejected(self):
        self.config["services"]["admin-api"]["volumes"][0]["type"] = "bind"
        with self.assertRaisesRegex(deploy.DeployError, "bind mounts"):
            deploy.check_config(self.config, self.current)

    def test_changing_database_credentials_does_not_echo_them(self):
        secret = "should-never-appear-in-error"
        self.config["services"]["db"]["environment"]["POSTGRES_PASSWORD"] = secret
        with self.assertRaises(deploy.DeployError) as error:
            deploy.check_config(self.config, self.current)
        self.assertNotIn(secret, str(error.exception))

    def test_database_image_upgrade_is_rejected(self):
        self.config["services"]["db"]["image"] = "postgres:18"
        with self.assertRaisesRegex(deploy.DeployError, "Database image"):
            deploy.check_config(self.config, self.current)

    def test_admin_and_database_ports_cannot_be_published(self):
        for service in ("db", "admin-api"):
            candidate = copy.deepcopy(self.config)
            candidate["services"][service]["ports"] = [{"target": 5432, "published": "5432"}]
            with self.subTest(service=service), self.assertRaisesRegex(deploy.DeployError, "remain private"):
                deploy.check_config(candidate, self.current)

    def test_web_binding_cannot_change(self):
        self.config["services"]["ghestiroo_dev"]["ports"][0]["host_ip"] = "0.0.0.0"
        with self.assertRaisesRegex(deploy.DeployError, "web binding"):
            deploy.check_config(self.config, self.current)

    def test_read_only_profile_mount_stays_read_only(self):
        mount = next(m for m in self.config["services"]["admin-api"]["volumes"] if m["target"] == "/website-data")
        mount["read_only"] = False
        with self.assertRaisesRegex(deploy.DeployError, "mount permission"):
            deploy.check_config(self.config, self.current)

    def test_database_network_is_not_changed(self):
        self.config["networks"]["database"]["name"] = "different_database"
        with self.assertRaisesRegex(deploy.DeployError, "network layout"):
            deploy.check_config(self.config, self.current)

    def test_privileged_service_is_rejected(self):
        self.config["services"]["admin-api"]["privileged"] = True
        with self.assertRaisesRegex(deploy.DeployError, "privileged"):
            deploy.check_config(self.config, self.current)

    def test_only_digest_pinned_first_party_images_are_accepted(self):
        for reference in ("ghcr.io/other/image@sha256:" + "b" * 64, deploy.IMAGE_REPOS["web"] + ":latest"):
            candidate = request()
            candidate["web"] = reference
            with self.subTest(reference=reference), self.assertRaises(deploy.DeployError):
                deploy.validate_request(candidate)

    def test_bad_release_identifier_is_rejected(self):
        candidate = request()
        candidate["sha"] = "main; echo bad"
        with self.assertRaises(deploy.DeployError):
            deploy.validate_request(candidate)

    def test_old_queued_release_is_rejected_before_compose_download(self):
        with patch.object(deploy, "github", return_value={"object": {"sha": "e" * 40}}) as api:
            with self.assertRaisesRegex(deploy.DeployError, "current main"):
                deploy.trusted_compose(request())
        self.assertEqual(api.call_count, 1)

    def test_rollback_uses_original_image_ids_and_does_not_mutate_config(self):
        result = deploy.rollback_config(self.config, self.current)
        self.assertEqual(result["services"]["ghestiroo_dev"]["image"], self.current["ghestiroo_dev"]["Image"])
        self.assertEqual(self.config["services"]["ghestiroo_dev"]["image"], "old-ghestiroo_dev")
        self.assertEqual(result["services"]["db"], self.config["services"]["db"])


class Recovery(unittest.TestCase):
    def setUp(self):
        self.config, self.current = fixture()

    def test_failed_backup_restarts_original_containers_without_recreation(self):
        with patch.object(deploy, "run", return_value="") as command, patch.object(deploy, "wait_health"):
            deploy.recover(self.current, ["v1"], Path("unused.json"), False)
        args = command.call_args_list[0].args[0]
        self.assertEqual(args, ["docker", "start", "admin-api-container", "ghestiroo_dev-container"])
        self.assertEqual(command.call_count, 1)

    def test_schema_change_stops_writers_and_never_restores_database(self):
        calls = []
        def command(args, **kwargs):
            calls.append(args)
            return "writer-id" if args[1] == "ps" else ""
        with patch.object(deploy, "run", side_effect=command), patch.object(deploy, "schema_heads", return_value=["v2"]):
            result = deploy.recover(self.current, ["v1"], Path("old.json"), True)
        self.assertIn("writers are stopped", result)
        self.assertFalse(any("up" in call or "pg_restore" in call or "down" in call for call in calls))
        self.assertEqual(sum(call[1] == "stop" for call in calls), 2)

    def test_migration_attempt_is_not_assumed_safe_to_undo(self):
        with patch.object(deploy, "run", return_value=""), patch.object(deploy, "schema_heads", return_value=["v1"]):
            result = deploy.recover(self.current, ["v1"], Path("old.json"), True, migration_expected=True)
        self.assertIn("migration was attempted", result)

    def test_runtime_failure_without_migration_can_restore_previous_runtime(self):
        calls = []
        def command(args, **kwargs):
            calls.append(args)
            return ""
        with patch.object(deploy, "run", side_effect=command), patch.object(deploy, "schema_heads", return_value=["v1"]), patch.object(deploy, "wait_health"):
            deploy.recover(self.current, ["v1"], Path("old.json"), True)
        update = next(call for call in calls if "up" in call)
        self.assertIn("--no-deps", update)
        self.assertNotIn("db", update)
        self.assertEqual(update[-2:], ["admin-api", "ghestiroo_dev"])


class DeploymentOrder(unittest.TestCase):
    def test_backups_keep_existing_credentials_and_all_data_volumes(self):
        _, current = fixture()
        calls = []
        def command(args, **kwargs):
            calls.append((args, kwargs))
            if "pg_dump" in args:
                kwargs["output"].write(b"PGDMP-test-archive")
            elif "--mount" in args:
                kwargs["output"].write(b"fake-volume-archive")
            elif "pg_restore" in args:
                self.assertEqual(kwargs["source"].read(5), b"PGDMP")
            return ""
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "services/admin").mkdir(parents=True)
            for name in (".env.compose.local", "compose.yaml", "Dockerfile", "services/admin/Dockerfile"):
                (root / name).write_text("private-test-content", encoding="utf-8")
            with patch.object(deploy, "ROOT", root), patch.object(deploy, "run", side_effect=command):
                deploy.backup(current, root / "backup")
            dump = next((args, kwargs) for args, kwargs in calls if "pg_dump" in args)
            self.assertNotIn("placeholder-not-real", dump[0])
            self.assertEqual(dump[1]["extra_env"]["PGPASSWORD"], "placeholder-not-real")
            mounts = [args[args.index("--mount") + 1] for args, _ in calls if "--mount" in args]
            self.assertEqual(len(mounts), 2)
            self.assertTrue(any("existing-app-volume" in value for value in mounts))
            self.assertTrue(any("existing-admin-volume" in value for value in mounts))
            self.assertTrue(all(value.endswith(",readonly") for value in mounts))
            self.assertEqual((root / "backup/.env.compose.local").read_text(), "private-test-content")
            self.assertFalse(any("up" in args or "down" in args for args, _ in calls))

    def test_images_and_config_validate_before_writers_stop_and_backup_precedes_migration(self):
        config, current = fixture()
        events = []
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "compose.yaml").write_text("source", encoding="utf-8")
            current["ghestiroo_dev"]["Config"]["Labels"]["com.docker.compose.project.config_files"] = str(root / "compose.yaml")
            def command(args, **kwargs):
                if "pull" in args and "up" not in args:
                    events.append("pull")
                if len(args) > 1 and args[1] == "stop":
                    events.append("stop")
                if "up" in args:
                    events.append("migrate" if args[-1] == "admin-api" else "web")
                return ""
            def snapshot(containers, directory):
                directory.mkdir(parents=True)
                events.append("backup")
            labels = {"org.opencontainers.image.revision": "a" * 40, "org.opencontainers.image.source": "https://github.com/ehsandni/Ghestiroo"}
            fcntl = types.SimpleNamespace(LOCK_EX=1, LOCK_NB=2, flock=Mock())
            with patch.object(deploy, "ROOT", root), patch.object(deploy, "RUN_DIR", root), \
                 patch.dict(sys.modules, {"fcntl": fcntl}), patch.object(deploy, "containers", return_value=current), \
                 patch.object(deploy, "health"), patch.object(deploy, "render", return_value=config), \
                 patch.object(deploy, "trusted_compose", return_value="main compose"), \
                 patch.object(deploy, "docker_json", return_value=[{"Config": {"Labels": labels}}]), \
                 patch.object(deploy, "schema_heads", return_value=["v1"]), \
                 patch.object(deploy, "check_migrations", side_effect=lambda *args: events.append("check-schema") or ["v1"]), \
                 patch.object(deploy, "backup", side_effect=snapshot), patch.object(deploy, "run", side_effect=command), \
                 patch("sys.stdout", new_callable=io.StringIO):
                deploy.deploy(request())
            self.assertEqual(events.count("pull"), 2)
            self.assertLess(events.index("check-schema"), events.index("stop"))
            self.assertLess(events.index("stop"), events.index("backup"))
            self.assertLess(events.index("backup"), events.index("migrate"))
            self.assertLess(events.index("migrate"), events.index("web"))
            state = json.loads((root / ".deploy/current.json").read_text(encoding="utf-8"))
            self.assertNotIn("token", state)
            self.assertEqual(state["sha"], "a" * 40)

    def test_subprocess_errors_do_not_leak_registry_or_database_details(self):
        fake = types.SimpleNamespace(returncode=1, stdout=b"secret-output", stderr=b"secret-password")
        with patch.object(deploy.subprocess, "run", return_value=fake), self.assertRaises(deploy.DeployError) as error:
            deploy.run(["docker", "login"], data=b"secret-token")
        self.assertNotIn("secret-", str(error.exception))


if __name__ == "__main__":
    unittest.main()
