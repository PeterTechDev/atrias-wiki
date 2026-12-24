import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

// Pin the revision once, even if a new commit lands while we wait.
const sha = execFileSync('git', [
  'rev-parse', '--verify', '--end-of-options', (process.argv[2] ?? 'HEAD') + '^{commit}',
], { encoding: 'utf8' }).trim()

const deadline = performance.now() + 120_000
while (true) {
  const remaining = Math.floor(deadline - performance.now())
  if (remaining <= 0) {
    console.error(`Timed out waiting for Vercel on ${sha}`)
    process.exitCode = 1
    break
  }

  const response = execFileSync('gh', [
    'api', `repos/{owner}/{repo}/commits/${sha}/status?per_page=100`,
  ], { encoding: 'utf8', timeout: Math.min(remaining, 15_000) })
  const status = JSON.parse(response).statuses.find(s => s.context === 'Vercel')
  if (status && status.state !== 'pending') {
    console.log(`${sha} Vercel: ${status.state} ${status.target_url ?? ''}`)
    if (status.state !== 'success') process.exitCode = 1
    break
  }
  await sleep(Math.min(5000, Math.max(0, deadline - performance.now())))
}
