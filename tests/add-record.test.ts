import assert from 'node:assert/strict'
import { test } from 'node:test'

const base = process.argv[2] ?? 'http://localhost:3000'

for (const route of ['/', '/browse']) {
  test(`Adicionar registro em ${route}`, async () => {
    const response = await fetch(new URL(route, base))
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.match(html, /<button[^>]*aria-haspopup="dialog"[^>]*>Adicionar registro/)
    const dialog = html.match(/<dialog[^>]*>(?:(?!<\/dialog>)[\s\S])*?Como você quer adicionar o registro\?[\s\S]*?<\/dialog>/)?.[0]
    assert.ok(dialog)
    const links = [...dialog.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(match => match[1])
    assert.deepEqual(links, ['/thaveus', '/wiki/others/new'])
    assert.match(dialog, /Conversar com Thaveus[\s\S]*>Beta<[\s\S]*Preencher manualmente/)
  })
}
