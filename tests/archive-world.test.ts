import assert from 'node:assert/strict'
import {consult} from '../src/lib/knowledgeSearch'
import type { Database } from '../src/lib/knowledgeJev'

async function verify(){
  delete process.env.TYPESAFE_API_KEY
  const requested:string[]=[]
  const db={query:async(sql:string,values:string[])=>{
    if(!sql.includes('knowledge_chunks'))return {rows:[]}
    const campaign=values[0]
    requested.push(campaign)
    return {rows:[{id:campaign,content:'A Torre Azul fica no vale.',title:'Torre Azul',
      metadata:{campaign,path:campaign+'/torre',index:0,kind:'text',chunkHash:campaign}}]}
  }} as unknown as Database
  const ask=(campaign:string,dm:boolean,includeWorld=false)=>consult(db,{campaign,dm,includeWorld},'Torre Azul')
  assert.equal((await ask('guilda',false,true)).sources.length,0)
  assert.equal((await ask('invalida',true,true)).sources.length,0)
  assert.equal(requested.length,0)
  assert.deepEqual((await ask('guilda',true)).sources.map(r=>r.campaign),['guilda'])
  assert.deepEqual((await ask('guilda',true,true)).sources.map(r=>r.campaign),['guilda','mundo'])
  assert.deepEqual((await ask('mundo',true,true)).sources.map(r=>r.campaign),['mundo'])
  console.log('Coleções privadas e inclusão opcional de Mundo verificadas')
}
verify().catch(e=>{console.error(e);process.exitCode=1})
