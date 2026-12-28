"""Drive somente leitura. Escreve versões imutáveis no espelho e preserva o CSV anterior."""
import csv, hashlib, json, os, re, shutil, sys, uuid
from pathlib import Path
from datetime import datetime, timedelta
base=Path('content-inbox/revisao/drive')
root=Path(os.getenv('ATRIAS_ACERVO',Path.home()/'Documents/Projects/contos-de-atrias')).resolve()
inv=root/'acervo/inventario.csv'
def digest(p):
    with p.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
def read(name,default=None):
    p=base/name
    return json.loads(p.read_text('utf-8-sig')) if p.exists() else default
def save(name,obj):
    p=base/name
    tmp=p.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=1),'utf8')
    tmp.replace(p)
def date_label(label,now):
    if re.match(r'^\d+:\d+',label) or label=='Today':return now.date().isoformat()
    if label=='Yesterday':return (now-timedelta(days=1)).date().isoformat()
    for fmt in ['%b %d, %Y','%b %d']:
        try:
            d=datetime.strptime(label,fmt)
            if d.year==1900:d=d.replace(year=now.year)
            return d.date().isoformat()
        except ValueError:pass
    return ''
def fileid(url):
    m=re.search(r'[-\w]{20,}',url)
    return m[0] if m else None
def inventory():
    with inv.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f,delimiter=';'))
def plan():
    if (base/'pending.json').exists():raise RuntimeError('Lote pendente')
    rows=inventory()
    local={fileid(r['drive']):r for r in rows if fileid(r['drive'])}
    scan=read('scan.json')
    now=datetime.fromtimestamp(scan['at']/1000)
    prev=read('remote.json',{})
    files=scan['files']
    if not files or scan['todo']:raise RuntimeError('Varredura incompleta')
    work=dict(run=uuid.uuid4().hex,inventory=digest(inv),fetch=[],missing=sorted(local.keys()-files.keys()),moved=[],metadata={},unknown=[])
    for id,r in files.items():
        if not re.fullmatch('[A-Za-z0-9_-]{8,}',id) or id!=r['id']:raise ValueError('ID')
        day=date_label(r['date'],now)
        meta=dict(day=day,size=r['size'],path=r['path'],label=r['date'])
        work['metadata'][id]=meta
        a=local.get(id)
        last=prev.get(id)
        if not day:work['unknown'].append(id)
        if last and last['path']!=r['path']:work['moved'].append(id)
        # O Drive arredonda o tamanho e oculta segundos. Rechecar edições do dia.
        legacy=not a and not last and (not prev or '/Novos Assets/' in r['path']) and day and day<now.date().isoformat()
        changed=(not a and not last and not legacy) or not day or day==now.date().isoformat()
        if legacy:work.setdefault('baseline',[]).append(id)
        if last:
            changed |= (day,r['size'])!=(last['day'],last['size']) or last.get('recent',False) or (last.get('retry',False) and last.get('attempts',0)<2)
        elif a:
            changed |= day!=a['modificado']
        meta['recent']=day==now.date().isoformat()
        if changed:work['fetch'].append(r)
        elif last and last.get('retry'):
            meta.update(retry=True,attempts=last.get('attempts',2))
            work.setdefault('deferred',[]).append(id)
    save('plan.json',work)
    print('Drive',len(files),'baixar',len(work['fetch']),'sem data',len(work['unknown']),'ausentes',len(work['missing']),'movidos',len(work['moved']))
def stage():
    work=read('plan.json')
    if digest(inv)!=work['inventory']:raise RuntimeError('Inventário alterado em paralelo')
    rows=inventory()
    local={fileid(r['drive']):r for r in rows if fileid(r['drive'])}
    known={r['sha256']:r['local'] for r in rows}
    changes=[]
    for r in work['fetch']:
        id=r['id']
        receipt=read('incoming/'+id+'.json')
        if not receipt or receipt['run']!=work['run']:
            work.setdefault('deferred',[]).append(id)
            work['metadata'][id]['retry']=True
            work['metadata'][id]['attempts']=read('remote.json',{}).get(id,{}).get('attempts',0)+1
            continue
        p=base/'incoming'/id
        sha=digest(p)
        old=local.get(id)
        if old and old['sha256']==sha:continue
        ext=Path(receipt['file']).suffix.lower()
        if not re.fullmatch(r'\.[a-z0-9]{1,10}',ext):ext='.bin'
        title=re.sub(r'[\x00-\x1f<>:"/\\|?*]','_',Path(receipt['file']).stem)[:90].strip(' .')
        title='_'+title+ext
        target=known.get(sha,'acervo/drive-incremental/'+sha[:24]+'/'+title)
        dest=(root/target).resolve()
        if not dest.is_relative_to(root/'acervo'):raise ValueError(target)
        if not dest.exists():
            dest.parent.mkdir(parents=True,exist_ok=True)
            tmp=dest.with_suffix('.partial')
            shutil.copyfile(p,tmp)
            if digest(tmp)!=sha:raise RuntimeError('Cópia incompleta')
            tmp.replace(dest)
        if digest(dest)!=sha:raise RuntimeError('Hash divergente')
        if old is None:
            old=dict(drive='https://drive.google.com/open?id='+id,categoria='Drive incremental')
            rows.append(old)
        changes.append(dict(id=id,old=old.get('sha256'),sha=sha,duplicate=sha in known,path=r['path']))
        old.update(titulo=r['name'],origem=r['path'],local=target,modificado=work['metadata'][id]['day'],bytes=str(p.stat().st_size),sha256=sha,reuso='sim' if sha in known else 'não')
        known[sha]=target
    work['changes']=changes
    if changes:
        if not rows or any(set(row)!=set(rows[0]) for row in rows):raise RuntimeError('Colunas inválidas')
        batch=base/'batches'/work['run']
        batch.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(inv,batch/'before.csv')
        shutil.copyfile(base.parent/'fila.json',batch/'before.json')
        tmp=inv.with_suffix('.incremental')
        with tmp.open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter=';')
            w.writeheader();w.writerows(rows)
        work['after']=digest(tmp)
        save('pending.json',work)
        resume()
    else:finish(work)
    print('Pendências de download',len(work.get('deferred',[])))
    print('Versões novas ou alteradas',len(changes))
def resume():
    w=read('pending.json')
    if digest(inv)==w['after']:return
    tmp=inv.with_suffix('.incremental')
    if digest(inv)!=w['inventory'] or digest(tmp)!=w['after']:raise RuntimeError('Reconciliar inventário')
    tmp.replace(inv)
def finish(w):
    if w.get('changes') and not (base/'batches'/w['run']/'propostas.json').exists():raise RuntimeError('Revisão incompleta')
    save('remote.json',w['metadata'])
    save('last.json',{k:v for k,v in w.items() if k not in ['metadata','fetch']})
    (base/'pending.json').unlink(missing_ok=True)
if __name__=='__main__':
    {'plan':plan,'stage':stage,'resume':resume,'finish':lambda:finish(read('pending.json'))}[sys.argv[1]]()
