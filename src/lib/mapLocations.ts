export type LocationCategory = 'local' | 'reino'

export const mapLocations = [
  // Key locations (Solária region)
  { name: 'Abrigo de Solária', coords: [2426, 4851], type: 'Vila', link: '/places/abrigo-de-solaria', description: 'Uma vila acolhedora nas Colinas do Serpeio', category: 'local' as LocationCategory },
  { name: 'Vigília de Akos', coords: [2812, 4630], type: 'Entreposto', link: '/places/vigilia-de-akos', description: 'A mata esconde as muralhas de madeira da Vigília. Foi ali, no coração da Mortalha, que o cavaleiro Akos fundou o entreposto para proteger quem atravessa a floresta.', category: 'local' as LocationCategory },
  { name: 'Pengram', coords: [2334, 5008], type: 'Cidade', link: null, description: 'Cidade ao sul, além das Colinas do Serpeio', category: 'local' as LocationCategory },
  { name: 'A Mortalha', coords: [2768, 4689], type: 'Floresta', link: '/places/mortalha', description: 'Floresta da Mortalha Negra — densa e cheia de mistérios', category: 'local' as LocationCategory },
  { name: 'Portão do Vale', coords: [2899, 4930], type: 'Fortaleza', link: null, description: 'Passagem fortificada ao sul da Mortalha', category: 'local' as LocationCategory },
  { name: 'Forte da Aliança', coords: [2686, 5048], type: 'Fortaleza', link: null, description: 'Forte estratégico, guardião das rotas comerciais', category: 'local' as LocationCategory },
  { name: 'Valtriunfo', coords: [2470, 4578], type: 'Cidade', link: null, description: 'Cidade ao norte, próxima à Grande Fonte de Aurun', category: 'local' as LocationCategory },
  // Centers of the symbols (or the ice field label) on public/world-map.jpg, 8192 × 7842.
  { name: 'Pedraluna', coords: [2465, 3382], type: 'Vila', link: '/places/pedraluna', description: 'Quem segue a estrada junto ao rio Gawain encontra Pedraluna à beira do lago. Entre as casas, os moradores guardaram espaço para árvores de sombra larga e arbustos carregados de fruta.', category: 'local' as LocationCategory },
  { name: "Khal'Guldur", coords: [3915, 1344], type: 'Salões anões', link: '/places/khal-guldur', description: 'O martelar das forjas se ouvia por todo o norte de Skeld. Daí o nome de Salões do Trovão. Quando Nidhogg despertou nas profundezas, os sobreviventes selaram as passagens de seu antigo lar.', category: 'local' as LocationCategory },
  { name: 'Sverdflis', coords: [3686, 1548], type: 'Campo de batalha', link: '/places/sverdflis', description: 'Dizem que o último golpe de Thrandorin partiu o gelo. Das águas de Skeld o rei saiu com o machado quebrado numa mão e a cabeça de Ner’drul na outra. Aquele trecho de gelo ganhou o nome de Sverdflis, a Lâmina Partida.', category: 'local' as LocationCategory },
  // Reinos (kingdoms/major regions)
  { name: 'Skeld', coords: [4370, 1781], type: 'Reino', link: '/places/skeld', description: 'Os anões de Skeld perderam seus salões, mas levaram consigo o ofício da forja. Na Grande Ilha, os artesãos se reuniram outra vez em torno de uma guilda de mercadores.', category: 'reino' as LocationCategory },
  { name: 'Skelligard', coords: [2817, 1495], type: 'Reino', link: null, description: 'Região gelada ao noroeste', category: 'reino' as LocationCategory },
  { name: 'Norbria', coords: [2359, 2824], type: 'Reino', link: '/places/norbria', description: 'Reino central', category: 'reino' as LocationCategory },
  { name: 'Humma', coords: [2786, 3263], type: 'Reino', link: '/places/humma', description: 'Pedraluna já foi um burgo de Humma. As muralhas da vila se foram, mas Latélia Hugmore ainda guarda o título de burgo-mestra.', category: 'reino' as LocationCategory },
  { name: 'Elendel', coords: [1723, 3642], type: 'Reino', link: '/places/elendel', description: 'Depois da Ruptura, grande parte dos Eldaren se estabeleceu em Elendel. Nas cidades da fronteira, muitos meio-elfos também fizeram sua casa.', category: 'reino' as LocationCategory },
  { name: 'Nerania', coords: [2554, 3865], type: 'Reino', link: null, description: 'Região central', category: 'reino' as LocationCategory },
  { name: 'Falandir', coords: [1724, 5003], type: 'Reino', link: '/places/falandir', description: 'Numa aldeia da fronteira de Falandir, a chuva apagou uma pira. Da madeira que ainda há pouco era brasa nasceu um broto. E o vento juntou as cinzas na forma de um homem.', category: 'reino' as LocationCategory },
  { name: 'Zarkovia', coords: [2481, 5447], type: 'Reino', link: null, description: 'Reino ao sul', category: 'reino' as LocationCategory },
  { name: 'Ardanore', coords: [2588, 6211], type: 'Reino', link: null, description: 'Reino ao extremo sul', category: 'reino' as LocationCategory },
  { name: 'Zaoh', coords: [4396, 5923], type: 'Reino', link: null, description: 'Reino ao sudeste', category: 'reino' as LocationCategory },
  { name: 'Raruna', coords: [4845, 5176], type: 'Reino', link: null, description: 'Reino a leste', category: 'reino' as LocationCategory },
  { name: 'Kandar', coords: [6302, 5104], type: 'Reino', link: '/places/kandar', description: 'Entre as areias de Kandar, o Ancestral do Saber conduziu os homens a umas ruínas. Os que saíram de lá traziam consigo o conhecimento da magia arcana.', category: 'reino' as LocationCategory },
].map(location => ({ ...location, id: location.link?.split('/').pop() || location.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-') }))

export function getPlaceMarker(data: { mapMarker?: string | null }, slug: string) {
  return mapLocations.find(location => data.mapMarker === undefined ? location.link === `/places/${slug}` : location.id === data.mapMarker)
}

export type MapLocation = typeof mapLocations[number] & {
  pages: { name: string; slug: string }[]
  readings?: { name: string; href: string }[]
}

// Internal landmarks share the settlement marker. The village plans do not
// provide world coordinates for separate buildings.
type AtlasEntry = { image?: string; notes?: [string, string][]; related?: string[] }
export const atlas: Partial<Record<string, AtlasEntry>> = {
  'vigilia-de-akos': {
    image: 'akos',
    related: ['mortalha'],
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
  humma: { image: 'humma', related: ['pedraluna'], notes: [['Paragon', 'Grifos Audazes']] },
  skeld: { image: 'skeld', related: ['khal-guldur', 'sverdflis'], notes: [['Paragon', 'Gigantes do Trovão']] },
  'khal-guldur': { related: ['skeld', 'sverdflis'], notes: [['Pedra-Mãe', 'Thrandorin Dobra’ouro mandou cavar cada vez mais fundo em busca da pedra que, segundo ele, dera vida aos anões.']] },
  sverdflis: { related: ['skeld', 'khal-guldur'] },
  kandar: { notes: [['Paragon', 'Areias Ardentes']] },
  falandir: { notes: [['Paragon', 'Golens Furiosos']] },
}

export function mapSearchKey(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f'’\s-]/g, '').toLowerCase()
}

export function matchesMapSearch(location: MapLocation, query: string) {
  return [location.name, location.type, location.description, ...location.pages.map(p => p.name),
    ...(location.readings?.map(page => page.name) ?? []),
    ...(atlas[location.id]?.notes?.flat() ?? [])]
    .some(value => mapSearchKey(value).includes(mapSearchKey(query)))
}


