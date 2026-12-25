import { execFileSync } from 'node:child_process'

// Vercel skips on zero. Build by default, including on first deploys and retries.
process.exitCode = 1
const previous = process.env.VERCEL_GIT_PREVIOUS_SHA
// TypeScript checks include tests. Keep those and all build scripts in CI.
const tooling = new Set([
  'README.md', 'AGENTS.md', 'CLAUDE.md', 'DESIGN.md', 'PLANNING.md',
  'PRODUCT.md', 'PROJECT-STATE.md', 'VISION.md', 'CONTENT_INVENTORY.md',
  'opencode.json', 'tests/smoke.mjs', 'scripts/wait-for-vercel.mjs',
])

if (/^[a-f0-9]{40}$/.test(previous)) {
  try {
    // Compare the entire push against the last successful build. A rename
    // must include both paths so moving app code into the list cannot skip CI.
    const paths = execFileSync('git', [
      'diff', '--no-renames', '--name-only', '-z', previous, 'HEAD', '--',
    ], { encoding: 'utf8' }).split('\0').filter(Boolean)
    if (paths.length && paths.every(path => tooling.has(path) || /^docs\/.+\.md$/.test(path))) {
      console.log('Skipping deployment for documentation or local tooling only', paths)
      process.exitCode = 0
    }
  } catch {
    console.log('Previous deployment unavailable. Running the full build.')
  }
}
