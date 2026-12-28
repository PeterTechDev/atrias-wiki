const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path')
const assert=require('node:assert/strict')
const dir='content-inbox/revisao/atlas/'
fs.mkdirSync(dir,{recursive:true})
const cfg=require('dotenv').parse(fs.readFileSync(path.join(process.env.LOCALAPPDATA,'Atrias','thaveus.env')))
const ledger=dir+'scores.jsonl'
const hash=t=>crypto.createHash('sha256').update(t).digest('hex')
const history=new Map((fs.existsSync(ledger)?fs.readFileSync(ledger,'utf8'):'').split('\n').filter(Boolean).map(l=>{const r=JSON.parse(l);return [r.key,r]}))

async function evaluate(state,prompts){
 const body=JSON.stringify({model:'jev-1.16.0',state,questions:Object.fromEntries(Object.entries(prompts).map(([k,instructions])=>[k,{type:'noul',instructions}]))})
 const key=hash(body)
 const requestDir=dir+'requests/'
 fs.mkdirSync(requestDir,{recursive:true})
 if(!fs.existsSync(requestDir+key+'.json'))fs.writeFileSync(requestDir+key+'.json',body)
 if(history.has(key))return history.get(key).scores
 assert(cfg.ATRIAS_JEV_ENABLED==='1'&&cfg.TYPESAFE_API_KEY&&[...history.values()].reduce((sum,x)=>sum+x.tokens,0)<2450000)
 const r=await fetch('https://api.typesafe.ai/v1/systemone',{method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{Authorization:'Bearer '+cfg.TYPESAFE_API_KEY,'Content-Type':'application/json'},body})
 if(!r.ok)throw Error('Jev HTTP '+r.status)
 const v=await r.json(),scores={},tokens=v.usage.input_tokens
 assert(Number.isInteger(tokens)&&tokens>0)
 for(const k in prompts){const n=v.answers[k].noul;assert(Number.isFinite(n)&&n>=0&&n<=1);scores[k]=n}

 const entry={key,scores,tokens}
 history.set(key,entry)
 fs.appendFileSync(ledger,JSON.stringify(entry)+'\n')
 return scores
}

module.exports={evaluate}
