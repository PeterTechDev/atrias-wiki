import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const next = require.resolve('next/dist/bin/next')
const tsc = require.resolve('typescript/bin/tsc')

async function run(label, args, env = process.env) {
  console.time(label)
  const child = spawn(process.execPath, args, { stdio: 'inherit', env })
  const [code, signal] = await once(child, 'exit')
  console.timeEnd(label)
  if (code !== 0) throw new Error(`${label} failed (${signal ?? code})`)
}

await run('Route types', [next, 'typegen'])
// next build clears .next/types. Keep relative route imports at the same depth.
rmSync('.typecheck', { recursive: true, force: true })
mkdirSync('.typecheck')
renameSync('.next/types', '.typecheck/types')
const declarations = readFileSync('next-env.d.ts', 'utf8')
if (!declarations.includes('./.next/types/')) {
  throw new Error('Unexpected Next.js route declarations. Check the typegen output.')
}
writeFileSync('.typecheck/next-env.d.ts', declarations.replace('./.next/types/', './types/'))
writeFileSync('.typecheck/tsconfig.json', JSON.stringify({
  extends: '../tsconfig.json',
  include: ['next-env.d.ts', 'types/**/*.ts', '../**/*.ts', '../**/*.tsx', '../**/*.mts'],
  exclude: ['../next-env.d.ts', '../.next', '../node_modules', '../scripts'],
}))

// Let both children finish so a failed check cannot leave a detached build.
const results = await Promise.allSettled([
  run('TypeScript', [tsc, '-p', '.typecheck', '--noEmit', '--tsBuildInfoFile', '.next/cache/parallel.tsbuildinfo']),
  run('Next build', [next, 'build'], { ...process.env, ATRIAS_PARALLEL_TSC: '1' }),
])
for (const result of results) {
  if (result.status === 'rejected') {
    console.error(result.reason)
    process.exitCode = 1
  }
}
