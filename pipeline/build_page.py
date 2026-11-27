"""Bundle web/ into one HTML file for hosts that want a single page (CSS and JS inlined, data files beside it).
Usage: python3 pipeline/build_page.py <out_dir>"""
import pathlib, re, shutil, sys
root = pathlib.Path(__file__).resolve().parent.parent / "web"
out = pathlib.Path(sys.argv[1]); (out / "data").mkdir(parents=True, exist_ok=True)
html = (root / "index.html").read_text()
body = re.search(r"<body>(.*)</body>", html, re.S).group(1)
body = body.replace('<script src="app.js"></script>', "<script>\n" + (root / "app.js").read_text() + "\n</script>")
css = (root / "style.css").read_text()
css += "\n:root{color-scheme:dark}\n#foot{padding-bottom:calc(7px + env(safe-area-inset-bottom,0px))}\n"
page = "<title>Pakistan as a strategy game</title>\n<style>\n" + css + "</style>\n" + body
(out / "pakistan-strategy-map.html").write_text(page)
for f in (root / "data").glob("*.*"): shutil.copy(f, out / "data" / f.name)
print("wrote", out)
