// OpenCode still performs the read and applies its normal path permissions.
const maxLines = 60
const maxChars = 4500

export default async function boundedReads() {
  return {
    async 'tool.execute.before'({ tool }, { args }) {
      if (tool !== 'read') return
      if (args.limit === undefined || args.limit > maxLines) args.limit = maxLines
    },
    async 'tool.execute.after'({ tool, args }, result) {
      if (tool !== 'read' || typeof result.output !== 'string') return
      if (result.output.length <= maxChars) return
      const prefix = result.output.slice(0, maxChars)
      const boundary = prefix.lastIndexOf('\n')
      const full = prefix.slice(0, Math.max(0, boundary))
      const excerpt = /^\s*\d+:/m.test(full) ? full : prefix
      const lines = [...excerpt.matchAll(/^\s*(\d+):/gm)]
      const next = lines.length ? Number(lines.at(-1)[1]) + 1 : args.offset ?? 1
      result.output = excerpt + '\n[Read clipped. Request a smaller range with offset=' + next + ' and limit.]'
    },
  }
}
