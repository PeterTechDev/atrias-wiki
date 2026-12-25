import type { BetterAuthOptions } from 'better-auth'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { compare } from 'bcryptjs'

// Imported accounts keep the Supabase verifier. Better Auth writes only its
// native format for new credentials. No plaintext or session data is imported.
export const wikiAccountOptions = {
  user: { modelName: 'wiki_auth_user' },
  account: { modelName: 'wiki_auth_account', accountLinking: { enabled: false } },
  session: { modelName: 'wiki_auth_session' },
  verification: { modelName: 'wiki_auth_verification' },
  rateLimit: { enabled: true, storage: 'database', modelName: 'wiki_auth_limit' },
  advanced: { database: { generateId: 'uuid' }, cookiePrefix: 'atrias-wiki' },
  emailAndPassword: {
    enabled: true,
    password: {
      hash: hashPassword,
      verify: ({ hash, password }) => /^\$2[aby]\$/.test(hash)
        ? compare(password, hash)
        : verifyPassword({ hash, password }),
    },
  },
} satisfies BetterAuthOptions
