export async function request(
  path: string,
  options: RequestInit = {},
  admin = false,
) {
  const headers = new Headers(options.headers)
  const r = await fetch(
    (admin ? '/api/admin/feedback' : '/api/feedback') + path,
    { ...options, headers, cache: 'no-store' },
  ).catch(() => {
    throw Error('Falha de conexão. Tente novamente.')
  })
  if (!r.ok)
    throw Error(
      (
        {
          401: 'Entre na sua conta para continuar.',
          403: 'Acesso restrito.',
          422: 'Arquivo inválido. Remova o anexo ou grave novamente.',
          429: 'Limite de envios atingido. Tente mais tarde.',
        } as Record<number, string>
      )[r.status] || 'Não foi possível concluir. Tente novamente.',
    )
  return r
}
export const json = (data: unknown, method = 'PATCH') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
})
export async function submit(
  attempt: string,
  data: { account: string } & Record<string, unknown>,
  attachments: Record<string, Blob>,
) {
  const headers = { 'X-Feedback-Account': data.account }
  const files: Record<string, number> = {}
  for (const [slot, file] of Object.entries(attachments)) {
    files[slot] = Math.ceil(file.size / 2000000)
    for (let i = 0; i < files[slot]; i++)
      await request('?attempt=' + attempt + '&slot=' + slot + '&part=' + i, {
        method: 'PUT',
        headers,
        body: file.slice(i * 2000000, (i + 1) * 2000000),
      })
  }
  return (
    await request('', {
      ...json({ ...data, attempt, files }, 'POST'),
      headers: { ...headers, 'Content-Type': 'application/json' },
    })
  ).json()
}
