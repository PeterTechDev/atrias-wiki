const {execFileSync}=require('node:child_process')
const db=require('../local-db.cjs')('atrias_wiki')
for(const stage of ['index-knowledge','embed']){
 execFileSync(process.execPath,['--import','tsx','scripts/acervo/e5/'+stage+'.ts'],{
  stdio:'inherit',env:{...process.env,ATRIAS_INDEX_DATABASE_URL:db.href}
 })
}
