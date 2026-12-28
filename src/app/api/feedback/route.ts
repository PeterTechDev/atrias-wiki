import { handle } from '@/lib/feedbackServer'
export const GET = (req: Request) => handle(req)
export const POST = GET,
  PUT = GET,
  PATCH = GET
