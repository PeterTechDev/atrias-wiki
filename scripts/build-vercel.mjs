import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const next = require.resolve('next/dist/bin/next')
// Keep Next's JS compiler API and the local tsc shim on TypeScript 5.
const native = 'node_modules/@typescript/typescript-linux-x64/lib/tsc'
const useNative = process.platform === 'linux' && process.arch === 'x64' && existsSync(native)
const tsc = useNative ? [native] : [process.execPath, require.resolve('typescript/bin/tsc')]
const cache = useNative ? 'native' : 'parallel'

async function run(label, [command, ...args], env = process.env) {
  console.time(label)
  const child = spawn(command, args, { stdio: 'inherit', env })
  const [code, signal] = await once(child, 'exit')
  console.timeEnd(label)
  if (code !== 0) throw new Error(`${label} failed (${signal ?? code})`)
}

await run('Route types', [process.execPath, next, 'typegen'])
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
  run(useNative ? 'Native TypeScript' : 'TypeScript', [
    ...tsc, '-p', '.typecheck', '--noEmit', '--tsBuildInfoFile', `.next/cache/${cache}.tsbuildinfo`,
  ]),
  run('Next build', [process.execPath, next, 'build'], { ...process.env, ATRIAS_PARALLEL_TSC: '1' }),
])
for (const result of results) {
  if (result.status === 'rejected') {
    console.error(result.reason)
    process.exitCode = 1
  }
}
