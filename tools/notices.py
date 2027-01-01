"""Collect the license texts of everything bundled in the app into THIRD-PARTY-NOTICES.txt.
Usage: notices.py node_modules   (a folder where markdown-it and jspdf were installed)"""
import json, pathlib, subprocess, sys
out, missing = [], []
def add(name, files):
    texts = [f.read_text(errors='replace').strip() for f in files]
    (out if texts else missing).append(f"{'=' * 78}\n{name}\n{'=' * 78}\n\n" + '\n\n'.join(texts) if texts else name)
look = lambda d: sorted(f for f in pathlib.Path(d).iterdir() if f.is_file() and f.name.upper().split('.')[0].split('-')[0] in ('LICENSE', 'LICENCE', 'COPYING', 'NOTICE', 'PATENTS', 'UNLICENSE'))
lib = pathlib.Path('server/pb_public/lib')
add('Barlow Semi Condensed (fonts in the web page)', [lib / 'barlow.LICENSE'])
add('markdown-it-chords (forked, in the web page)', [lib / 'markdown-it-chords.LICENSE'])
N = pathlib.Path(sys.argv[1])
def npm(name, seen=set()):
    if name in seen or not (N / name).exists(): return
    seen.add(name); p = json.loads((N / name / 'package.json').read_text()); add(f"{name} {p['version']} (in the web page), {p.get('license')}", look(N / name))
    for d in p.get('dependencies', {}): npm(d)
npm('markdown-it'); npm('jspdf')
mods = subprocess.run(['go', 'list', '-deps', '-f', '{{with .Module}}{{if not .Main}}{{.Path}} {{.Version}}|{{.Dir}}{{end}}{{end}}', '.'], cwd='server', capture_output=True, text=True, check=True, env={**__import__('os').environ, 'GOOS': 'linux', 'CGO_ENABLED': '0'}).stdout.split('\n')
for m in sorted(set(filter(None, mods))): name, d = m.split('|'); add(name + ' (in the server)', look(d))
root = subprocess.run(['go', 'env', 'GOROOT'], capture_output=True, text=True).stdout.strip(); add('The Go standard library (in the server)', look(root))
pathlib.Path('THIRD-PARTY-NOTICES.txt').write_text('Setlist Seisiún is under the MIT license (see LICENSE). It bundles the work of others, under the licenses below.\n\n' + '\n\n'.join(out) + '\n')
print(len(out), 'notices; without a license file:', missing)
