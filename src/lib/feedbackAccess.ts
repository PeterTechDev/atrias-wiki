// Construct only from verified server identities. A protocol number is never a credential.
export type FeedbackPrincipal =
  | { role: 'visitor' }
  | { role: 'member'; userId: string; dm: boolean }
  | { role: 'admin' | 'codex'; dm: boolean }

type ReportAccess = { author: string | null; dmOnly: boolean }

export function feedbackAccess(actor: FeedbackPrincipal, report: ReportAccess) {
  if (actor.role === 'visitor' || (report.dmOnly && !actor.dm)) return 'none'
  if (actor.role === 'member') return actor.userId === report.author ? 'owner' : 'none'
  return 'staff'
}

// Owner queries must also project only public fields, excluding actor and internal metadata.
export function canReadFeedbackEvent(
  actor: FeedbackPrincipal,
  report: ReportAccess,
  event: { kind: string; visibleToAuthor: boolean },
) {
  const access = feedbackAccess(actor, report)
  return access === 'staff' || (access === 'owner' && event.visibleToAuthor &&
    (event.kind === 'status' || event.kind === 'reply'))
}

// Codex publication will require a separate one-use approval transaction.
export function canReplyDirectly(actor: FeedbackPrincipal, report: ReportAccess) {
  return actor.role === 'admin' && report.author !== null && feedbackAccess(actor, report) === 'staff'
}

// A verified integration key grants access to restricted feedback only on reads.
export function codexFeedbackPrincipal(method: string): FeedbackPrincipal {
  return { role: 'codex', dm: method === 'GET' }
}
