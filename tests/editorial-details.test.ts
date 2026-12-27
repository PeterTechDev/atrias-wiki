import assert from 'node:assert/strict'
import { getCharacterMedia, validateCharacterMedia } from '../src/lib/characterMedia'
import { itemSections } from '../src/lib/itemSections'
import { rulesHeading } from '../src/lib/gameRules'
import { mergeEntityData } from '../src/db/queries/entityEditing'

const image = { type: 'image', src: '/scene.webp' }
const focus = { x: 0.25, y: 0.5, width: 0.4, height: 0.25, aspect: 1.6 }
const illustrations = [{ ...image, focus }]
validateCharacterMedia(illustrations)
const atlas = { type: 'image', src: '/world-map.jpg', focus: { x: 0, y: 0, width: 0.01, height: 0.02 } }
assert.deepEqual(getCharacterMedia({ media: [atlas] }), [atlas])
assert.deepEqual(getCharacterMedia({ media: [{ ...image, focus: atlas.focus }] }), [image])
assert.deepEqual(getCharacterMedia({ media: illustrations }), illustrations)
for (const patch of [{ x: -1 }, { y: NaN }, { height: 0 }, { width: 1 }, { aspect: Infinity }]) {
  const media = [{ ...image, focus: { ...focus, ...patch } }]
  assert.throws(() => validateCharacterMedia(media))
  assert.deepEqual(getCharacterMedia({ media }), [image])
}
assert.throws(() => validateCharacterMedia([{ ...image, type: 'video', focus }]))
const original = { category: 'NPC', illustrations }
assert.deepEqual(mergeEntityData(original, { race: 'Elfo' }), { ...original, race: 'Elfo' })
assert.deepEqual(mergeEntityData({}, { attunement: false }), { attunement: false })
assert.deepEqual(itemSections({}, []), [])
assert.deepEqual(itemSections({ attunement: false }, []), [{ title: rulesHeading, content: 'Sintonização | Dispensada' }])
const story = { title: 'História', content: 'Um relato.' }
const extra = { title: rulesHeading + ' · Vigília', content: 'CD | 12' }
const result = itemSections({ type: 'Anel', rarity: 'Raro', properties: ['Prata'], effects: ['Luz'], attunement: true },
  [story, { title: rulesHeading, content: 'Tipo | Anel\nRaridade: Raro\nEfeito: Luz\nSintonização | Por um mago' }, extra])
assert.deepEqual(result, [story, { title: rulesHeading, content: 'Efeito | Luz\nSintonização | Por um mago\nPropriedade | Prata' }, extra])
