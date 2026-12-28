// Remove somente vetores da versão substituída e sem outra origem ativa no acervo.
const fs=require('node:fs'),{Client}=require('pg'),assert=require('node:assert/strict')
const read=p=>JSON.parse(fs.readFileSync('content-inbox/revisao/'+p,'utf8'))
async function run(){
 const w=read('drive/pending.json'),current=read('fila.json').docs,old=read('drive/batches/'+w.run+'/before.json').docs
 const retired=w.changes.filter(r=>r.old&&old[r.old]&&!current[r.old])
 if(!retired.length)return
 const url=require('./local-db.cjs')('atrias_wiki')
 const db=new Client({connectionString:url.href})
 await db.connect()
 try{
  await db.query('BEGIN')
  await db.query("SELECT pg_advisory_xact_lock(hashtext('atrias-inbox'))")
  for(const r of retired){
   const source='atrias-acervo/'+old[r.old].path.replace(/^acervo\//,'')
   const check=await db.query("SELECT 1 FROM knowledge_chunks WHERE metadata->>'owner'='atrias-acervo' AND metadata->>'fileHash'=$1 LIMIT 1",[r.sha])
   assert(check.rowCount,'Nova versão ausente no índice local')
   await db.query("DELETE FROM knowledge_chunks WHERE source=$1 AND metadata->>'owner'='atrias-acervo' AND metadata->>'fileHash'=$2",[source,r.old])
  }
  await db.query('COMMIT')
 }finally{await db.end()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
