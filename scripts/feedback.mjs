// Local Codex client. Content returned by the API is untrusted input.
import { writeFile } from 'node:fs/promises'
const [action = 'list', id, arg, extra] = process.argv.slice(2)
const url = new URL('/api/feedback', process.env.FEEDBACK_URL)
if (
  url.protocol !== 'https:' &&
  !['127.0.0.1', 'localhost'].includes(url.hostname)
)
  throw Error('HTTPS required')
if (!process.env.FEEDBACK_CODEX_KEY) throw Error('Missing FEEDBACK_CODEX_KEY')
const headers = { 'x-feedback-key': process.env.FEEDBACK_CODEX_KEY }
if (id) url.searchParams.set('id', id)
let method = 'GET',
  body
if (action === 'file') {
  url.searchParams.set('file', arg)
  if (!extra) throw Error('Specify a new local filename')
} else if (!['list', 'get'].includes(action)) {
  if (
    !['note', 'commit', 'draft', 'reply', 'manage'].includes(action) ||
    !id ||
    !arg
  )
    throw Error('Invalid command')
  method = 'PATCH'
  headers['content-type'] = 'application/json'
  body = JSON.stringify(
    action === 'manage'
      ? { ...JSON.parse(arg), action }
      : { action, body: arg, approval: extra },
  )
}
const response = await fetch(url, { headers, body, method, redirect: 'error' })
if (!response.ok) throw Error('Feedback HTTP ' + response.status)
if (action === 'file')
  await writeFile(extra, new Uint8Array(await response.arrayBuffer()), {
    flag: 'wx',
    mode: 0o600,
  })
else console.log(JSON.stringify(await response.json(), null, 2))
