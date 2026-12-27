import assert from 'node:assert/strict'
import {general,placeStamp,residentStamp,singleReference} from '../src/lib/galleryStamp'
const village={slug:'pedraluna',name:'Pedraluna',kind:'Vila'}
const castle={slug:'abrigo-de-solaria',name:'Abrigo de Solária',kind:'Vila'}
assert.equal(placeStamp(village).motif,'village')
assert.equal(placeStamp({...village,kind:'Montanhas'}).motif,'mountain')
assert.equal(placeStamp({...village,kind:'Floresta'}).motif,'forest')
assert.equal(placeStamp({...village,kind:'Baía'}).motif,'water')
assert.equal(placeStamp({...village,kind:'Não definido'}),general)
assert.equal(placeStamp({...village,kind:undefined}),general)
assert.equal(residentStamp('outro',[]),general)
assert.equal(residentStamp('outro',[village,castle]),general)
assert.deepEqual(residentStamp('outro',[village]),placeStamp(village))
assert.equal(residentStamp('idris-rucandel',[village]),general)
assert.equal(residentStamp('idris-rucandel',[]),general)
assert.equal(residentStamp('idris-rucandel',[castle,village]).artwork,'/solaria-carimbo.svg')
assert.deepEqual(residentStamp('outro',[castle]),placeStamp(castle))
assert.equal(singleReference({mapReferences:['a','b']}),undefined)
assert.equal(singleReference({mapReferences:['a','a']}),'a')
assert.equal(singleReference({description:'Solária'}),undefined)
console.log('16 stamp assertions passed')

import {canShareCharacter,portraitSource,characterUrl} from '../src/lib/shareCharacter'
import {characterPdf} from '../src/pdf/character'
import {writeFile} from 'node:fs/promises'
const visible={type:'character',status:'published',isSpoiler:false,archivedAt:null}
assert.ok(canShareCharacter(visible))
for(const change of [{type:'place'},{status:'draft'},{status:'review'},{isSpoiler:true},{archivedAt:new Date()},{status:null}]){
  assert.equal(canShareCharacter({...visible,...change}),false)
}
const host='https://example.neon.tech'
for(const bad of ['//others.invalid/test','/images/characters/../test.png','https://other.invalid/wiki-media/aa/bb.jpg',host+'/wiki-media/aa/bb.jpg?x=1','file:///private']){
  assert.equal(portraitSource(bad,host),undefined)
}
assert.equal(portraitSource(host+'/wiki-media/aa/bb.jpg',host)?.url,host+'/wiki-media/aa/bb.jpg')
async function run(){
  for(const long of [true,false]){
    const bytes=await characterPdf({name:'Avaliação de Átrias',subtitle:'Teste de paginação',facts:[['Raça','Humano']],
      portrait:long?undefined:'/images/characters/idris-portrait.jpg',url:characterUrl('exemplo'),
      sections:[{title:'História',content:'À margem da vila, a memória de Solária. '.repeat(long?650:3)+'Última frase.'}]})
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
    assert.equal(bytes.includes(Buffer.from('/Subtype /Image')),!long)
    if(process.env.PDF_TEST_DIR)await writeFile(process.env.PDF_TEST_DIR+'/'+(long?'long':'short')+'.pdf',bytes)
  }
  console.log('PDF, portrait policy and public visibility passed')
}
run().catch(err=>{console.error(err);process.exitCode=1})
