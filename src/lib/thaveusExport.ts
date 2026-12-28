import type { Hour } from './thaveusBilling'

export function billingQuery(project: string, table: string) {
  if (!/^[a-z][a-z0-9-]+$/.test(project) || !/^gcp_billing_export_v1_[a-zA-Z0-9_]+$/.test(table))
    throw Error('source')
  return `WITH items AS (
 SELECT usage_start_time AS started,usage_end_time AS ended,cost,currency,currency_conversion_rate AS fx,
   (SELECT IFNULL(SUM(c.amount),0) FROM UNNEST(credits) c) AS discounts,
   ARRAY(SELECT AS STRUCT c.id,c.amount FROM UNNEST(credits) c
     WHERE REGEXP_CONTAINS(LOWER(CONCAT(IFNULL(c.full_name,''),' ',IFNULL(c.name,''),' ',IFNULL(c.id,''))),r'credit_type_monthly|google developer program.*monthly')) AS benefits
 FROM \`${project}.thaveus_billing.${table}\`
 WHERE usage_start_time >= TIMESTAMP('2026-11-01')
 AND usage_end_time <= CURRENT_TIMESTAMP()
 )
 SELECT UNIX_SECONDS(started),UNIX_SECONDS(MAX(ended)),SUM(cost),-SUM(discounts),
 -SUM((SELECT IFNULL(SUM(c.amount),0) FROM UNNEST(benefits) c)),
 TO_JSON_STRING(ARRAY_CONCAT_AGG(ARRAY(SELECT DISTINCT c.id FROM UNNEST(benefits) c WHERE c.id IS NOT NULL AND c.amount<0))),
 MAX(fx),MIN(currency),MAX(currency)
 FROM items GROUP BY started ORDER BY started`
}

export function parseHour(values: string[]): Hour {
  const [start, end, cost, credits, promo, ids, rate, min, max] = values
  const numbers = [start, end, cost, credits, promo, rate].map(Number)
  if (min !== 'BRL' || max !== 'BRL' || !numbers.every(Number.isFinite) || Number(end) <= Number(start))
    throw Error('invalid billing row')
  const list = JSON.parse(ids || '[]') ?? []
  if (!Array.isArray(list) || !list.every((id) => typeof id === 'string')) throw Error('invalid credit')
  return {
    start: +start * 1000,
    end: +end * 1000,
    cost: +cost,
    credits: +credits,
    promo: +promo,
    ids: [...new Set<string>(list)],
    rate: +rate,
  }
}
