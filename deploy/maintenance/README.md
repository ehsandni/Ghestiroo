# Host Docker retention

This systemd job runs on the production server, without a desktop session, VPN
or Codex scheduler. Its default CLI mode is a dry run. It is intentionally
limited to image repositories prefixed `ghestiroo-` or `jahan-bastan-` and unused
Docker build cache. It never removes containers, volumes, networks, project
files, uploads, environment files, release snapshots or database backups.

## Retention and safety

- Every existing container protects its image, including stopped previews.
- The three newest unique builds per image repository are kept, along with
  three observed production versions per Compose project/service. An image
  alias does not consume an extra version slot.
- Current Compose image references and Dockerfile build bases are protected.
  The latest two frozen rollback snapshots in `/var/lib/ghestiroo-releases`
  also protect their image IDs. Additional pins belong in `pinned_images`.
- Only unprotected images older than seven days are eligible. At most 100
  image tags are removed per run, with no force flag and no parent pruning.
- Normal cache cleanup considers unused records older than 72 hours and
  targets a 2 GiB cache maximum. At 80% disk use, those limits become 24 hours
  and 1 GiB. Active cache records and image/container layers are managed and
  protected by Docker. These are targets, not a limit on data or active layers.
- Builds, deployment processes, held deployment locks, missing configuration,
  unhealthy services or a changed container snapshot stop cleanup. It checks
  current image protections again before every removal. It never restarts apps.
- Only host metadata is read using `ctr`; all image deletions use Docker.
  No direct containerd/blob/filesystem removal is used.
- No metadata/configuration parsing error weakens retention. The service fails
  closed and records a sanitized reason in the system journal. No runtime
  environment or credential values are written into its reports.

The timer runs every six hours with up to 15 minutes of jitter and catches up
after a reboot. Only one run can hold its cleanup lock. The service runs at
low CPU/I/O priority with project files read-only. Native deployment tools
should continue using the existing release/deployment locks. Operators can
also stop this timer before maintenance or image retagging.

This does not delete database data or old source/backups to enforce a disk
quota. Those can still fill disk and require a separate retention decision.
The existing Ghestiroo watchdog's disk alerts remain in place.

## Install / update on the authorized host

Requires Python 3, PyYAML, systemd, Docker/buildx and the local containerd CLI.
The server already provides these. Copy these files to the server first, then:

```sh
sudo install -d -m 700 /var/lib/server-docker-retention
sudo install -m 755 docker_retention.py /opt/ghestiroo-operations/docker_retention.py
sudo install -m 600 retention.json /etc/server-docker-retention.json
sudo install -m 644 server-docker-retention.service server-docker-retention.timer /etc/systemd/system/
sudo systemd-analyze verify /etc/systemd/system/server-docker-retention.service /etc/systemd/system/server-docker-retention.timer
sudo python3 /opt/ghestiroo-operations/docker_retention.py
sudo systemctl daemon-reload
sudo systemctl start server-docker-retention.service
sudo systemctl enable --now server-docker-retention.timer
```

Before replacing an installed policy, keep a private copy of its configuration.
Inspect the initial dry-run plan and successful service execution before enabling
the timer. The service itself only uses the host Docker socket, not stored
registry credentials or remote Docker contexts.

```sh
sudo systemctl list-timers server-docker-retention.timer
sudo journalctl -u server-docker-retention.service -n 30 --no-pager
sudo cat /var/lib/server-docker-retention/latest-report.json
sudo python3 /opt/ghestiroo-operations/docker_retention.py   # dry-run
sudo systemctl disable --now server-docker-retention.timer # pause scheduling
```

`history.json` retains the last three observed image IDs for each production
service; `latest-plan.json` and `latest-report.json` are overwritten, not
unbounded logs. Files are root-only. Reports list image references, never
rendered Compose environments. A skipped run leaves services untouched.

For safety tests (fake metadata/commands, no real engine mutation):

```sh
python3 -m unittest discover -s deploy/maintenance -p 'test_*.py'
```
