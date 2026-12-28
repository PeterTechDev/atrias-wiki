const fs=require('node:fs')
module.exports=function localDatabase(name){
 const url=new URL(require('dotenv').parse(fs.readFileSync('.env.audit.local')).DATABASE_URL)
 if(!['postgres:','postgresql:'].includes(url.protocol)||url.host!=='127.0.0.1:55432'||url.search||url.hash)
  throw Error('Banco local inesperado')
 url.pathname='/'+name
 return url
}
