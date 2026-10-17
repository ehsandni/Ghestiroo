"""Configuration checks use synthetic values; never contact Docker or SMS.ir."""
from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("server_config", Path(__file__).resolve().parents[1]/"scripts/check-server-config.py")
server_config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server_config)


def sample():
    values = dict(SESSION_SECRET="x"*32, ADMIN_BRIDGE_SECRET="y"*32, NEXT_PUBLIC_APP_URL="https://travel.test",
                  AUTH_ALLOWED_ORIGINS="https://travel.test", AUTH_SECURE_COOKIES="true", SMS_DRIVER="smsir",
                  SMS_TEST_MODE="false", SMSIR_API_KEY="test-only", SMSIR_REGISTER_TEMPLATE_ID="1",
                  SMSIR_LOGIN_TEMPLATE_ID="2", SMSIR_PASSWORD_RESET_TEMPLATE_ID="3", SMSIR_OTP_PARAMETER="Code")
    return {"services": {"ghestiroo_dev": {"environment": values, "build": {"args": {"NEXT_PUBLIC_APP_URL": "https://travel.test"}}},
                         "admin-api": {"environment": {"ADMIN_BRIDGE_SECRET": "y"*32, "ADMIN_BOOTSTRAP_USER": "Admin",
                           "ADMIN_BOOTSTRAP_PASSWORD": "test-only-password", "ADMIN_SECURE_COOKIES": "true"}},
                         "db": {"environment": {"POSTGRES_PASSWORD": "test-only-database-password"}}}}


class ServerConfigTests(unittest.TestCase):
    def test_valid_private_https_configuration(self):
        self.assertEqual(server_config.validate(sample()), [])

    def test_demo_payments_are_rejected_for_real_sales(self):
        config = sample()
        config["services"]["admin-api"]["environment"]["ADMIN_DEMO_PAYMENTS"] = "true"
        self.assertIn("ADMIN_DEMO_PAYMENTS=false", " ".join(server_config.validate(config)))

    def test_missing_sms_and_domain_report_keys_without_private_values(self):
        config = sample()
        env = config["services"]["ghestiroo_dev"]["environment"]
        env.update(SMSIR_API_KEY="", SMSIR_LOGIN_TEMPLATE_ID="invalid", NEXT_PUBLIC_APP_URL="https://SET_YOUR_DOMAIN")
        errors = " ".join(server_config.validate(config))
        self.assertIn("SMSIR_API_KEY", errors)
        self.assertIn("SMSIR_LOGIN_TEMPLATE_ID", errors)
        self.assertIn("HTTPS site origin", errors)
        self.assertNotIn(env["SESSION_SECRET"], errors)

    def test_wrong_origin_bridge_and_published_private_ports_are_rejected(self):
        config = deepcopy(sample())
        config["services"]["admin-api"].update(ports=[{"published": "8040"}])
        config["services"]["admin-api"]["environment"]["ADMIN_BRIDGE_SECRET"] = "z"*32
        config["services"]["ghestiroo_dev"]["environment"].update(AUTH_ALLOWED_ORIGINS="*", AUTH_SECURE_COOKIES="false")
        errors = " ".join(server_config.validate(config))
        self.assertIn("must match", errors)
        self.assertIn("without wildcards", errors)
        self.assertIn("Do not publish", errors)
        self.assertIn("SECURE_COOKIES", errors)


if __name__ == "__main__":
    unittest.main()
