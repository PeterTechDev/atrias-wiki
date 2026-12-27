import assert from 'node:assert/strict'
import {controlBelowArt,fullArtwork,imageGrade,imageNote,rendition,checkNewArt} from '../src/lib/artwork'
import {getCharacterMedia,validateCharacterMedia} from '../src/lib/characterMedia'

const small={type:'image' as const,src:'/images/characters/solaria/abigail.png'}
const large={type:'image' as const,src:'/images/characters/idris-portrait.jpg'}
assert.equal(fullArtwork(small).src,'/images/characters/abigail.png')
assert.equal(fullArtwork(large),large)
for(const slug of ['abigail','bertrand','marcellus-stone','lysandra','gwendolyn-de-roccia','isadora','barao-aric-valtor','thorne-ravenwood']){
 const src=`/images/characters/solaria/${slug}.png`
 const item={...small,src,alt:slug}
 const art=fullArtwork(item)
 assert.deepEqual(art,{...item,src:`/images/characters/${slug}.png`})
 assert.equal(item.src,src)
 assert.ok(controlBelowArt(art.src))
 assert.equal(rendition(src,128),src)
 assert.equal(fullArtwork(art),art)
 const focused={...item,focus:{x:0,y:0,width:0.6,height:0.6,aspect:1}}
 assert.equal(fullArtwork(focused),focused)
}
const unknown={...small,src:'/images/characters/solaria/unknown.png'}
assert.equal(fullArtwork(unknown),unknown)
assert.equal(imageGrade(122,94),'icon')
assert.equal(imageGrade(319,900),'icon')
assert.equal(imageGrade(480,320),'standard')
assert.equal(imageGrade(1200,800),'large')
assert.throws(()=>imageGrade(0,1200))
assert.match(imageNote(122,94),/miniatura/)
assert.equal(rendition(small.src,640),small.src)
assert.match(rendition(large.src,640),/w=640/)
assert.equal(rendition('/world-map.jpg',128),'/world-map.jpg')
const host='https://test.neon.tech'
const art=host+'/wiki-media/abc/def.png'
assert.match(rendition(art,640,host),/^\/_next\/image/)
for(const url of ['https://other.invalid/a.png','/api/private','/images/places/../foo.png',art+'?signed=1','//example.org/foo.png']){
 assert.equal(rendition(url,128,host),url)
}
assert.throws(()=>validateCharacterMedia([{...large,src:rendition(large.src,256)}]))
const cropped={...large,focus:{x:0,y:0,width:0.6,height:0.6,aspect:1}}
assert.deepEqual(getCharacterMedia({media:[cropped]}),[cropped])
async function run(){
 await checkNewArt([],[])
 await checkNewArt([small],[small])
 await assert.rejects(checkNewArt([{...large,src:rendition(large.src,128)}],[]),/original/)
 console.log('Artwork checks passed')
}
run().catch(err=>{console.error(err);process.exitCode=1})