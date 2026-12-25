# Limit OpenCode reads

To opt in, append the absolute file URL of `scripts/opencode/bounded-reads.mjs` to your OpenCode configuration's `plugin` array. For example, use `file:///C:/projects/atrias-wiki/scripts/opencode/bounded-reads.mjs` with the actual checkout path. Remove that entry to disable the hook.

Each read requests at most 60 lines. Large text responses are clipped at a line boundary near 4,500 characters. Follow the continuation hint with an explicit offset and limit. OpenCode still controls file access. This bounds individual text reads, not cumulative conversation size, binary attachments or the size of other tool results.

Run `node --test tests/bounded-reads.test.mjs` to check the hook.
