import assert from 'node:assert/strict'
import {atlas,mapLocations,mapSearchRank} from '../src/lib/mapLocations'
const locations=mapLocations.map(m=>({...m,pages:[]}))
const ids=new Set(locations.map(m=>m.id))
assert.equal(ids.size,locations.length)
for(const m of locations){
  assert(m.coords[0]>=0&&m.coords[0]<8192&&m.coords[1]>=0&&m.coords[1]<7842)
  for(const target of atlas[m.id]?.related??[])assert(ids.has(target)&&target!==m.id)
}
const falcao=locations.find(m=>m.id==='forte-falcao-cinzento')
assert.deepEqual(falcao?.coords,[3464,3102])
assert.equal(falcao?.link,'/places/forte-falcao-cinzento')
for(const [query,expected] of [
  ['Khal’Gudur','khal-guldur'],['Vigília de Akros','vigilia-de-akos'],['Águadoro','aguadoro'],
  ['Heladrien','heladrien'],['Elden’dor','heladrien'],["Elden'dor",'heladrien'],['Elden Dor','heladrien'],
  ['Kal`Ulv','kal-ulv'],['Kal’Ulv','kal-ulv'],['Ordem de Lycan','kal-ulv'],['Bushinoren','bushinoren'],
  ['Elandhruin','elandhiruin'],['Vala da Bruma','vala-da-bruxa'],['Vala da Bruxa','vala-da-bruxa'],
  ['Lama na Bota','passofundo'],['Velho Javali','carvalho-quebrado'],['Sela-Firme','selafirme'],
  ['Arcanorum','ruinas-do-arcanorun'],['Torngard','ruinas-de-thorngard'],
  ['Falcao Cinzento','forte-falcao-cinzento'],['Forte Falcão Cinzento','forte-falcao-cinzento'],
  ['Monte Soleste','monte-soleste'],['Rochedos de Baldren','rochedos-de-baldren'],
  ['Signum Arcaris','abrigo-de-solaria'],['Kadeela','abrigo-de-solaria'],
  ['Handoar','burgo-de-handoar'],['Ravier','burgo-de-handoar'],['Cohlen','burgo-de-handoar'],
  ['Garanhoes Reais','noan'],['Companhia Roccia','abrigo-de-solaria'],
  ['Sol Manso','sol-manso'],['Floresta de Galendale','floresta-de-galendale'],['Bromm','sol-manso'],
  ['Noan','noan'],['Lago Artarian','lago-artarian'],['Velyhem','velyhem'],['Consorcio Mercante Doran','velyhem'],
  ['Porto Leal','porto-leal'],['Baia dos Reis','baia-dos-reis'],['Rio Sollan','rio-sollan'],
  ['Nerania','nerania'],['Ordem da Manopla','nerania'],['Cavaleiros de Nerânia','nerania'],
  ['Kael Veynor','forte-da-alianca'],['Leao Vermelho','abrigo-de-solaria'],
  ['Sandalo Dourado','abrigo-de-solaria'],['Patrulheiros de Akos','vigilia-de-akos'],
  ['Kanoa','kanoa'],['balsalonga','balsa-longa'],['Balsa Longa','balsa-longa'],
  ['Calygraph','calygraph'],['Ilha Sekati','ilhas-sekati'],['Horundarfell','horundarfell'],
  ['SPEAR','pengram'],['S.P.E.A.R.','pengram'],['Sereia e Tridente','kanoa'],
  ['Pinaculo de Meandor','pengram'],['Forte da Alianca','forte-da-alianca'],
  ['Brynor','brynor'],['Vedren','vedren'],['Skelligard','skelligard'],['Khal’Guldur','khal-guldur'],
  ['Ponte dos Carcajus','rio-sollan'],['Vau do Carvalho','rio-sollan'],
  ['Pedras Afogadas','marcha-do-traido'],['Trilha dos Pastores','rio-caelmaris'],
  ['Montes Gungnir','picos-de-gugnir'],['Montes Gugnir','picos-de-gugnir'],
  ['Rio Folkrys','rio-folkrys'],['Lago Hjertefrig','lago-hjertefrig'],
  ['Ninho de Arfelee','ninho-de-arfelee'],['Brejo de Basin','brejo-de-basin'],
  ['Bronvik','bromvik'],['Arauthor','arautor'],['Floresta dos Sem Olhos','floresta-do-sem-olhos'],
  ['Garras Ardentes','garras-ardentes'],['Escarpas Ardentes','garras-ardentes'],
  ['Ahnon','kanoa'],['Ondine','kanoa'],['zezzyzz',undefined],['...',undefined],
] as const){
 const ranked=locations.map(m=>({id:m.id,rank:mapSearchRank(m,query)})).filter(r=>r.rank).sort((a,b)=>b.rank-a.rank)
 assert.equal(ranked[0]?.id,expected,query)
}
console.log('Atlas OK',locations.length,'marcadores, buscas e variantes')
assert.equal(new Set(locations.map(m => m.coords.join(','))).size, locations.length)
for (const place of locations) assert.equal(mapSearchRank(place, place.name), 5)
assert.deepEqual(locations.find(m => m.id === 'vallen')?.coords, [2941, 3133])
assert.equal(locations.find(m => m.id === 'elwic')?.link, '/places/elwic')
assert.equal(locations.find(m => m.id === 'tilintar')?.link, '/places/tilintar')
assert.equal(mapSearchRank(locations.find(m => m.id === 'ruinas-escuras-de-ilramok')!, 'Ruinas Escuras de Ilramok'), 5)

assert.deepEqual(locations.find(m => m.id === 'kal-ulv')?.coords, [5059, 1781])
assert.deepEqual(locations.find(m => m.id === 'bushinoren')?.coords, [6616, 7039])
assert.equal(locations.find(m => m.id === 'bushinoren')?.link, '/places/bushinoren')
assert.equal(locations.find(m => m.id === 'kal-ulv')?.link, '/places/kal-ulv')

const capital = locations.filter(m => m.coords[0] === 1765 && m.coords[1] === 3427)
assert.deepEqual(capital.map(m => [m.id, m.name]), [['heladrien', 'Elden’dor']])

for (const [id, coords] of Object.entries({
  'abrigo-de-solaria': [2423, 4848], 'vigilia-de-akos': [2807, 4631],
  pengram: [2331, 5007], 'portao-do-vale': [2898, 4927],
  'forte-da-alianca': [2682, 5047], valtriunfo: [2466, 4575],
})) assert.deepEqual(locations.find(m => m.id === id)?.coords, coords, id)

for (const [name, id, neighbor] of [
  ['Brejo do Coacho', 'brejo-do-coacho', 'passofundo'],
  ['Sylnandorë', 'sylnandore', 'tiratan'],
] as const) {
  const marker = locations.find(m => m.id === id)!
  assert.equal(marker.name, name)
  assert.equal(marker.link, '/places/' + id)
  assert.equal(mapSearchRank(marker, id.replaceAll('-', ' ')), 5)
  assert(atlas[neighbor]?.related?.includes(id))
}

// Keep these canonical routes even when a display name changes.
for (const [id, name] of [['heladrien', 'Elden’dor'], ['vala-da-bruxa', 'Vala da Bruma']]) {
  assert.equal(locations.find(place => place.name === name)?.link, '/places/' + id)
}
