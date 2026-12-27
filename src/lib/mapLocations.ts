import { geography, regionalGuides } from './geography'
import { worldPlaces } from './worldPlaces'

export type LocationCategory = 'local' | 'reino' | 'natureza'

const baseLocations = [
  { name: 'Burgo de Handoar', coords: [2029, 3732], type: 'Burgo', link: '/places/burgo-de-handoar', description: 'A noroeste das planícies de Noan, Cohlen voltou a este burgo para pedir conselho ao cavaleiro Ravier.', category: 'local' as LocationCategory },
  { name: 'Sol Manso', coords: [3015, 3345], type: 'Vila', link: '/places/sol-manso', description: 'Na Floresta de Galendale, pontes suspensas ligam as casas entre as árvores.', category: 'local' as LocationCategory },
  { name: 'Noan', coords: [2375, 3975], type: 'Capital', link: '/places/noan', description: 'Capital de Nerânia, entre as planícies de Noan e o lago Artarian.', category: 'local' as LocationCategory },
  { name: 'Velyhem', coords: [2908, 4174], type: 'Cidade', link: '/places/velyhem', description: 'Da sede do Consórcio Mercante Doran partem suprimentos para o sul de Nerânia.', category: 'local' as LocationCategory },
  { name: 'Porto Leal', coords: [3157, 3728], type: 'Cidade portuária', link: '/places/porto-leal', description: 'Porto de Nerânia na costa da Baía dos Reis.', category: 'local' as LocationCategory },
  // Key locations (Solária region)
  { name: 'Abrigo de Solária', coords: [2423, 4848], type: 'Vila', link: '/places/abrigo-de-solaria', description: 'Uma vila acolhedora nas Colinas do Serpeio', category: 'local' as LocationCategory },
  { name: 'Vigília de Akos', coords: [2807, 4631], type: 'Entreposto', link: '/places/vigilia-de-akos', description: 'A mata esconde as muralhas de madeira da Vigília. Foi ali, no coração da Mortalha, que o cavaleiro Akos fundou o entreposto para proteger quem atravessa a floresta.', category: 'local' as LocationCategory },
  { name: 'Pengram', coords: [2331, 5007], type: 'Vila', link: '/places/pengram', description: 'O Pináculo de Meandor se ergue acima dos campos cultivados. A Lareira Desgastada recebe os viajantes da estrada.', category: 'local' as LocationCategory },
  { name: 'A Mortalha', coords: [2768, 4689], type: 'Floresta', link: '/places/mortalha', description: 'Floresta da Mortalha Negra — densa e cheia de mistérios', category: 'local' as LocationCategory },
  { name: 'Portão do Vale', coords: [2898, 4927], type: 'Vila fortificada', link: '/places/portao-do-vale', description: 'A vila fica entre a orla da Mortalha e as Corredeiras de Valenrock, ao pé do Monte da Garra.', category: 'local' as LocationCategory },
  { name: 'Forte Falcão Cinzento', coords: [3464, 3102], type: 'Fortaleza', link: '/places/forte-falcao-cinzento', description: 'A oeste do Monte Soleste, o forte ocupa as colinas na margem do rio, a leste dos Rochedos de Baldren.', category: 'local' as LocationCategory },
  { name: 'Forte da Aliança', coords: [2682, 5047], type: 'Fortaleza', link: '/places/forte-da-alianca', description: 'Posto do Protetorado de Vellenor no extremo sul de Nerânia.', category: 'local' as LocationCategory },
  { name: 'Valtriunfo', coords: [2466, 4575], type: 'Vila', link: '/places/valtriunfo', description: 'Povoação junto ao rio Sollan, ao norte do Abrigo de Solária.', category: 'local' as LocationCategory },
  // Centers of the symbols (or the ice field label) on public/world-map.jpg, 8192 × 7842.
  { name: 'Pedraluna', coords: [2465, 3382], type: 'Vila', link: '/places/pedraluna', description: 'Quem segue a estrada junto ao rio Gawain encontra Pedraluna à beira do lago. Entre as casas, os moradores guardaram espaço para árvores de sombra larga e arbustos carregados de fruta.', category: 'local' as LocationCategory },
  { name: "Khal'Guldur", coords: [3915, 1344], type: 'Salões anões', link: '/places/khal-guldur', description: 'O mapa registra os salões como Khal’Gudur. O martelar das forjas se ouvia por todo o norte de Skeld. Daí o nome de Salões do Trovão. Quando Nidhogg despertou nas profundezas, os sobreviventes selaram as passagens de seu antigo lar.', category: 'local' as LocationCategory },
  { name: 'Sverdflis', coords: [3686, 1548], type: 'Campo de batalha', link: '/places/sverdflis', description: 'Dizem que o último golpe de Thrandorin partiu o gelo. Das águas de Skeld o rei saiu com o machado quebrado numa mão e a cabeça de Ner’drul na outra. Aquele trecho de gelo ganhou o nome de Sverdflis, a Lâmina Partida.', category: 'local' as LocationCategory },
  // Centros conferidos sobre o mapa original. Sekati usa a legenda do arquipélago.
  { name: 'Balsa Longa', coords: [3114, 5398], type: 'Vila portuária', link: '/places/balsa-longa', description: 'Os Cavaleiros de Nerânia guardam a passagem para Calygraph.', category: 'local' as LocationCategory },
  { name: 'Kanoa', coords: [3109, 5105], type: 'Vila pesqueira', link: '/places/kanoa', description: 'O farol branco sobre a falésia guia os barcos de pesca de volta ao cais.', category: 'local' as LocationCategory },
  { name: 'Calygraph', coords: [3199, 5609], type: 'Ilha', link: '/places/calygraph', description: 'Há mais de um caminho até a grande biblioteca. Um deles começa nas páginas de um livro.', category: 'local' as LocationCategory },
  { name: 'Ilhas Sekati', coords: [3350, 5437], type: 'Arquipélago', link: '/places/ilhas-sekati', description: 'Do porto de Kanoa partem barcos para o arquipélago. A travessia passa por recifes.', category: 'local' as LocationCategory },
  { name: 'Horundarfell', coords: [2810, 1538], type: 'Cidade', link: '/places/horundarfell', description: 'O cheiro de pão quente acompanha quem atravessa o mercado da cidade.', category: 'local' as LocationCategory },
  { name: 'Brynor', coords: [2856, 1411], type: 'Povoado', link: '/places/brynor', description: 'À beira do bosque, a nordeste de Horundarfell, as montanhas marcam o horizonte.', category: 'local' as LocationCategory },
  { name: 'Vedren', coords: [2636, 1530], type: 'Povoado', link: '/places/vedren', description: 'Povoado do oeste de Skelligard, entre as montanhas e as terras geladas do interior.', category: 'local' as LocationCategory },
  // Reinos (kingdoms/major regions)
  { name: 'Skeld', coords: [4370, 1781], type: 'Reino', link: '/places/skeld', description: 'Os anões de Skeld perderam seus salões, mas levaram consigo o ofício da forja. Na Grande Ilha, os artesãos se reuniram outra vez em torno de uma guilda de mercadores.', category: 'reino' as LocationCategory },
  { name: 'Skelligard', coords: [2817, 1495], type: 'Reino', link: '/places/skelligard', description: 'O Estreito de Razmus separa o reino gelado das terras de Skeld.', category: 'reino' as LocationCategory },
  { name: 'Norbria', coords: [2359, 2824], type: 'Reino', link: '/places/norbria', description: 'Reino central', category: 'reino' as LocationCategory },
  { name: 'Humma', coords: [2786, 3263], type: 'Reino', link: '/places/humma', description: 'Pedraluna já foi um burgo de Humma. As muralhas da vila se foram, mas Latélia Hugmore ainda guarda o título de burgo-mestra.', category: 'reino' as LocationCategory },
  { name: 'Elendel', coords: [1723, 3642], type: 'Reino', link: '/places/elendel', description: 'Depois da Ruptura, grande parte dos Eldaren se estabeleceu em Elendel. Nas cidades da fronteira, muitos meio-elfos também fizeram sua casa.', category: 'reino' as LocationCategory },
  { name: 'Nerânia', coords: [2554, 3865], type: 'Reino', link: '/places/nerania', description: 'Terra das três ordens de cavalaria. No extremo sul fica o Forte da Aliança.', category: 'reino' as LocationCategory },
  { name: 'Falandir', coords: [1724, 5003], type: 'Reino', link: '/places/falandir', description: 'Numa aldeia da fronteira de Falandir, a chuva apagou uma pira. Da madeira que ainda há pouco era brasa nasceu um broto. E o vento juntou as cinzas na forma de um homem.', category: 'reino' as LocationCategory },
  { name: 'Zarkovia', coords: [2481, 5447], type: 'Reino', link: '/places/zarkovia', description: 'Entre os Prados de Koltar e as Planícies Sussurrantes, as terras de Zarkovia se estendem a oeste da Floresta dos Ecos Ancestrais.', category: 'reino' as LocationCategory },
  { name: 'Ardanore', coords: [2588, 6211], type: 'Reino', link: '/places/ardanore', description: 'Em Ardanore, a capital Isil’Mendor fica no coração da Floresta Crescente.', category: 'reino' as LocationCategory },
  { name: 'Zaoh', coords: [4396, 5923], type: 'Reino', link: '/places/zaoh', description: 'Mercadores de Zaoh viajam por mar.', category: 'reino' as LocationCategory },
  { name: 'Raruna', coords: [4845, 5176], type: 'Reino', link: '/places/raruna', description: 'As Montanhas Soberanas dividem a paisagem de Raruna.', category: 'reino' as LocationCategory },
  { name: 'Kandar', coords: [6302, 5104], type: 'Reino', link: '/places/kandar', description: 'Entre as areias de Kandar, o Ancestral do Saber conduziu os homens a umas ruínas. Os que saíram de lá traziam consigo o conhecimento da magia arcana.', category: 'reino' as LocationCategory },
].map(location => ({ ...location, id: location.link?.split('/').pop() || location.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-') }))

export const mapLocations = [
  ...baseLocations,
  ...geography.map(([id, name, coords, type, description, , hasArticle]) => ({
    id, name, coords, type, description, category: (type.endsWith('portuária') ? 'local' : 'natureza') as LocationCategory,
    link: hasArticle ? '/places/' + id : null,
  })),
  ...worldPlaces.map(([id, name, coords, type, description, , hasArticle]) => ({
    id, name, coords, type, description, category: 'local' as LocationCategory,
    link: hasArticle ? '/places/' + id : null,
  })),
]

export function getPlaceMarker(data: { mapMarker?: string | null }, slug: string) {
  return mapLocations.find(location => data.mapMarker === undefined ? location.link === `/places/${slug}` : location.id === data.mapMarker)
}

export type MapLocation = typeof mapLocations[number] & {
  pages: { name: string; slug: string }[]
  readings?: { name: string; href: string }[]
}

// Internal landmarks share the settlement marker. The village plans do not
// provide world coordinates for separate buildings.
type AtlasEntry = { aliases?: string[]; image?: string; notes?: [string, string][]; related?: string[] }
const worldGuides: Partial<Record<string, AtlasEntry>> = {
  bromvik: { aliases: ['Bronvik'] },
  arautor: { aliases: ['Arauthor'] },
  // Keep the original marker ID so bookmarked URLs still select the capital.
  heladrien: { aliases: ['Heladrien'], image: 'elden-dor' },
  'kal-ulv': { aliases: ['Ordem de Lycan', 'Renzce'] },
  'ruinas-do-arcanorun': { aliases: ['Arcanorum', 'Ruínas do Arcanorum', 'Alta Arcana do Norte'] },
  'ruinas-de-thorngard': { aliases: ['Torngard', 'Ruínas de Torngard'] },
  'carvalho-quebrado': {
    image: 'carvalho-quebrado',
    aliases: ['Velho Javali', 'Mercadores Hurele'],
    notes: [
      ['Estrada Velha', 'O Mercado Geral e o ferreiro ficam na parte norte da vila.'],
      ['Estrada Nova', 'A prefeitura fica a oeste da estalagem Velho Javali.'],
    ],
  },
  passofundo: { aliases: ['Lama na Bota', 'Charcos do Sepulcro'] },
  isilmendor: { aliases: ['Alta Arcana do Leste', 'Floresta Crescente'] },
  'ruinas-de-sylvandor': { aliases: ['Vale Condenado'] },
  // Preserve old deep links when correcting a transcription.
  elandhiruin: { aliases: ['Elandhiruin'] },
  'vala-da-bruxa': { aliases: ['Vala da Bruxa'] },
}

export const atlas: Partial<Record<string, AtlasEntry>> = {
  ...Object.fromEntries(geography.map(([id, , , , , related]) => [id, { related, ...regionalGuides[id] }])),
  ...Object.fromEntries(worldPlaces.map(([id, , , , , related]) => [id, { related, ...worldGuides[id] }])),
  'sol-manso': {
    aliases: ['Floresta de Galendale'],
    notes: [
      ['Bromm, o ferreiro', 'A oficina fica entre as árvores, perto do riacho.'],
      ['Descanso Fortuno', 'A escadaria da estalagem dá voltas no tronco de um carvalho.'],
    ],
  },
  'burgo-de-handoar': { related: ['noan'], aliases: ['Handoar', 'Ravier', 'Cohlen'] },
  noan: {
    related: ['nerania', 'velyhem', 'burgo-de-handoar', 'abrigo-de-solaria'],
    aliases: ['Godfric Wolvenhart', 'Planícies de Noan', 'Lago Artarian'],
    notes: [
      ['Garanhões Reais', 'A equipe representa Noan nas partidas de Paragon.'],
      ['Comércio com Solária', 'Os condados de Noan compram ferro e prata da Companhia Roccia.'],
    ],
  },
  velyhem: { related: ['nerania', 'noan'], aliases: ['Consórcio Mercante Doran'] },
  'porto-leal': { related: ['nerania'], aliases: ['Baía dos Reis'] },
  valtriunfo: { related: ['abrigo-de-solaria'], aliases: ['Rio Sollan'] },
  nerania: {
    aliases: ['Reino de Nerânia', 'Cavaleiros de Nerânia'],
    related: ['noan', 'velyhem', 'porto-leal', 'forte-da-alianca', 'balsa-longa'],
    notes: [
      ['Ordem do Cálice', 'Reunia os sábios e estrategistas da cavalaria.'],
      ['Ordem da Manopla', 'Reunia os cavaleiros que se destacavam em combate.'],
      ['Ordem da Rosa', 'Seus cavaleiros tinham a honra como guia.'],
    ],
  },
  'abrigo-de-solaria': {
    aliases: ['Solária', 'Colinas do Serpeio'],
    related: ['vigilia-de-akos', 'valtriunfo', 'noan'],
    notes: [
      ['Rio Sollan', 'O rio passa por Valtriunfo e segue pelas Colinas do Serpeio, a leste da vila.'],
      ['Signum Arcaris', 'Na antiga loja de Kadeela, os aventureiros da guilda se encontram para escolher missões e preparar a próxima viagem.'],
      ['Companhia Roccia', 'Gwendolyn dirige a extração e a venda de minério nas montanhas de Solária.'],
      ['Leão Vermelho', 'Na taverna de Thorne, Idris Rucandel costumava trocar histórias com os vizinhos.'],
      ['Sândalo Dourado', 'Abigail mantém aqui seu herbário e fornece ervas a mercadores de passagem.'],
      ['Biblioteca de Solária', 'Quem procura uma resposta nos livros recorre a Isadora, a bibliotecária da vila.'],
    ],
  },
  'pengram': {"related": ["calygraph", "balsa-longa", "kanoa"], "aliases": ["SPEAR"], "notes": [["Pináculo de Meandor", "Filial da S.P.E.A.R., a Sociedade Protetora de Estudos Arqueológicos e Relíquias."], ["A Lareira Desgastada", "Uma taverna de fachada de madeira no vale."]]},
  'balsa-longa': {"related": ["pengram", "kanoa", "calygraph", "nerania"], "aliases": ["Balsalonga"]},
  'kanoa': {"related": ["ilhas-sekati", "balsa-longa"], "notes": [["Sereia e Tridente", "Taverna de dois andares junto ao porto."], ["Estaleiro de Ahnon", "Casco de Sangue dirige a construção e o conserto de barcos."], ["Templo de Ondine", "Pescadores pedem proteção antes de partir."]]},
  'calygraph': {"related": ["balsa-longa", "pengram"], "notes": [["Grande biblioteca", "Os tomos de Pengram dão passagem até a ilha."]]},
  'ilhas-sekati': {"related": ["kanoa"], "aliases": ["Ilha Sekati"]},
  'forte-falcao-cinzento': { aliases: ['Falcão Cinzento', 'Monte Soleste', 'Rochedos de Baldren'], related: ['humma'] },
  'forte-da-alianca': { related: ['nerania'], aliases: ['Protetorado de Vellenor'], notes: [['Kael Veynor', 'Agente do Protetorado a serviço no forte.']] },
  'skelligard': {"related": ["vedren", "horundarfell", "brynor", "khal-guldur"], "aliases": ["Skelligard", "Estreito de Razmus"]},
  'horundarfell': {"related": ["brynor", "vedren", "skelligard"], "aliases": ["Horundarfel"], "notes": [["Rio Syrnec", "Referência na região entre Horundarfell e Brynor."]]},
  'brynor': {"related": ["skelligard", "horundarfell"]},
  'vedren': {"related": ["horundarfell", "brynor", "skelligard"]},
  'vigilia-de-akos': {
    image: 'akos',
    aliases: ['Patrulheiros de Akos', 'Patrulheiros da Vigília de Akos', 'Vigília de Akros'],
    related: ['mortalha', 'abrigo-de-solaria'],
    notes: [
      ['Estalagem da Lua Crescente', 'Na estalagem de Grombard Pedravermelha, os viajantes trocam histórias à mesa, entre a sopa de cogumelos e o ensopado de javali.'],
      ['Companhia de Comércio Augustine', 'Lorian Augustine dirige a filial e acompanha a compra e a venda de mercadorias locais e importadas.'],
      ['Taverna Galho de Freixo', 'Entre as mesas de toalhas xadrez, as roupas coloridas de Targrim Ferrocanela logo chamam a atenção.'],
      ['Acampamento dos Patrulheiros', 'A capitã Thalia Corçanegra comanda as patrulhas da floresta e do entreposto.'],
      ['Casa Hospitalar', 'De avental azul sobre o uniforme branco, Ilena Curafolhas cuida dos doentes e feridos.'],
      ['Caravançará', 'Sob os cuidados de Akdai, comerciantes de muitas terras se encontram aqui para negociar e trocar mercadorias.'],
    ],
  },
  mortalha: { related: ['vigilia-de-akos'] },
  pedraluna: {
    image: 'pedraluna',
    related: ['humma'],
    notes: [
      ['A Trilha Ardente', 'Séren, o ferreiro elfo, repara armas e armaduras. Para que ele forje uma peça nova, é preciso convencê-lo dos motivos do pedido.'],
      ['Casa Haralskin', 'Veleska Haralskin deu à loja o nome da família. Ali se encontra quase tudo para o dia a dia.'],
      ['Jardim de Gut', 'Augustinus Clifford manteve o jardim em memória da esposa. Entre as ervas medicinais que cultiva, há algumas raras.'],
      ['O Fird', 'Latélia Hugmore é a burgo-mestra. Gilmond Vern conquistou seu posto no Fird em votação. Já o assento de Eribert Galwain vem da família de Sir Gawain.'],
      ['Guarda da vila', 'Hiram Thorp veio a Pedraluna para se aposentar. Acabou no comando da guarda.'],
    ],
  },
  humma: { image: 'humma', related: ['pedraluna', 'forte-falcao-cinzento'], notes: [['Paragon', 'Grifos Audazes']] },
  skeld: { image: 'skeld', related: ['khal-guldur', 'sverdflis'], notes: [['Paragon', 'Gigantes do Trovão']] },
  'khal-guldur': { aliases: ['Khal’Gudur', 'Khal’Ghuldur'], related: ['skeld', 'sverdflis', 'skelligard'], notes: [['Pedra-Mãe', 'Thrandorin Dobra’ouro mandou cavar cada vez mais fundo em busca da pedra que, segundo ele, dera vida aos anões.']] },
  sverdflis: { related: ['skeld', 'khal-guldur'] },
  kandar: { notes: [['Paragon', 'Areias Ardentes']] },
  falandir: { notes: [['Paragon', 'Golens Furiosos']] },
}

export function mapSearchKey(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f'’`.\s-]/g, '').toLowerCase()
}

export function mapSearchRank(location: MapLocation, query: string) {
  const key = mapSearchKey(query)
  if (!key) return query.trim() ? 0 : 1
  const guide = atlas[location.id]
  const names = [location.name, ...location.pages.map(p => p.name), ...(guide?.aliases ?? [])].map(mapSearchKey)
  if (names[0] === key) return 5
  if (names.includes(key)) return 4.5
  if (names.some(n => n.startsWith(key))) return 4
  if (names.some(n => n.includes(key))) return 3
  if (guide?.notes?.some(([title]) => mapSearchKey(title).includes(key))) return 2
  const contextual = [location.type, location.description, ...(location.readings?.map(page => page.name) ?? []),
    ...(guide?.notes?.map(([, body]) => body) ?? [])]
  return contextual.some(value => mapSearchKey(value).includes(key)) ? 1 : 0
}

export function matchesMapSearch(location: MapLocation, query: string) {
  return mapSearchRank(location, query) > 0
}
