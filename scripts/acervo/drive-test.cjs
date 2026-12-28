const assert=require('node:assert/strict')
const {review,delta}=require('./drive-review.cjs')
const same='No alto da serra havia uma antiga estrada.'
const quote='A ponte de Exemplo atravessa o grande canal perto do mercado.'
const pages=[{name:'Exemplo',slug:'exemplo',description:same,data:{mapMarker:'exemplo'}}]
const other={name:'Registro',text:'O mercado junto ao canal recebia vendedores durante a manhã.'}
const work={changes:[{sha:'current',old:'prev',path:'teste.txt'}]}
const previous={prev:{text:same}}
const docs={prev:other,current:{text:same},other}
const never=async()=>{throw Error('Jev acionado sem necessidade')}
async function main(){
 assert.deepEqual(delta(same,same),[])
 await review(work,previous,docs,pages,never)
 await review({changes:[]},previous,docs,pages,never)
 docs.current.text=same+'\n'+quote
 await review({changes:[{...work.changes[0],duplicate:true}]},previous,docs,pages,never)
 const scores={fact:1,fresh:1,conflict:0,support:1,private:0,map:1,newEntity:0}
 async function check(overrides,status){
  let calls=0
  const rows=await review(work,previous,docs,pages,async(state,questions)=>{
   calls++
   assert.equal(state.trecho,quote)
   assert.equal(state.verbetes[0].slug,'exemplo')
   assert.deepEqual(state.fontes.map(x=>x.nome),['Registro'])
   assert.deepEqual(Object.keys(questions).sort(),Object.keys(scores).sort())
   return {...scores,...overrides}
  })
  assert.equal(calls,1)
  assert.equal(rows[0].status,status)
  assert.deepEqual(rows[0].map.markers,['exemplo'])
 }
 await check({},'Candidato ao próximo deploy')
 await check({private:1,conflict:1},'Reservado')
 await check({conflict:1},'Conflito')
 await check({support:0},'Revisão manual')
 docs.current.state='OCR a conferir'
 await check({},'Revisão manual')
 delete docs.other
 const [row]=await review(work,previous,{...docs,current:{text:docs.current.text}},pages,async()=>scores)
 assert.equal(row.status,'Revisão manual')
 const reverse=await review(work,{prev:docs.current},{current:{text:same}},pages,never)
 assert.deepEqual(reverse[0].removed,[quote])
 console.log('OK · delta, duplicação, versão anterior, remoção, sigilo, conflito, OCR e mapa')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
