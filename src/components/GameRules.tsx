import { ruleRows, rulesHeading } from '@/lib/gameRules'
import { WikiText } from './WikiText'
import styles from './GameRules.module.css'

export function GameRules({
  text,
  title = rulesHeading,
  preview = false,
}: {
  text?: string
  title?: string
  preview?: boolean
}) {
  if (!text?.trim()) return null
  const rows = ruleRows(text)
  return (
    <details className={styles.rules} open={preview}>
      <summary>{title}</summary>
      <dl>
        {rows.map(({ label, value }, i) => (
          <div key={i}>
            <dt className={!label ? styles.blank : undefined}>{label || 'Detalhe'}</dt>
            <dd>
              <WikiText text={value} />
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
