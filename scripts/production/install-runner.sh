#!/usr/bin/env bash
# One-time server installation. Does not rebuild, migrate, or stop the application.
set -euo pipefail
umask 077

[[ $EUID -eq 0 ]] || { echo 'Run this installer using sudo.' >&2; exit 1; }
[[ $(uname -m) == x86_64 ]] || { echo 'This deployment configuration requires an x86_64 server.' >&2; exit 1; }
for executable in docker python3 curl tar runuser systemctl visudo; do
  command -v "$executable" >/dev/null || { echo "Missing server tool: $executable" >&2; exit 1; }
done
docker compose version >/dev/null
test -x /usr/bin/python3
test -f /opt/ghestiroo/.env.compose.local
systemctl is-system-running >/dev/null || [[ $(systemctl is-system-running) == degraded ]]

setup_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
runner_user=ghestiroo-actions
runner_home=/var/lib/ghestiroo-actions
runner_dir=$runner_home/runner
runner_version=2.338.0
runner_sha256=af4b794c1bc41d73d40535e3fe092a39f9679cd8d965954c2aca25a05ca41d32

# Complete read-only checks before installing users, services or sudo privileges.
python3 "$setup_dir/deploy.py" --inventory
curl --fail --silent --show-error --connect-timeout 15 --max-time 30 https://api.github.com/rate_limit >/dev/null
registry_status=$(curl --silent --show-error --connect-timeout 15 --max-time 30 -o /dev/null -w '%{http_code}' https://ghcr.io/v2/)
[[ $registry_status == 401 || $registry_status == 200 ]] || { echo 'The server cannot reach GitHub Container Registry.' >&2; exit 1; }

if ! id "$runner_user" >/dev/null 2>&1; then
  useradd --system --user-group --create-home --home-dir "$runner_home" --shell /bin/bash "$runner_user"
fi
[[ $(getent passwd "$runner_user" | cut -d: -f6) == "$runner_home" ]] || { echo 'Unexpected existing runner account home.' >&2; exit 1; }
if id -nG "$runner_user" | tr ' ' '\n' | grep -Eq '^(docker|sudo|wheel)$'; then
  echo 'The Actions account must not have Docker or general sudo access.' >&2
  exit 1
fi
install -d -o root -g root -m 0700 /opt/ghestiroo/.deploy
install -d -o "$runner_user" -g "$runner_user" -m 0700 "$runner_dir"

if [[ ! -f $runner_dir/.runner ]]; then
  # Consume a piped token before dependency installers can read stdin.
  if [[ -t 0 ]]; then
    printf 'Paste the temporary registration token from GitHub Runners settings (input hidden): ' >&2
    IFS= read -r -s runner_registration_token
    printf '\n' >&2
  else
    IFS= read -r runner_registration_token
  fi
  [[ -n $runner_registration_token ]] || { echo 'No registration token was provided.' >&2; exit 1; }
  archive=$(mktemp /tmp/ghestiroo-actions-runner.XXXXXXXX.tar.gz)
  trap 'rm -f -- "$archive"' EXIT
  curl --fail --location --silent --show-error --proto '=https' --tlsv1.2 \
    --connect-timeout 15 --max-time 300 \
    "https://github.com/actions/runner/releases/download/v$runner_version/actions-runner-linux-x64-$runner_version.tar.gz" \
    --output "$archive"
  printf '%s  %s\n' "$runner_sha256" "$archive" | sha256sum --check --status
  tar -xzf "$archive" -C "$runner_dir" --no-same-owner
  chown -R "$runner_user:$runner_user" "$runner_dir"
  cd "$runner_dir"
  ./bin/installdependencies.sh
  export ACTIONS_RUNNER_INPUT_TOKEN=$runner_registration_token
  unset runner_registration_token
  # config.sh supports ACTIONS_RUNNER_INPUT_*; the token is never a command argument.
  runuser -u "$runner_user" -- ./config.sh --unattended \
    --url https://github.com/ehsandni/Ghestiroo --name ghestiroo-production \
    --labels ghestiroo-production --work _work
  unset ACTIONS_RUNNER_INPUT_TOKEN
else
  python3 - "$runner_dir/.runner" <<'PY'
import json,sys
config=json.load(open(sys.argv[1],encoding='utf-8-sig'))
if config.get('gitHubUrl','').rstrip('/').lower() != 'https://github.com/ehsandni/ghestiroo':
    raise SystemExit('An existing runner belongs to a different repository; nothing was replaced.')
PY
fi

install -o root -g root -m 0755 "$setup_dir/deploy.py" /usr/local/sbin/ghestiroo-deploy
sudoers_file=$(mktemp /etc/sudoers.d/.ghestiroo-actions.XXXXXXXX)
trap 'rm -f -- "$sudoers_file"; if [[ -n ${archive:-} ]]; then rm -f -- "$archive"; fi' EXIT
printf '%s\n' 'ghestiroo-actions ALL=(root) NOPASSWD: /usr/local/sbin/ghestiroo-deploy ""' > "$sudoers_file"
chmod 0440 "$sudoers_file"
visudo -cf "$sudoers_file" >/dev/null
install -o root -g root -m 0440 "$sudoers_file" /etc/sudoers.d/ghestiroo-actions

cd "$runner_dir"
if [[ ! -f .service ]]; then
  ./svc.sh install "$runner_user"
fi
./svc.sh start
runner_service=$(<.service)
systemctl is-active --quiet "$runner_service"
printf '%s\n' 'Production runner is active. Existing application containers and data were not modified.'
printf '%s\n' 'Keep PRODUCTION_DEPLOY_ENABLED unset until server inventory and Dockerfile customizations have been reviewed.'
