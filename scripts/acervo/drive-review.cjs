const fs=require('node:fs')
const root='content-inbox/revisao/',dir=root+'drive/'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
function write(p,v){fs.writeFileSync(p+'.tmp',typeof v==='string'?v:JSON.stringify(v,null,2));fs.renameSync(p+'.tmp',p)}
const plain=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const words=t=>new Set(plain(t).split(' ').filter(w=>w.length>=5))
const sentences=t=>t.split(/(?<=[.!?])\s+|\n+/u).flatMap(x=>x.match(/.{1,700}(?:\s|$)/gu)||[]).map(x=>x.trim()).filter(Boolean)
const clean=t=>t.replace(/[\n\r|<>\[\]]/g,' ')
function delta(now,old){
 const prev=new Set(sentences(old).map(s=>s.normalize('NFC')))
 return [...new Set(sentences(now).filter(s=>!prev.has(s.normalize('NFC'))))]
}
function matches(quote,source,docs,previous){
 const keys=words(quote),hits=[]
 for(const [id,d] of Object.entries(docs)){
  if(id===source||id===previous||!d.text)continue
  let best
  for(const s of sentences(d.text)){
   const v=words(s),n=[...keys].filter(k=>v.has(k)).length
   if(n<2||n/Math.min(keys.size,v.size)>.82)continue
   const weight=n/Math.sqrt(v.size)
   if(!best||weight>best.weight)best={id,name:d.name,text:s,weight}
  }
  if(best)hits.push(best)
 }
 return hits.sort((a,b)=>b.weight-a.weight).slice(0,3)
}
async function review(work,before,docs,pages,ask){
 const results=[]
 for(const change of work.changes){
  const {sha,old,path}=change,d=docs[sha]
  if(!d)throw Error('Fonte ausente no índice')
  const common={sha,old,path}
  const changes=delta(d.text,before[old]?.text||'')
  const removed=delta(before[old]?.text||'',d.text)
  if(removed.length)results.push({...common,status:'Revalidar afirmações antigas',removed})
  if(change.duplicate){results.push({...common,status:'Cópia já indexada'});continue}
  if(!changes.length){results.push({...common,status:d.text?'Sem trecho novo':'Revisão manual de mídia'});continue}
  for(const quote of changes){
   if(quote.length<18){results.push({...common,status:'Fragmento curto',quote});continue}
   const text=' '+plain(quote)+' '
   const entities=pages.filter(x=>text.includes(' '+plain(x.name).replace(/^(a|o) /,'')+' '))
   const evidence=matches(quote,sha,docs,old)
   const candidates=entities.slice(0,5).map(x=>({name:x.name,slug:x.slug,body:(x.description+' '+JSON.stringify(x.data.sections||[])).slice(0,3800)}))
   const scores=await ask({trecho:quote,verbetes:candidates,fontes:evidence.map(x=>({nome:x.name,trecho:x.text}))},{
    fact:'O trecho afirma um fato concreto estabelecido do universo ficcional de Átrias?',
    fresh:'Há informação factual específica ausente dos verbetes?',
    support:'Alguma fonte distinta confirma o mesmo fato central além de citar os mesmos nomes?',
    conflict:'Há incompatibilidade explícita entre trecho, fontes ou verbetes?',
    private:'Há segredo, reviravolta, dado pessoal, bastidor ou instrução ao mestre?',
    map:'O trecho confirma uma localização ou relação geográfica específica?',
    newEntity:'Há entidade nomeada distinta que mereça um novo verbete?'
   })
   const safe=scores.fact>=.9&&scores.fresh>=.9&&scores.support>=.9&&scores.conflict<.25&&scores.private<.25&&evidence.length>0
   const status=scores.private>=.5?'Reservado':scores.conflict>=.6?'Conflito':safe&&d.state!=='OCR a conferir'&&d.state!=='OCR'?'Candidato ao próximo deploy':'Revisão manual'
   results.push({...common,status,quote,scores,evidence,targets:candidates.map(x=>x.slug),
    wiki:entities.length?'Revisar verbetes vinculados':scores.newEntity>=.9?'Avaliar novo verbete':'Identificar assunto',
    map:scores.map>=.8?{markers:[...new Set(entities.flatMap(x=>[x.data.mapMarker,...(x.data.mapReferences||[])]).filter(Boolean))],action:'Conferir mapa e coordenadas'}:null})
  }
 }
 return results
}
async function main(){
 const w=read(dir+'pending.json'),batch=dir+'batches/'+w.run+'/'
 const previous=read(batch+'before.json'),now=read(root+'fila.json'),wiki=read(root+'referencia.json')
 const {evaluate}=require('./drive-jev.cjs')
 const rows=await review(w,previous.docs,now.docs,wiki.entities.filter(p=>!p.is_spoiler&&p.status==='published'&&!p.archived_at),evaluate)
 const old=fs.existsSync(root+'jev.json')?read(root+'jev.json'):{results:[]}
 const kept=old.results.filter(x=>now.docs[x.id]&&(!x.other||now.docs[x.other]))
 const fresh=rows.filter(x=>x.scores).map(x=>({id:x.sha,name:x.targets.join(', ')||now.docs[x.sha].name,quote:x.quote,...x.scores,spoiler:x.scores.private,alert:x.status==='Conflito',outside68:true,found:x.status==='Candidato ao próximo deploy',other:x.evidence[0]?.id,second:x.evidence[0]?.text,incremental:true}))
 const ids=new Set(w.changes.map(x=>x.sha))
 write(root+'jev.json',{...old,date:now.date,results:[...kept.filter(x=>!ids.has(x.id)||!x.incremental),...fresh],incremental:w.run})
 const md=['# Revisão incremental de Átrias','', 'Material privado, sujeito à conferência editorial. Nenhuma publicação automática.','']
 for(const r of rows)md.push('## '+clean(r.status)+' · '+clean(r.path),'',clean(r.quote||r.removed?.join(' ')||''),'',r.wiki||'',(r.targets||[]).join(', '),r.map?'Mapa · '+r.map.markers.join(', '):'',...(r.evidence||[]).map(x=>'- '+clean(x.name)+' · '+clean(x.text)),'')
 write(batch+'revisao.md',md.join('\n'))
 write(batch+'propostas.json',rows)
 console.log('Itens',rows.length,'candidatos',rows.filter(x=>x.status==='Candidato ao próximo deploy').length)
}
module.exports={review,delta,matches}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
