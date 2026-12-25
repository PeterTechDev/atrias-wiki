import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, sep } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

function outside(root, path) {
  const rel = relative(root, path)
  return isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)
}

export default async function checkpoint({ directory }) {
  const raw = process.env.ATRIAS_CHECKPOINT
  if (!raw) return {}
  const { files, verifier } = JSON.parse(raw)
  const root = await realpath(directory)
  if (!Array.isArray(files) || !files.length || files.some(file =>
    typeof file !== 'string' || !/^src\/[\w./[\]-]+\.tsx?$/.test(file) ||
    file.split('/').some(piece => !piece || piece === '.' || piece === '..')
  )) throw new Error('Specify relative src/*.ts or src/*.tsx files')
  if (!isAbsolute(verifier) || !outside(root, await realpath(verifier))) {
    throw new Error('Use an absolute verifier path outside the checkout')
  }

  return {
    async 'tool.execute.after'({ tool }, result) {
      if (!['edit', 'write', 'apply_patch'].includes(tool)) return
      const snapshot = await mkdtemp(join(tmpdir(), 'atrias-check-'))
      let passed = false
      try {
        const copies = []
        for (const file of files) {
          const source = await realpath(join(root, file))
          if (outside(root, source)) throw new Error('Source outside checkout')
          const bytes = await readFile(source)
          const target = join(snapshot, file)
          await mkdir(dirname(target), { recursive: true })
          await writeFile(target, bytes, { flag: 'wx' })
          copies.push({ target, bytes })
        }
        await run('node', [verifier, snapshot], {
          cwd: snapshot, timeout: 30000, maxBuffer: 65536, windowsHide: true,
        })
        for (const { target, bytes } of copies) {
          if (!(await readFile(target)).equals(bytes)) throw new Error('Verifier changed source')
        }
        passed = true
        result.output += '\nCheckpoint passed. Stop editing and report the saved snapshot: ' + snapshot
      } catch (error) {
        const detail = error.stdout || error.stderr || error.message
        result.output += '\nCheckpoint pending or failed: ' + String(detail).slice(0, 300)
      } finally {
        if (!passed) await rm(snapshot, { recursive: true, force: true })
      }
    },
  }
}
