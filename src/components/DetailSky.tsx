import styles from './DetailSky.module.css'
import WikiImage from './WikiImage'

export default function DetailSky({ image, coords, initial }: { initial?: string; image?: string; coords?: number[] }) {
  const map = !image && coords
  return <>
    <div className={styles.progress} aria-hidden="true" />
    <div className={styles.sky} aria-hidden="true">
      {image && <WikiImage className={styles.art} src={image} alt="" />}
      {map && <div className={styles.map}>
        <WikiImage src="/images/maps/home-atlas.webp" alt="" style={{ transform: `translate(-${100 * map[0] / 8192}%, -${100 * map[1] / 7842}%)` }} />
      </div>}
      <svg className={styles.dial} viewBox="0 0 400 400" stroke="currentColor" fill="none">
        <circle cx="200" cy="200" r="186"/>
        <circle cx="200" cy="200" r="176" strokeDasharray="1 8.215" strokeWidth="8"/>
        <circle cx="200" cy="200" r="166"/>
        {Array.from({length:12}, (_,i) => <path key={i} transform={`rotate(${i*30} 200 200)`} d="M200 2l4 12-4 12-4-12z" fill="currentColor"/>)}
        {initial && <text x="200" y="216" textAnchor="middle" fill="currentColor" stroke="none" fontSize="88" fontFamily="var(--font-cinzel)">{initial}</text>}
      </svg>
    </div>
  </>
}
