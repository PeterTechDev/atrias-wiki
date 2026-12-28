import assert from 'node:assert/strict'
import { codexFeedbackPrincipal, feedbackAccess, canReadFeedbackEvent, canReplyDirectly } from '../src/lib/feedbackAccess'

const report = { author: 'alice', dmOnly: false }
const restricted = { ...report, dmOnly: true }
const alice = { role: 'member', userId: 'alice', dm: false } as const
const admin = { role: 'admin', dm: false } as const
const codex = { role: 'codex', dm: false } as const

assert.equal(feedbackAccess({ role: 'visitor' }, { ...report, author: null }), 'none')
assert.equal(feedbackAccess(alice, report), 'owner')
assert.equal(feedbackAccess({ ...alice, userId: 'bob', dm: true }, report), 'none')
for (const actor of [alice, admin, codex]) {
  assert.equal(feedbackAccess(actor, restricted), 'none')
  assert.equal(feedbackAccess({ ...actor, dm: true }, restricted), actor === alice ? 'owner' : 'staff')
}
assert.equal(canReadFeedbackEvent(alice, report, { kind: 'note', visibleToAuthor: true }), false)
assert.equal(canReadFeedbackEvent(alice, report, { kind: 'status', visibleToAuthor: false }), false)
assert.equal(canReadFeedbackEvent(alice, report, { kind: 'reply', visibleToAuthor: true }), true)
assert.equal(canReplyDirectly(admin, report), true)
assert.equal(canReplyDirectly(admin, { ...report, author: null }), false)
assert.equal(canReplyDirectly(codex, report), false)
assert.equal(canReplyDirectly(admin, restricted), false)
assert.equal(feedbackAccess(codexFeedbackPrincipal('GET'), restricted), 'staff')
assert.equal(feedbackAccess(codexFeedbackPrincipal('PATCH'), restricted), 'none')
assert.equal(canReplyDirectly(codexFeedbackPrincipal('GET'), restricted), false)
