import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { neonMode } from '@/lib/neonMode'
import { neonUser, sameOrigin } from '@/lib/neonServer'

export async function POST(req: Request) {
  if (!neonMode || !sameOrigin(req)) return new Response(null, { status: 403 })
  const user = await neonUser()
  if (!user) return new Response(null, { status: 401 })
  const { bucket, type, size } = await req.json().catch(() => null) ?? {}
  if (!['avatars', 'wiki-media'].includes(bucket) || !['image/jpeg', 'image/png', 'image/webp'].includes(type)
    || !Number.isSafeInteger(size) || size < 1 || size > (bucket === 'avatars' ? 2 : 5) * 1024 * 1024) {
    return new Response(null, { status: 400 })
  }
  const client = new S3Client({
    region: process.env.NEON_STORAGE_REGION!,
    endpoint: process.env.NEXT_PUBLIC_WIKI_MEDIA_URL!,
    credentials: {
      accessKeyId: process.env.NEON_STORAGE_KEY_ID!,
      secretAccessKey: process.env.NEON_STORAGE_SECRET!,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    forcePathStyle: true,
  })
  const key = `${user.id}/${crypto.randomUUID()}.${type.split('/')[1]}`
  const uploadUrl = await getSignedUrl(client, new PutObjectCommand({
    Bucket: bucket, Key: key, ContentType: type, ContentLength: size,
  }), { expiresIn: 120, signableHeaders: new Set(['content-type', 'content-length']) })
  return Response.json({ uploadUrl, url: `${process.env.NEXT_PUBLIC_WIKI_MEDIA_URL}/${bucket}/${key}` })
}
