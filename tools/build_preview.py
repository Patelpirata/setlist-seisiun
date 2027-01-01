"""Fold the page and some songs into one folder that opens without a server: build_preview.py out-folder [songs.json [lists.json]]"""
import json, pathlib, re, shutil, sys
out = pathlib.Path(sys.argv[1]); P = pathlib.Path('server/pb_public'); h = (P / 'index.html').read_text()
js = lambda f: json.dumps(json.loads(pathlib.Path(f).read_text()), ensure_ascii=False).replace('<', '\\u003c')
data = 'window.PREVIEW_SONGS=' + js(sys.argv[2] if len(sys.argv) > 2 else 'test/songs.json') + (';window.PREVIEW_LISTS=' + js(sys.argv[3]) if len(sys.argv) > 3 else '')
h = re.sub(r'<link rel="(manifest|icon|apple-touch-icon)".*\n', '', h)   # those files are not in the preview
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + (P / 'style.css').read_text() + '</style>')
h = re.sub(r'<script src="([^"]+)"></script>', lambda m: ('<script>' + data + '</script>\n' if m[1] == 'store.js' else '') + '<script>' + re.sub(r'//# sourceMappingURL.*', '', (P / m[1]).read_text()).replace('</script', '<\\/script') + '</script>', h)
out.mkdir(parents=True, exist_ok=True); shutil.copytree(P / 'lib', out / 'lib', dirs_exist_ok=True); (out / 'index.html').write_text(h.replace('\ufffd', '\\ufffd')); print(len(h))
