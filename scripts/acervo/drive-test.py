from pathlib import Path
import runpy,tempfile,shutil,os
from datetime import datetime
script=Path(__file__).with_name('drive-delta.py').resolve()
import contextlib
with tempfile.TemporaryDirectory() as temp, contextlib.chdir(temp):
    os.environ['ATRIAS_ACERVO']=temp

    real=Path('sample.txt')
    real.write_text('Amostra de teste',encoding='utf8')
    d=runpy.run_path(str(script))
    base=d['base'];inv=d['inv']
    inv.parent.mkdir()
    (base/'incoming').mkdir(parents=True)
    (base.parent/'fila.json').write_text('{"docs":{}}')
    inv.write_text('titulo;categoria;origem;local;drive;modificado;bytes;sha256;reuso\n')
    id='example_drive_file_00000001'
    r=dict(id=id,name='Exemplo.txt',path='teste/Exemplo.txt',size='18 KB',date='Oct 7, 2023')
    d['save']('remote.json',{'sentinel':{}})
    def plan():
        d['save']('scan.json',dict(at=datetime.now().timestamp()*1000,files={id:r},todo=[]))
        d['plan']()
        return d['read']('plan.json')
    w=plan()
    assert len(w['fetch'])==1
    shutil.copyfile(real,base/'incoming'/id)
    d['save']('incoming/'+id+'.json',dict(run=w['run'],file=r['name']))
    d['stage']()
    w=d['read']('pending.json')
    assert w['changes'][0]['sha']==d['digest'](real)
    d['resume']()
    d['save']('batches/'+w['run']+'/propostas.json',[])
    d['finish'](w)
    assert not plan()['fetch']
    r['path']='Outra pasta/novo nome.txt'
    w=plan()
    assert not w['fetch'] and w['moved']==[id]
    r['date']='Oct 8, 2023'
    assert len(plan()['fetch'])==1
    d['stage']()
    assert d['read']('last.json')['deferred']==[id]
    assert len(d['inventory']())==1
    print('OK · inclusão, retomada, renomeação, edição e download incompleto')
