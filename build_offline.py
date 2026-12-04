"""Package the complete observatory as one HTML file."""
from base64 import b64encode
from pathlib import Path

dist = Path(__file__).resolve().parent
def asset(name):
    return 'data:image/webp;base64,' + b64encode((dist / name).read_bytes()).decode('ascii')

page = (dist / 'index.html').read_text(encoding='utf-8')
css = (dist / 'style.css').read_text(encoding='utf-8').replace('ridge.webp', asset('ridge.webp'))
page = page.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
page = page.replace('<a id="download" href="Airmere.html" download>Offline copy</a>', '')
scripts = []
for name in ['instruments.js', 'app.js']:
    page = page.replace(f'<script defer src="{name}"></script>', '')
    code = (dist / name).read_text(encoding='utf-8').replace("'barometer.webp'", repr(asset('barometer.webp')))
    scripts.append('<script>' + code + '</script>')
(dist / 'Airmere.html').write_text(page.replace('</body>', '\n'.join(scripts) + '</body>'), encoding='utf-8')
