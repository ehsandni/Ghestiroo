"""Check rendered Compose configuration without printing secrets or sending SMS."""
import argparse
import json
import subprocess
from urllib.parse import urlsplit


def validate(config):
    errors = []
    services = config.get("services", {})
    web = services.get("ghestiroo_dev", {})
    env = web.get("environment", {})
    admin = services.get("admin-api", {}).get("environment", {})
    database = services.get("db", {}).get("environment", {})
    for name, values, minimum in (("SESSION_SECRET", env, 32), ("ADMIN_BRIDGE_SECRET", env, 32),
                                  ("POSTGRES_PASSWORD", database, 14), ("ADMIN_BOOTSTRAP_PASSWORD", admin, 14)):
        value = str(values.get(name) or "")
        if len(value) < minimum or "replace-with" in value.lower():
            errors.append(f"Set {name} with at least {minimum} characters.")
    if not admin.get("ADMIN_BOOTSTRAP_USER"):
        errors.append("Set ADMIN_BOOTSTRAP_USER.")
    if env.get("ADMIN_BRIDGE_SECRET") != admin.get("ADMIN_BRIDGE_SECRET"):
        errors.append("The website and admin ADMIN_BRIDGE_SECRET must match.")
    url = str(env.get("NEXT_PUBLIC_APP_URL") or "").rstrip("/")
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.path not in ("", "/")
            or parsed.query or parsed.fragment or parsed.username or parsed.password
            or any(word in (parsed.hostname or "").lower() for word in ("set_your", "your_domain", "example."))):
        errors.append("Set NEXT_PUBLIC_APP_URL to the real HTTPS site origin.")
    origins = [origin.strip().rstrip("/") for origin in str(env.get("AUTH_ALLOWED_ORIGINS") or "").split(",")]
    if url not in origins or "*" in ",".join(origins):
        errors.append("AUTH_ALLOWED_ORIGINS must include the exact HTTPS site origin, without wildcards.")
    if web.get("build", {}).get("args", {}).get("NEXT_PUBLIC_APP_URL") != env.get("NEXT_PUBLIC_APP_URL"):
        errors.append("The website build and runtime public URLs must match; rebuild after changing the domain.")
    if env.get("AUTH_SECURE_COOKIES") != "true" or admin.get("ADMIN_SECURE_COOKIES") != "true":
        errors.append("Enable AUTH_SECURE_COOKIES and ADMIN_SECURE_COOKIES for HTTPS.")
    if admin.get("ADMIN_DEMO_PAYMENTS", "false") != "false":
        errors.append("Set ADMIN_DEMO_PAYMENTS=false before accepting real sales.")
    if env.get("SMS_DRIVER") != "smsir" or env.get("SMS_TEST_MODE") != "false":
        errors.append("Use SMS_DRIVER=smsir and SMS_TEST_MODE=false for the server.")
    if not str(env.get("SMSIR_API_KEY") or "").strip():
        errors.append("Set the new SMSIR_API_KEY.")
    for key in ("SMSIR_REGISTER_TEMPLATE_ID", "SMSIR_LOGIN_TEMPLATE_ID", "SMSIR_PASSWORD_RESET_TEMPLATE_ID"):
        value = str(env.get(key) or "").strip()
        if not value.isascii() or not value.isdigit() or int(value) <= 0:
            errors.append(f"Set the positive numeric {key} for an approved SMS.ir template.")
    if not str(env.get("SMSIR_OTP_PARAMETER") or "").strip():
        errors.append("Set SMSIR_OTP_PARAMETER to the template parameter name.")
    for service in ("db", "admin-api"):
        if services.get(service, {}).get("ports"):
            errors.append(f"Do not publish the {service} port.")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", default=".env.server")
    args = parser.parse_args()
    result = subprocess.run(["docker", "compose", "--env-file", args.env_file, "-f", "compose.yaml",
                             "config", "--format", "json"], capture_output=True, text=True, encoding="utf-8")
    if result.returncode:
        parser.exit(1, "Compose configuration cannot be rendered; check the env-file path and required settings.\n")
    try:
        errors = validate(json.loads(result.stdout))
    except (ValueError, TypeError, KeyError):
        parser.exit(1, "Compose returned an invalid configuration.\n")
    if errors:
        for error in errors:
            print(error)
        parser.exit(1, "Server configuration is incomplete. No service was started and no SMS was sent.\n")
    print("Server configuration passed. Secrets are masked; SMS delivery has not been tested.")


if __name__ == "__main__":
    main()
