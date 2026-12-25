'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {useAuth} from '@/components/AuthProvider'
import {ThaveusArchive} from '@/components/ThaveusArchive'
import {supabase} from '@/lib/supabase'
import styles from './archive.module.css'

export default function Archive(){
  const {user,loading}=useAuth()
  const [access,setAccess]=useState<'checking'|'denied'|'allowed'|'offline'>('checking')
  useEffect(()=>{
    if(!user)return
    const controller=new AbortController()
    async function check(){
      const token=(await supabase.auth.getSession()).data.session?.access_token
      if(!token)throw Error()
      const res=await fetch('/api/wiki/thaveus/archive',{headers:{Authorization:'Bearer '+token},signal:controller.signal,cache:'no-store'})
      if(!controller.signal.aborted)setAccess(res.ok?'allowed':res.status===403?'denied':'offline')
    }
    check().catch(()=>{if(!controller.signal.aborted)setAccess('offline')})
    return ()=>controller.abort()
  },[user])
  return <main className={styles.desk}>
    <div className={styles.card}>
      <Link href="/">← Wiki de Átrias</Link>
      <header>Arquivo do mestre</header>
      <h1>Thaveus</h1>
      {loading||user&&access==='checking'?<p>Conferindo acesso…</p>:
        !user?<p><Link href="/login?next=/thaveus">Entre na Wiki</Link> para consultar o acervo do mestre.</p>:
        access==='allowed'?<ThaveusArchive expanded/>:
        <p>{access==='denied'?'Esta consulta está disponível apenas para mestres.':'Não foi possível conferir o acesso. Recarregue a página.'}</p>}
    </div>
  </main>
}
