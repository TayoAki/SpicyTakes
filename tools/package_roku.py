"""Build a deterministic Roku sideload ZIP and verify its complete payload.

This does not create an encrypted/signed .pkg; use Roku's Developer Application
Installer with your existing signing key if the submission workflow requires it.
"""
import hashlib
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'dist' / 'SpicyTakes.zip'
PAYLOAD_DIRS = ('source', 'components', 'images', 'fonts', 'data', 'sounds')


def main():
    manifest = dict(line.split('=', 1) for line in (ROOT / 'manifest').read_text().splitlines() if '=' in line)
    version = '.'.join(manifest[k] for k in ('major_version', 'minor_version', 'build_version'))
    if manifest.get('supports_input_launch') == '1':
        raise SystemExit('Input launch is not implemented; do not advertise it.')
    files = [ROOT / 'manifest']
    for directory in PAYLOAD_DIRS:
        files += sorted(p for p in (ROOT / directory).rglob('*') if p.is_file() and not p.name.startswith('.'))
    names = {p.relative_to(ROOT).as_posix() for p in files}
    # Validate constant package resource references before writing a release artifact.
    for source in files:
        if source.suffix not in ('.brs', '.xml') and source.name != 'manifest':
            continue
        for reference in re.findall(r'pkg:/([^"\s<>]+\.(?:brs|xml|png|jpg|jpeg|ttf|json|wav))', source.read_text()):
            if reference not in names:
                raise SystemExit(f'Missing resource {reference} in {source.relative_to(ROOT)}')
    OUTPUT.parent.mkdir(exist_ok=True)
    temporary = OUTPUT.with_suffix('.zip.tmp')
    with zipfile.ZipFile(temporary, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for file in sorted(files):
            info = zipfile.ZipInfo(file.relative_to(ROOT).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            z.writestr(info, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(temporary) as z:
        assert z.testzip() is None
        assert set(z.namelist()) == names
        for file in files:
            assert z.read(file.relative_to(ROOT).as_posix()) == file.read_bytes()
    size = temporary.stat().st_size
    if size > 4_000_000:
        raise SystemExit(f'Package exceeds Roku 4 MB limit: {size} bytes')
    temporary.replace(OUTPUT)
    result = {'version': version, 'file': OUTPUT.name, 'bytes': size, 'files': len(files),
              'sha256': hashlib.sha256(OUTPUT.read_bytes()).hexdigest(), 'format': 'sideload ZIP (not signed .pkg)'}
    (OUTPUT.parent / 'SpicyTakes-build.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
