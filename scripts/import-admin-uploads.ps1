param([string]$Source = 'data/admin/uploads', [string]$Volume = 'ghestiroo_admin_data')
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Source -PathType Container)) { throw 'Upload source directory does not exist.' }
$uploadSource = (Resolve-Path -LiteralPath $Source).Path
& docker volume create $Volume | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Cannot prepare the upload volume.' }
$uploadCopy = @'
from pathlib import Path
import hashlib, shutil, os
source, target = Path('/source'), Path('/app/data/admin/uploads')
target.mkdir(parents=True, exist_ok=True)
for file in source.iterdir():
    if not file.is_file(): continue
    destination = target / file.name
    if destination.exists():
        if hashlib.sha256(destination.read_bytes()).digest() != hashlib.sha256(file.read_bytes()).digest():
            raise RuntimeError('An existing upload differs; refusing to overwrite it.')
    else:
        shutil.copyfile(file, destination)
    os.chown(destination, 1001, 1001)
os.chown(target, 1001, 1001)
os.chown(target.parent, 1001, 1001)
print('Uploads copied and verified without replacing existing files.')
'@
& docker run --rm --user 0 --network none --mount "type=bind,source=$uploadSource,target=/source,readonly" --mount "type=volume,source=$Volume,target=/app/data/admin" ghestiroo-admin:local python -c $uploadCopy
if ($LASTEXITCODE -ne 0) { throw 'Upload import failed.' }
