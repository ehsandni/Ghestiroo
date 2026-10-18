# Automatic production deployment

`develop` is for the owner's local Docker environment (`ghestiroo_develop`, port
3030). A merge into develop does not publish the live website or reach into a
personal computer. `main` is the production source for `https://ghestiroo.ir` and
`https://ghestiroo.ir/admin`.

## Transport and current setup status

On 2026-10-18, both public health URLs returned HTTP 200 from a GitHub-hosted
runner. TCP port 22 on `193.105.234.51` timed out both locally and from that
runner. This is a connectivity observation, not an SSH authentication failure.
The diagnostic run is
https://github.com/ehsandni/Ghestiroo/actions/runs/39106633729.

Production therefore uses an outbound self-hosted Actions runner on the server.
Application images are built on GitHub-hosted Ubuntu runners and downloaded from
GitHub Container Registry. The personal SSH key, personal computer, and company
VPN are not involved in recurring releases. Initial server installation still
requires a working SSH connection or the provider's console.

The workflow is inert until the runner is installed and the repository variable
`PRODUCTION_DEPLOY_ENABLED` is set to `true`. No application has been deployed by
adding these files. Do not enable it before inspecting the server's actual local
Dockerfile modifications and confirming that their runtime dependency changes,
if any, are represented in the GitHub-built images.

## One-time server installation

Use the existing `ghestiroo-server` SSH alias from PowerShell. Run the initial
installation from an isolated checkout of the reviewed automation branch; do not
reset, clean or overwrite `/opt/ghestiroo` to obtain these scripts.

Before installation, inspect:

```sh
cd /opt/ghestiroo
git status --short
git branch --show-current
git diff -- Dockerfile services/admin/Dockerfile compose.yaml
sudo docker compose -p ghestiroo --env-file .env.compose.local -f compose.yaml ps
```

Do not paste `.env.compose.local`, rendered Compose output, container environment
values, passwords or private keys into Actions or chat logs. The installed helper
has a safe inventory command which reports only revision identifiers, paths,
volume names and health status.

On GitHub, open:
https://github.com/ehsandni/Ghestiroo/settings/actions/runners/new

Select Linux / x64 and obtain the temporary registration token. It is entered
into a hidden prompt on the server, not saved in this repository or sent in a
command argument. An administrator may instead obtain the temporary token from
GitHub's runner registration API and send it to the installer through stdin.

From the reviewed checkout, run:

```sh
sudo bash scripts/production/install-runner.sh
```

The installer checks the live project and outbound connectivity before changes.
It installs the checksum-verified official runner and a systemd service under the
dedicated account `ghestiroo-actions`, with label `ghestiroo-production`. That
account receives neither general sudo nor membership of the Docker group. Its
single sudo command is the root-owned `/usr/local/sbin/ghestiroo-deploy`, without
arguments. The helper is installed from the reviewed source; later helper changes
require deliberately reinstalling it.

The installer never rebuilds or stops the live application and never runs a
migration. Confirm the runner is Online in GitHub and recheck the website and
admin health. The server needs outbound HTTPS access to the endpoints documented
by GitHub for Actions runners and GHCR. It does not need a new inbound port.

After reviewing the inventory and Dockerfile changes, and confirming the image
build checks pass, set `PRODUCTION_DEPLOY_ENABLED=true` in:
https://github.com/ehsandni/Ghestiroo/settings/variables/actions

Merge the automation through the normal review process. `main` changes publish
production; do not merge unrelated develop changes just to install automation.
Because the repository's default branch is develop, the workflow file must also
be present on develop for the Run workflow button to be available. Main push
events work when the workflow exists on main, independently of the default
branch. Select main when manually redeploying.

No permanent production secret is needed in GitHub. Each deployment uses the
job's short-lived `GITHUB_TOKEN`, limited to repository contents and package read
access. The build job has package write access. GHCR packages are linked to this
repository through the image source label; preserve the repository's Actions
access to both packages if their permissions are changed later.

## Release sequence

1. Only a push to main, or a manual run selected on main, can enter production.
   A single concurrency group serializes workflow runs; a server file lock also
   prevents simultaneous deployment attempts. Develop and PR jobs never use the
   production runner.
2. GitHub-hosted runners test the deployment safeguards, build the web/admin
   images, and publish immutable digests. Public Next.js build arguments use
   `https://ghestiroo.ir`; private runtime settings remain on the server.
3. The production runner has no checkout step. It sends a small request over
   stdin to the installed helper. The helper verifies the current GitHub main
   SHA, downloads that revision's Compose file, and checks the image labels and
   digests. Registry credentials exist only temporarily under `/run`.
4. The helper reads current container labels, rendered configuration, mounts and
   schema heads without printing secrets. It refuses changes to existing volume
   identities, database credentials/image, port 3030 binding, private API/database
   ports, and network layout. Unknown/newer database migrations stop the release.
5. Images are pulled and checked before stopping application writers. The
   current db container stays running and is never recreated by the deployer.
6. The website and admin writers stop briefly. A PostgreSQL dump, both application
   data volumes, the private env file, current configuration, and local Dockerfile
   changes are saved under `/opt/ghestiroo/.deploy/backups/` with private access.
   Backup failure restarts the original application containers without applying
   the release.
7. Only after a successful backup does the new admin container start and run its
   normal migration/initialization command. The new web container follows a
   healthy admin. No build or dependency download runs on the production server.
8. Container health, database migration heads and both local health URLs are
   verified. A separate GitHub-hosted job checks the public HTTPS endpoints.

This single-server Compose update has a brief maintenance interval while writers
are stopped, backups are taken and containers start. It is not a zero-downtime
rollout. There is no manual approval prompt for each release after setup.

## Files, data and recovery

The existing `/opt/ghestiroo` Git checkout, Dockerfiles and `.env.compose.local`
are preserved. Each release's Compose files live under `.deploy/releases/` and
use the existing private env file, exact Compose project `ghestiroo`, and existing
named volumes. The images contain the new main code; the original checkout is
not destructively updated. The actual deployed SHA and image digests are recorded
in root-only `.deploy/current.json`, and the active Compose paths are also on
container labels. `git rev-parse HEAD` in the original checkout is not the image's
deployment revision.

For a failed runtime-only release with no attempted schema migration, the helper
can restore the previous application images/configuration and recheck health.
If a schema migration was attempted or the schema changed, it stops application
writers and leaves the database and backups intact for deliberate recovery.
It does not automatically downgrade, restore the database, delete volumes, or
discard purchases made by customers. Backup paths are reported without contents.

Backups and images are not automatically pruned by this initial implementation.
Monitor disk usage and establish backup retention/off-server copies separately.
Keep the runner restricted to trusted workflows; repository write access is a
production capability. Never run PR application code on this runner.

## Validation

`python3 -m unittest discover -s tests/deployment -v` exercises volume/credential
preservation, runtime recovery, fail-closed migration handling, secret-safe errors,
and backup-before-migration ordering with fake Docker metadata. It does not touch
a running database. `production-validation.yml` also checks installer shell syntax,
renders Compose with dummy values and builds both Dockerfiles on GitHub without
deploying. Workflow syntax/runner labels are checked using checksum-verified
actionlint. Actual runner registration and the first production release still
require verification after one-time server access is available.
