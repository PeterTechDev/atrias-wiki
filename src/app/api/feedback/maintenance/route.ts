import { handle } from '@/lib/feedbackServer'

export const GET = (req: Request) => handle(req)
