import { z } from 'zod'
import { kinds, engines, recordSchema, reviseSchema } from './thaveus'

// Editing may temporarily leave required publication fields empty.
const row = recordSchema.extend({ name: z.string().max(160), note: z.string().max(4000) })
const turn = z.object({
  narrator: z.enum(['off', 'device', 'windows', 'elevenlabs']),
  draft: z.object({
    rules: z.string().max(4000).optional(),
    title: z.string().max(120),
    story: z.string().max(24000),
    records: z.array(row).max(15),
  }),
  reply: z.string().max(1200),
  history: reviseSchema.shape.history,
})
export const notebook = z.object({
  section: z.enum([...kinds, 'session']).optional(),
  name: z.string().max(160),
  target: row.optional(),
  engine: z.enum(engines),
  original: z.string().max(24000),
  instruction: z.string().max(4000),
  followup: z.string().max(4000),
  dialogue: z
    .array(
      z.object({
        message: z.string().max(24000),
        reply: z.string().max(1200),
        repetido: z.boolean(),
        sources: z
          .array(
            z.object({
              name: z.string().max(256),
              href: z.string().regex(/^\/[a-z]+\/[a-z0-9-]+(?:\/\d+)?$/),
            }),
          )
          .max(12),
      }),
    )
    .max(200),
  turn: turn.optional(),
  undo: z.array(turn).max(7),
  chapter: z.boolean(),
  campaign: z.string().max(160),
  number: z.string().max(32),
  date: z.string().max(16),
  autoLinks: z.boolean(),
  reportId: z.string().uuid().optional(),
})
export type Notebook = z.infer<typeof notebook>
export type Bookmark = { id: string; version: number }
export type NotebookRow = Bookmark & { title: string; updated: string; review: boolean }
export const bookmark = z.object({ id: z.string().uuid(), version: z.number().int().min(0) })
