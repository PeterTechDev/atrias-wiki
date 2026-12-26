import assert from 'node:assert/strict'
import { filterFavorites } from '../src/lib/filterFavorites'

const place = { name: 'Solária', type: 'place' }
const person = { name: 'Ágata de Solária', type: 'character' }
const items = [place, person]

assert.deepEqual(filterFavorites(items, ' SOLARIA ', '', 'recent'), items)
assert.deepEqual(filterFavorites(items, 'solária', 'character', 'recent'), [person])
assert.deepEqual(filterFavorites(items, 'agata', 'place', 'name'), [])
assert.deepEqual(filterFavorites(items, '', '', 'name'), [person, place])
assert.deepEqual(filterFavorites(items, '', '', 'recent'), [place, person])
