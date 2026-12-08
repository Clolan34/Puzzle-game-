import sys,re,json,mimetypes,base64
from pathlib import Path
r=Path('dist')
def data(p):return 'data:'+(mimetypes.guess_type(p.name)[0] or 'application/octet-stream')+';base64,'+base64.b64encode(p.read_bytes()).decode()
s=(r/'index.html').read_text();s=re.sub(r'<script type="module"[^>]*></script>|<link rel="stylesheet"[^>]*>','',s);css=next((r/'assets').glob('*.css')).read_text()
css=re.sub(r'url\(([^)]+)\)',lambda m:'url('+data(r/'assets'/Path(m[1].strip('"\'')).name)+')',css)
js=next((r/'assets').glob('*.js')).read_text().replace('</script','<\\/script');assets={p.name:data(p) for p in (r/'art').iterdir()};Path(sys.argv[1]).write_text(s.replace('</head>','<style>'+css+'</style></head>').replace('</body>','<script>window.RELIC_ART='+json.dumps(assets)+'</script><script type="module">'+js+'</script></body>'))
