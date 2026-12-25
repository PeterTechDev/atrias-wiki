import assert from 'node:assert/strict'
import { insertWikiLink, parseWikiLinks, wikiLinkText } from '../src/lib/wikiLinks'

const story = 'Idris veio do Abrigo de Solária.\nOutra linha.'
const start = story.indexOf('Abrigo')
const end = story.indexOf('.')
const linked = insertWikiLink(story, start, end, 'Outro nome', '/places/abrigo-de-solaria')
assert.equal(linked.value, 'Idris veio do [Abrigo de Solária](/places/abrigo-de-solaria).\nOutra linha.')
assert.equal(wikiLinkText(linked.value), story)
assert.equal(linked.value.slice(linked.cursor), '.\nOutra linha.')
assert.deepEqual(parseWikiLinks(linked.value)[1], { text: 'Abrigo de Solária', href: '/places/abrigo-de-solaria' })
assert.equal(insertWikiLink('Oi ', 3, 3, 'Idris', '/characters/idris').value, 'Oi [Idris](/characters/idris)')
assert.equal(wikiLinkText(insertWikiLink('', 0, 0, 'Nome [antigo] \\', '/lore/nome').value), 'Nome [antigo] \\')
for (const href of ['javascript:alert(1)', '//evil.test', 'https://evil.test', '/places/../admin', '/places/a/extra', '/places/a?x=1']) {
  const text = `[link](${href})`
  assert.deepEqual(parseWikiLinks(text), [{ text }])
}
assert.equal(parseWikiLinks('[A](/places/a) e [B](/items/b)').filter(part => part.href).length, 2)
assert.deepEqual(parseWikiLinks('[Divindade](/deities/divindade)')[1], { text: 'Divindade', href: '/deities/divindade' })
assert.equal(wikiLinkText('Texto [incompleto e <script>alert(1)</script>'), 'Texto [incompleto e <script>alert(1)</script>')
// Home previews flatten a wiki link into the surrounding sentence. A link written
// against the previous word must not glue the two phrases together.
assert.equal(
  wikiLinkText('Sede do Protetorado de Vellenor[O Protetorado de Vellenor](/factions/o-protetorado-de-vellenor)\n'),
  'Sede do Protetorado de Vellenor O Protetorado de Vellenor\n',
)
assert.equal(wikiLinkText('Sede [O Protetorado](/factions/o-protetorado-de-vellenor) segue.'), 'Sede O Protetorado segue.')
assert.equal(wikiLinkText('[A](/places/a)[B](/factions/b)'), 'A B')
assert.equal(wikiLinkText('ano[1990](/lore/ano).'), 'ano 1990.')
assert.equal(parseWikiLinks('[Skeld](/map?place=skeld)')[1].href, '/map?place=skeld')
assert.equal(wikiLinkText('[Vigília](/map?place=vigilia-de-akos)'), 'Vigília')
for (const url of ['/map?place=', '/map?place=skeld&next=/login', '/map?place=../admin', '/map?place=one#two']) {
  const text = '[destino](' + url + ')'
  assert.deepEqual(parseWikiLinks(text), [{ text }])
}
console.log('Wiki links: OK')
