"""OCR local apenas das versões novas. Nunca promove automaticamente imagens a fatos."""
import json
from pathlib import Path
import media35
d=Path('content-inbox/revisao')
w=json.loads((d/'drive/pending.json').read_text('utf8'))
f=json.loads((d/'fila.json').read_text('utf8'))
media35.out=d/'drive/media'
media35.out.mkdir(exist_ok=True)
for c in w['changes']:
    x=f['docs'][c['sha']]
    if x['text'] or c['duplicate']:continue
    ext=Path(x['path']).suffix.lower()
    if ext not in ['.png','.jpg','.jpeg','.jfif','.webp','.psd','.docx','.mp4','.mp3','.wav','.ttf','.dam','.json']:continue
    media35.run((c['sha'],x))
    file=media35.out/(c['sha']+'.json')
    if file.exists():
        info=json.loads(file.read_text('utf8'))
        x['mediaReview']=info.get('text','')
        if len(x['mediaReview'])>=50:
            x['text']=x['mediaReview']
            x['state']='OCR a conferir'
tmp=d/'fila.media.tmp'
tmp.write_text(json.dumps(f,ensure_ascii=False),'utf8')
tmp.replace(d/'fila.json')
