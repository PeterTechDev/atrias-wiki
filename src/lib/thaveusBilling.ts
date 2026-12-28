export type Hour = {
  start: number
  end: number
  cost: number
  credits: number
  promo: number
  ids: string[]
  rate: number
}

export type Anchor = {
  at: number
  balance: number
  allowance: number
  rate: number
}

export function summarize(
  hours: Hour[],
  anchor: Anchor,
  initial: string | null,
  start: number,
  end: number,
) {
  const seen = new Set<string>()
  if (initial) seen.add(initial)
  let cost = 0,
    credits = 0,
    applied = 0,
    spent = 0,
    through = anchor.at,
    grants = 0,
    added = 0,
    lastRate = anchor.rate
  let latest = 0
  const months = new Set<string>()
  for (const h of hours) {
    if (h.start >= end) break
    if (h.start >= start) {
      cost += h.cost
      credits += h.credits
      applied += h.promo
    }
    if (h.start >= start) latest = Math.max(latest, h.end)
    for (const id of h.ids) {
      if (!id || seen.has(id)) continue
      seen.add(id)
      // IDs are observed on first use, not necessarily on issue. Never mint a grant on calendar rollover.
      const key = new Date(h.start).toISOString().slice(0, 7)
      if (!initial || h.start < anchor.at || months.has(key) || h.promo <= 0) continue
      months.add(key)
      lastRate = h.rate > 0 ? h.rate : anchor.rate
      const grant = Math.round((anchor.allowance / anchor.rate) * lastRate * 100) / 100
      added += grant
      if (h.start >= start) grants += grant
    }
    if (h.start >= anchor.at) {
      spent += h.promo
      through = Math.max(through, h.end)
    }
  }
  return {
    cost,
    credits,
    applied,
    through,
    latest,
    grants,
    added,
    lastRate,
    balance: Math.max(0, anchor.balance + added - spent),
  }
}

export function pendingCost(
  hours: Hour[],
  pending: { ms: unknown; usd: unknown }[],
  at: number,
  end: number,
  rate: number,
) {
  const covered = new Set(
    hours.filter((h) => h.start >= at && h.end <= end && h.promo > 0).map((h) => h.start),
  )
  return pending.reduce(
    (sum, row) =>
      covered.has(Math.floor(Number(row.ms) / 3600000) * 3600000) ? sum : sum + Number(row.usd) * rate,
    0,
  )
}
