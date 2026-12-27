import PDFDocument from 'pdfkit'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import sharp from 'sharp'
import {isImageFocus,type ImageFocus} from '../lib/characterMedia'
import {portraitSource} from '../lib/shareCharacter'

export type Sheet={
  name:string;url:string;subtitle:string;portrait?:string
  heading?:string;focus?:ImageFocus;crop?:{x:number;y:number;w:number;h:number}
  facts:(string|null|undefined)[][]
  sections:{title:string;content:string}[]
}

async function loadPortrait(source?:string,focus?:ImageFocus) {
  if(!source)return
  const target=portraitSource(source,process.env.NEXT_PUBLIC_WIKI_MEDIA_URL)
  if(!target)return
  let bytes:Buffer
  const limit=5*1024*1024
  if(target.file) {
    bytes=await readFile(join(process.cwd(),'public',target.file))
  } else if(target.url) {
    const response=await fetch(target.url,{redirect:'error',signal:AbortSignal.timeout(4500),cache:'no-store'})
    if(!response.ok||!response.body||!/^image\/(jpeg|webp|png)\b/.test(response.headers.get('content-type')||''))return
    const reader=response.body.getReader()
    const parts:Uint8Array[]=[]
    let size=0
    for(;;) {
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      if(size>limit){await reader.cancel();return}
      parts.push(value)
    }
    bytes=Buffer.concat(parts)
  } else return
  const photo=sharp(bytes,{limitInputPixels:target.file?32000000:25000000})
  const metadata=await photo.metadata()
  if(!['jpeg','png','webp'].includes(metadata.format??''))return
  if(isImageFocus(focus) && metadata.width && metadata.height && (!metadata.orientation || metadata.orientation===1)){
    const left=Math.round(focus.x*metadata.width), top=Math.round(focus.y*metadata.height)
    const width=Math.min(metadata.width-left,Math.round(focus.width*metadata.width))
    const height=Math.min(metadata.height-top,Math.round(focus.height*metadata.height))
    if(width && height)photo.extract({left,top,width,height})
  }
  return photo.rotate().resize(520,720,{fit:'inside',withoutEnlargement:true}).flatten({background:'#faf5e9'}).jpeg({quality:90}).toBuffer()
}

export async function characterPdf(data:Sheet) {
  const portrait=await loadPortrait(data.portrait,data.focus).catch(()=>undefined)
  const crop=data.crop
  const map=crop?await sharp(join(process.cwd(),'public/world-map.jpg'),{limitInputPixels:70000000})
    .extract({left:Math.round(crop.x),top:Math.round(crop.y),width:crop.w,height:crop.h})
    .resize(1100,800,{fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer():undefined
  const regular=join(process.cwd(),'src/pdf/400.ttf')
  const bold=join(process.cwd(),'src/pdf/700.ttf')
  const doc=new PDFDocument({size:'A4',font:regular,autoFirstPage:false,
    margins:{left:46,right:46,top:62,bottom:78},
    info:{Title:data.name+' · Wiki Átrias',Author:'Wiki Átrias'}})
  const parts:Buffer[]=[]
  const result=new Promise<Buffer>((resolve,reject)=>{
    doc.on('data',part=>parts.push(part))
    doc.once('end',()=>resolve(Buffer.concat(parts)))
    doc.once('error',reject)
  })
  const navy='#12263e', gold='#98743b',brown='#70471d'
  let page=0
  doc.on('pageAdded',()=>{
    const {width:w,height:h}=doc.page

    doc.save().rect(0,0,w,h).fill('#faf5e9')
    doc.font(bold).fontSize(14).fillColor(navy).text('WIKI ÁTRIAS',46,25,{lineBreak:false})
    const heading=data.heading||'Personagens'
    doc.font(regular).fontSize(11).text(heading,w-46-doc.widthOfString(heading),27,{lineBreak:false})
    for(const y of [46,h-63]){
      doc.moveTo(46,y).lineTo(w-46,y).lineWidth(.7).stroke(gold)
      doc.save().rotate(45,{origin:[w/2,y]}).rect(w/2-2,y-2,4,4).fill(gold).restore()
    }
    doc.fillColor(navy).fontSize(10).text('© 2026 Wiki Átrias. Átrias, cenário de campanha de D&D por Rafael Marchiori.',46,h-52,{lineBreak:false})
    doc.fontSize(Math.min(10,4600/doc.widthOfString(data.url))).text(data.url,46,h-36,{lineBreak:false,link:data.url})
    doc.font(bold).fontSize(12).text(String(++page),w-60,h-45,{lineBreak:false})
    doc.restore().font(regular).fillColor(navy).fontSize(13)
    doc.x=46;doc.y=62
  })
  doc.addPage()
  const dimensions=portrait && data.heading?await sharp(portrait).metadata():undefined
  const imageHeight=dimensions?Math.min(185,134*dimensions.height/dimensions.width):185
  const x=portrait?200:46
  const span=doc.page.width-46-x
  if(portrait)doc.image(portrait,46,65,{fit:[134,imageHeight],align:'center',valign:'center'})
  doc.font(bold).fontSize(30).fillColor(navy).text(data.name,x,64,{width:span})
  if(data.subtitle)doc.font(regular).fontSize(15).fillColor(brown).text(data.subtitle,x,doc.y+3,{width:span})
  doc.y+=10
  for(const [label,value] of data.facts) {
    if(value)doc.font(regular).fontSize(13).fillColor(navy).text(label+'   ·   '+value,x,doc.y,{width:span,lineGap:3})
  }
  doc.x=46
  doc.y=Math.max(doc.y+14,portrait&&page===1?75+imageHeight:0)
  for(const section of data.sections){
    doc.font(bold).fontSize(20)
    if(doc.y+doc.heightOfString(section.title)+45>doc.page.height-78)doc.addPage()
    doc.font(bold).fontSize(20).fillColor(brown).text(section.title,46,doc.y)
    doc.y+=5
    doc.font(regular).fontSize(13).fillColor(navy)
    for(const paragraph of section.content.split(/\r?\n/)){
      if(!paragraph.trim())continue
      doc.text(paragraph.trim(),46,doc.y,{lineGap:1,paragraphGap:6})
    }
    doc.y+=6
  }
  if(map){
    if(doc.y+335>doc.page.height-78)doc.addPage()
    doc.font(bold).fontSize(20).fillColor(brown).text('Localização em Átrias',46,doc.y)
    doc.image(map,46,doc.y+7,{fit:[doc.page.width-92,300],align:'center'})
  }
  doc.end()
  return result
}