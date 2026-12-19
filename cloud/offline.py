"""Package the complete static experience, including the interactive research section."""
from pathlib import Path
import base64,json,sys,re
HERE=Path(__file__).resolve().parent
src=HERE.parent/'static'
def url(p):return 'data:image/'+('jpeg' if p.suffix=='.jpg' else 'png')+';base64,'+base64.b64encode(p.read_bytes()).decode()
images={x.stem:url(x) for ext in ('*.png','*.jpg') for x in src.glob(ext) if x.stem not in {'cover','basket'}}
images.update({'/static/'+x.relative_to(src).as_posix():url(x) for x in (src/'household').glob('*.jpg')})
html=(src/'index.html').read_text(encoding='utf-8')
for file in re.findall(r'<link rel="stylesheet" href="/static/([^"/]+\.css)">',html):
 css=(src/file).read_text(encoding='utf-8').replace('/static/basket.jpg',url(src/'basket.jpg'))
 html=html.replace(f'<link rel="stylesheet" href="/static/{file}">','<style>'+css+'</style>')
scripts='<script>window.FRESH_STATIC=true;window.FRESH_IMAGES='+json.dumps(images)+';</script>'
for js in re.findall(r'<script src="/static/([^"/]+\.js)"></script>',html):
 scripts+='<script>'+(src/js).read_text(encoding='utf-8').replace('</script>','<\\/script>')+'</script>'
html=html[:html.index('<script')]+scripts+'</body></html>'
out=Path(sys.argv[1]) if len(sys.argv)>1 else HERE/'offline.html'
out.write_text(html,encoding='utf-8')
print(out,out.stat().st_size)
