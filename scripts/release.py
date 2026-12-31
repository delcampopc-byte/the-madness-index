"""Stamp a reviewed checkout with a fresh service-worker cache and patch notes."""
import argparse
from datetime import date
from pathlib import Path
import json
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('build', type=int)
parser.add_argument('--version', required=True, help='Public version, e.g. 5.57')
parser.add_argument('--note', action='append', required=True)
parser.add_argument('--date', type=date.fromisoformat, default=date.today())
args = parser.parse_args()
if not re.fullmatch(r'\d+\.\d+', args.version):
    parser.error('Use major.minor for the version')
engine = Path('madness_index.js')
old = re.search(r"const MI_BUILD = '(\d+)'", engine.read_text())[1]
if args.build <= int(old):
    parser.error('Use a new build number higher than every deployed build')
new = str(args.build)
changes = {}
for path in (engine, Path('service-worker.js'), *Path('.').glob('*.html')):
    text = path.read_bytes().decode()
    if path.suffix == '.js' and f"const MI_BUILD = '{old}'" not in text:
        parser.error(f'Inconsistent build in {path}')
    text = text.replace(f"const MI_BUILD = '{old}'", f"const MI_BUILD = '{new}'")
    text = re.sub(r'\?v=' + old + r'\b', '?v=' + new, text)
    changes[path] = re.sub(r'\bBuild ' + old + r'\b', 'Build ' + new, text)
path = Path('copy.json')
text = path.read_bytes().decode()
notes = json.loads(text)['patch_notes']
notes['badge'] = f'Ver. {args.version} (Build {new})'
notes['items'] = [dict(build='Build ' + new, date=args.date.isoformat(), bullets=args.note)]
start = text.index('{', text.index('"patch_notes"'))
end = start + json.JSONDecoder().raw_decode(text[start:])[1]
newline = '\r\n' if '\r\n' in text else '\n'
patch = json.dumps(notes, ensure_ascii=False, indent=2).replace('\n', newline + '  ')
changes[path] = text[:start] + patch + text[end:]
for path, text in changes.items():
    path.write_bytes(text.encode())
print(f'Stamped {old} → {new}. Review the diff and run regression checks before deployment.')
