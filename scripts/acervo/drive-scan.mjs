const fs=await import('node:fs/promises')
const {fileURLToPath}=await import('node:url')
const base=fileURLToPath(new URL('../../content-inbox/revisao/drive/',import.meta.url))
const {root,largeVideo,largeVideoName,requiredFolders}=JSON.parse(await fs.readFile(base+'config.local.json','utf8'))
if(!largeVideoName||typeof largeVideoName!=='string'||!Array.isArray(requiredFolders)||requiredFolders.length<2||
 ![root,largeVideo,...requiredFolders].every(id=>typeof id==='string'&&/^[\w-]{8,}$/.test(id)))
 throw Error('Configuração local do Drive incompleta')
await fs.mkdir(base+'incoming',{recursive:true})
const profile=(await profiles()).find(p=>p.name==='Peter – Personal')
if(!profile)throw Error('Perfil Peter – Personal indisponível')
const name='Atrias Drive incremental'
const current=(await listTaskSpaces()).find(t=>t.name===name)
if(current&&current.profileName!==profile.name)throw Error('Perfil incorreto')
const t=current?await useTaskSpace(name):await createTaskSpace(name,{profileId:profile.id})
const p=t.page('p1')
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const read=async(f,init)=>{try{return JSON.parse(await fs.readFile(base+f,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;return init}}
const save=async(f,v)=>{await fs.writeFile(base+f+'.tmp',JSON.stringify(v));await fs.rename(base+f+'.tmp',base+f)}
const checkpoint=await read('partial.json',null)
const avulsos=await read('avulsos.json',[])
const assets=await read('assets.json',{todo:[],seen:[],files:{}})
const state=checkpoint&&Date.now()-checkpoint.at<3600000?checkpoint:{at:Date.now(),todo:[[root,''],['@idris','Idris/']],seen:[],files:{},errors:[]}
const plan=await read('plan.json',null)
const knownChildren=new Map()
for(const x of Object.values((await read('scan.json',{files:{}})).files)){
 const parts=x.path.split('/')
 for(let i=0;i<parts.length;i++){
  const key=parts.slice(0,i).join('/')+(i?'/':'')
  if(!knownChildren.has(key))knownChildren.set(key,new Set())
  knownChildren.get(key).add(parts[i])
 }
}
async function folder(id){
 await p.goto(id==='@idris'?'https://drive.google.com/drive/u/1/search?q=title:Idris':'https://drive.google.com/drive/u/1/folders/'+id,{waitUntil:'domcontentloaded',timeout:40000})
 await p.waitForSelector('css=main, [role=main]',{timeout:15000})
 for(let i=0;i<30;i++){
  const s=await p.evaluate(()=>[!!document.querySelector('[role=row][data-id]'),!!document.querySelector('[role=gridcell][data-id]'),document.body.innerText.match(/Drop files here|empty folder|This folder is empty/i)?.[0]])
  if(s[0])break
  if(s[1])await p.click('css=button[aria-label=List]')
  if(s[2])return []
  await pause(400)
 }
 await p.waitForSelector('css=[role=row][data-id]',{timeout:5000})
 const folderPath=assets.todo.find(x=>x[0]===id)?.[1]??state.todo.find(x=>x[0]===id)?.[1]
 const prior=knownChildren.get(folderPath)?.size||0
 const all=new Map();let stable=0
 for(let i=0;i<150;i++){
  const rows=await p.evaluate(()=>Array.from(document.querySelectorAll('[role=row][data-id]')).map(e=>{
   const a=[...e.querySelectorAll('[title],[data-tooltip]')].map(x=>x.title||x.getAttribute('data-tooltip'))
   const n=e.querySelector('[data-tooltip]')?.textContent?.trim()||e.innerText.split('\n')[0]
   const size=a.find(x=>/^Size:/.test(x))||''
   const date=a.find(x=>/^(?:[A-Z][a-z]{2} \d{1,2}(?:, 20\d\d)?|\d+:\d+ (AM|PM)|Yesterday|Today)$/i.test(x)&&!x.startsWith(n))||''
   return {id:e.dataset.id,name:n,folder:/\bfolder$/i.test(a[0]||''),date,size,kind:a[0]?.slice(n.length).trim()||''}
  }))
  if(!rows.length)throw Error('Lista ausente')
  const before=all.size
  for(const r of rows){if(!/^[A-Za-z0-9_-]{8,}$/.test(r.id))throw Error('ID inválido');if(!r.name)throw Error('Nome ausente na lista');all.set(r.id,r)}
  if(before===all.size){const short=all.size<prior
   if(++stable>=(short?18:all.size>=48?(all.size%50===0?12:6):2)){
    if(short)console.log('Conferir redução de itens',id,prior,all.size)
    return [...all.values()]
   }}else stable=0
  await p.evaluate(()=>Array.from(document.querySelectorAll('[role=row][data-id]')).at(-1).scrollIntoView({block:'center'}))
  await pause(850)
 }
 throw Error('Paginação incompleta')
}
async function download(r){
 const sel='css=[role=row][data-id="'+r.id+'"]'
 await p.hover(sel)
 if(!await p.evaluate(id=>document.querySelector('[role=row][data-id="'+id+'"]')?.dataset.id===id,r.id))throw Error('Seleção mudou')
 const signum=r.id===largeVideo&&r.name===largeVideoName
 const waiter=p.waitForEvent('download',{timeout:signum?240000:90000})
 waiter.catch(()=>{})
 await p.click(sel+' button[aria-label=Download]')
 if(signum){
  const dialog='css=[role=alertdialog] button[name=ok]'
  await Promise.race([waiter,p.waitForSelector(dialog,{timeout:12000}).catch(()=>null)])
  const warning=await p.evaluate(()=>document.querySelector('[role=alertdialog]')?.innerText||'')
  if(warning.includes(r.name)&&warning.includes('Download anyway')&&warning.includes('exceeds the maximum file size'))await p.click(dialog)
 }
 const dl=await waiter
 if(signum&&dl.suggestedFilename()!==r.name)throw Error('Download inesperado')
 if(await dl.failure())throw Error('Falha de download')
 const tmp=base+'incoming/'+r.id+'.part'
 await dl.saveAs(tmp)
 if(!(await fs.stat(tmp)).size)throw Error('Arquivo vazio')
 await fs.rename(tmp,base+'incoming/'+r.id)
 return dl.suggestedFilename()
}
if(globalThis.atrFetch){
 if(!plan)throw Error('Sem plano')
 for(const parent of new Set(plan.fetch.map(r=>r.parent))){
  const list=await folder(parent)
  for(const r of plan.fetch.filter(x=>x.parent===parent)){
   const current=list.find(x=>x.id===r.id)
   if(parent==='@idris'&&!avulsos.includes(r.id))throw Error('Avulso desconhecido')
   if(!current||current.folder||current.size!==r.size||current.name!==r.name)throw Error('Drive mudou durante o download')
   try{
    const file=await download(r)
    await save('incoming/'+r.id+'.json',{file,run:plan.run})
   }catch(e){
    if(!String(e).includes('waitForEvent("download") timed out'))throw e
    console.log('DOWNLOAD_PENDENTE',r.id)
   }
  }
 }
 console.log('Downloads',plan.fetch.length)
}else{
let extras=0
while(state.todo.length||assets.todo.length&&extras<12){
 if(!state.todo.length){
  const item=assets.todo.shift()
  if(assets.seen.includes(item[0]))continue
  state.todo.push(item);extras++
 }

 const [id,path]=state.todo[0]
 if(!state.seen.includes(id)){
 const rows=await folder(id)
 const pack=path.includes('/Novos Assets/')
 if(id===root&&!requiredFolders.every(expected=>rows.some(x=>x.id===expected)))throw Error('Raiz inesperada')
 for(const r of rows){
 if(id==='@idris'&&!avulsos.includes(r.id))continue
 if(r.folder){
  const queue=pack||r.name==='Novos Assets'?assets:state
  if(!queue.seen.includes(r.id)&&!queue.todo.some(x=>x[0]===r.id))queue.todo.push([r.id,path+r.name+'/'])
  continue
 }
 r.path=path+r.name;r.parent=id
 state.files[r.id]=r;if(pack)assets.files[r.id]=r
 }
 state.seen.push(id);if(pack)assets.seen.push(id)
 }
 state.todo.shift()
 await save('assets.json',assets);await save('partial.json',state)
}
if(!assets.todo.length)assets.seen=[]
await save('assets.json',assets)
state.files={...assets.files,...state.files}
await save('scan.json',state)
console.log('Pastas',state.seen.length,'arquivos',Object.keys(state.files).length)
await fs.unlink(base+'partial.json')
}

console.log('DRIVE_OK')
await t.finish({keep:[]})
