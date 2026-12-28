import styles from './loading.module.css'

export default function Loading() {
  return <main className={styles.waiting}>
    <span role="status">Carregando página…</span>
  </main>
}
