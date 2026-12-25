# Átrias Wiki

A Wikipedia-style wiki for the Átrias RPG universe, built as a surprise gift for the DM who created this world.

## Lint local

Use `npm run lint:local` para repetir o lint durante a edição. O ESLint compara o
conteúdo dos arquivos com o cache em `node_modules/.cache/atrias-eslint/`.
A primeira execução preenche o cache. Após atualizar plugins ou alterar dependências
entre módulos, rode `npm run lint` para conferir tudo sem cache.

## Contas da mesa

Em `/login`, membros podem criar uma conta com nome, sobrenome, nome público, email,
senha e avatar padrão. O acesso é imediato, sem confirmação de email, por decisão do
responsável pela mesa. Após entrar, é possível editar o perfil e enviar uma foto de até 2 MB.
O menu superior mostra o perfil e permite sair. Recuperação de senha por email depende
da futura configuração de SMTP.

Supabase Auth gerencia as contas; `public.profiles` expõe apenas a identidade pública.
As migrações e políticas de isolamento dos uploads estão em `supabase/`.
Execute `npx supabase db query --linked -f supabase/tests/profiles.sql` para verificar as políticas.
`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` podem substituir
os valores públicos do projeto no build. Nunca exponha credenciais administrativas.

O conteúdo existente continua no PostgreSQL/Drizzle. O login de membros não concede
acesso ao painel administrativo, que mantém sua autenticação atual. Atribuição automática
do último editor é registrada pelas rotas `/api/wiki/entities` e aparece nas páginas públicas.
O teste da confirmação de senha do cadastro é `npm run test:signup-password`.

### Testes locais rápidos

Na raiz do projeto, após instalar as dependências, execute `node --import tsx tests/smoke.mjs`.
O comando roda 14 testes síncronos no mesmo processo e para na primeira falha.
Inclui validações de personagens, lugares, dados, cadastro, mapas e edição da wiki.
Mantenha testes com banco, navegador, mocks globais ou operações assíncronas em
processos separados. Os comandos individuais continuam disponíveis.


### Edição por membros

Antes do rollout, aplique `supabase/migrations/20260908083000_wiki_entity_editing.sql` no
banco que contém `entities`. A migration converte os timestamps sem fuso legados assumindo
UTC, adiciona `updated_by`, `updated_by_source` e `revision`, e não cria FK para Supabase.

As páginas `/wiki/{collection}/new` e `/wiki/{collection}/{slug}/edit` exigem uma sessão
Supabase não anônima. A API valida o bearer token no servidor, usa revisão otimista e preserva
chaves desconhecidas de `data`. `WIKI_EDITING_ENABLED=false` bloqueia POST/PATCH com 503,
mantendo a leitura pública; o valor padrão permite testar a funcionalidade antes do rollout.

O check local da preservação de dados é `npm run test:wiki`. Para uma publicação com runtime
Next.js, configure `DATABASE_URL`, as variáveis públicas do Supabase e execute `npm run lint`
e `npm run build` no preview antes de habilitar a escrita.

Personagens têm uma coleção ordenada de até 50 imagens e vídeos em **Editar página →
Imagens e vídeos**. A primeira mídia abre o perfil; legenda, crédito, texto alternativo,
capa de vídeo e legendas VTT são opcionais. Use URLs de arquivos (MP4/WebM para vídeo)
ou caminhos locais, não páginas do YouTube. Os arquivos devem estar hospedados previamente;
este editor não faz upload. A coleção usa `data.media`, sem migration, e mantém compatibilidade
com a imagem antiga até ser editada. Uma coleção vazia remove a mídia da página de detalhe.
Execute `npm run test:character-media` para verificar validação e compatibilidade.

### Lugares e Solária

Lugares têm apresentação, ficha opcional, seções ordenadas, pessoas e duas galerias:
fotos/ilustrações e mapas locais. Campos vazios são omitidos. Pessoas podem existir
sem página e receber um vínculo depois; personagens vinculados mostram o caminho
de volta ao lugar. O ponto no mapa de Átrias é opcional e permite navegação nos dois
sentidos, inclusive quando mais de uma página compartilha o mesmo ponto.

Na criação e edição de lugares, membros autenticados podem enviar JPG, PNG e WebP
de até 5 MB. Aplique `supabase/migrations/20260911002801_wiki_media_uploads.sql`
no projeto de Auth/Storage antes do rollout. O bucket `wiki-media` é público; somente
contas não anônimas podem inserir arquivos na própria pasta. Arquivos são imutáveis;
remover uma mídia da página não exclui o arquivo compartilhado. URLs continuam aceitas.
Verifique as políticas com `supabase/tests/wiki-media.sql` no SQL Editor do Supabase.

`npx tsx scripts/seed-solaria.ts` mostra as alterações; `--apply` cadastra os oito NPCs
da referência e organiza Solária no banco de conteúdo, preservando registros existentes.
Os retratos e a paisagem estão em `public/images/` e precisam acompanhar a publicação.
Execute `npm run test:places` para validação/compatibilidade. O check de navegador
`tests/places.browser.mjs` exporta `checkPlaces(page)` para Playwright: usa o admin
local, cria um lugar temporário, verifica edição/vínculos/remoção e o exclui ao terminar.

O arquivamento de páginas usa `supabase/migrations/20260908090000_wiki_entity_archiving.sql`.
Membros podem arquivar páginas pelo detalhe e excluir uma ou várias páginas em `/wiki/archived`.
O check local de validação dos lotes é `npm run test:wiki-archiving`. A busca consulta o banco
dinamicamente e páginas arquivadas permanecem invisíveis para visitantes.

### Favoritos

Antes do rollout, aplique `supabase/migrations/20260908150000_entity_favorites.sql` no banco
que contém `entities`. Ela cria favoritos isolados por usuário e remove referências ao excluir a
página. RLS bloqueia acesso direto pela Data API; as APIs usam a conexão de servidor proprietária da tabela (ou com BYPASSRLS). Reaplique a migration se a versão sem RLS já foi instalada.

Execute `npm run test:wiki-favorites` com `DATABASE_URL` em `.env.local`: o teste usa tabelas temporárias e rollback para verificar isolamento, idempotência, integridade, arquivamento e configuração de RLS, sem alterar dados persistidos.

### Spoilers e permissão de mestre

Aplique `supabase/migrations/20260908165107_wiki_dm_spoilers.sql` no banco de conteúdo
(`DATABASE_URL`) antes de publicar. A conexão do servidor precisa ser proprietária das
tabelas ou ter BYPASSRLS; acesso direto pela Data API fica bloqueado.
`npm run db:push` não substitui as políticas da migration.

Em `/admin/users`, o administrador autenticado por `ADMIN_SECRET` concede ou remove DM.
Um DM entra com sua conta normal e marca **Spoiler / Restrito ao DM** no formulário de
criação/edição. Desmarcar libera o post. A edição continua colaborativa entre membros;
DM não concede acesso ao painel administrativo. O próprio perfil não altera permissões.

A sessão é validada no servidor e a permissão é consultada no banco a cada requisição.
Posts restritos são filtrados de detalhes, listas, busca, grafo, favoritos e arquivados.
Respostas não usam cache compartilhado; a exportação de índice JSON estático foi removida.
Não coloque segredos em arquivos de `public/`, URLs externas ou no texto de outros posts
públicos: a classificação protege o registro, não revoga cópias ou arquivos já públicos.

Execute `npm run test:wiki-spoilers`: usa tabelas temporárias e rollback, sem alterar os
posts nem as permissões existentes.

## Tech Stack

- **Frontend**: Next.js 16 (App Router)
- **Database**: PostgreSQL + pgvector
- **ORM**: Drizzle ORM
- **Styling**: Tailwind CSS
- **Deployment**: Vercel

### Verificação de tipos no Vercel

O comando `node scripts/build-vercel.mjs` gera os tipos das rotas e executa
`tsc --noEmit` e `next build` em paralelo. A mensagem do Next sobre pular
a verificação vale só para o processo de compilação. Os dois processos
precisam passar para publicar. Não defina `ATRIAS_PARALLEL_TSC` no projeto.

O comando local `npm run build` mantém a verificação integrada do Next.
Ao mudar os caminhos de `include` ou `exclude` no `tsconfig.json`, confira
também a configuração temporária em `scripts/build-vercel.mjs`.

### Deploys sem alterações na aplicação

O Vercel pode cancelar o build se, desde o último deploy bem-sucedido da
mesma branch, só mudaram documentos listados em `scripts/ignore-build.mjs`, Markdown em
docs/, `opencode.json`, `tests/smoke.mjs` ou
`scripts/wait-for-vercel.mjs`. Nesse caso não há nova URL para validar.
O GitHub pode indicar sucesso com a descrição `Canceled by Ignored Build Step`.
Confira o log do deploy antes de interpretar o resultado do script de espera. O primeiro deploy da branch sempre executa o build.
Para aplicar mudanças externas, como variáveis de ambiente, use Redeploy
no painel do Vercel e desative a verificação de build ignorado.

### Waiting for Vercel

After pushing, run `node scripts/wait-for-vercel.mjs` with GitHub CLI signed in.
It checks the Vercel commit status for local HEAD immediately, then every five
seconds for up to two minutes. Pass a commit SHA to check a different pushed
revision, for example `node scripts/wait-for-vercel.mjs 55c1965`.
Only a successful Vercel status exits with zero. A timeout means the result is
unknown. The helper does not deploy anything or verify the live URL.

### Focused OpenCode questions

For a small question about known source or test files, try
`opencode run --agent focused "Inspect src/lib/signupPassword.ts. Is comparison exact?"`

This optional agent exposes only file reads under `src/` and `tests/`.
It inherits your model. Use the normal agent for discovery, changes, or test
execution. Check the cited lines before relying on an answer.

## Getting Started

### Prerequisites

- Node.js 22+
- Docker & Docker Compose
- npm/yarn/pnpm

### 1. Clone and Install

```bash
git clone https://github.com/PeterTechDev/atrias-wiki.git
cd atrias-wiki
npm install
```

### 2. Start the Database

```bash
docker compose up -d
```

This starts PostgreSQL with the pgvector extension on port 5432.

### 3. Set Up Environment

Create a `.env.local` file:

```env
DATABASE_URL=postgres://atrias:atrias_dev@localhost:5432/atrias_wiki
```

### 4. Initialize Database Schema

```bash
npm run db:push
```

### 5. Seed the Database

```bash
npm run db:seed
```

This imports all entities from `import-output/entities.json`.

### 6. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the wiki.

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run db:push` | Push schema changes to database |
| `npm run db:studio` | Open Drizzle Studio (database GUI) |
| `npm run db:seed` | Seed database from entities.json |
| `npm run test:wiki-favorites` | Verify favorites isolation, idempotence and cascade |
| `npm run test:wiki-spoilers` | Verify DM access and spoiler restrictions |

## Adding Entity Images

1. Add image to `public/images/<type>/` (e.g., `public/images/characters/akdai.jpg`)

2. Update the entity in Drizzle Studio:
   ```bash
   npm run db:studio
   ```
   Set the `image` field to `/images/characters/akdai.jpg`

3. A busca consulta o banco em cada requisição; não há índice público para regenerar.

## Project Structure

```
atrias-wiki/
├── src/
│   ├── app/                 # Next.js App Router pages
│   │   ├── characters/      # Character list & detail pages
│   │   ├── places/          # Places list & detail pages
│   │   ├── factions/        # Factions list & detail pages
│   │   ├── items/           # Items list & detail pages
│   │   ├── lore/            # Lore list & detail pages
│   │   ├── monsters/        # Monsters/Bestiary pages
│   │   ├── sessions/        # Session logs
│   │   └── search/          # Client-side search
│   ├── db/
│   │   ├── index.ts         # Database client
│   │   ├── schema.ts        # Drizzle table definitions
│   │   └── queries/         # Query functions
│   └── types/
│       └── entities.ts      # TypeScript type definitions
├── scripts/
│   ├── seed-database.ts     # Database seeding script
├── public/
│   ├── images/              # Entity images
├── docker/
│   └── init/                # PostgreSQL init scripts
├── docker-compose.yml       # PostgreSQL + pgvector
├── drizzle.config.ts        # Drizzle ORM configuration
└── docs/
    └── AI_FIRST_ARCHITECTURE.md
```

## Database Schema

The wiki uses 4 main tables:

- **entities**: All wiki content (characters, places, factions, items, lore, monsters, sessions)
- **entity_relations**: Connections between entities
- **knowledge_chunks**: Reference content for future RAG
- **ingestion_jobs**: Pipeline tracking for AI processing

See `src/db/schema.ts` for full schema details.

## Features

- **176+ entities** extracted from DM's documents
- **Search** with server-side visibility filtering
- **Entity type icons** from game-icons with custom image support
- **Dark fantasy theme** inspired by Baldur's Gate / Elden Ring
- **Mobile responsive** design
- **3D dice table** at `/dice`: d4–d20 pools (up to 24 dice), signed modifiers, physical collisions, adjustable throw strength, White Flame/Obsidian dice and Sanctuary/Tavern surfaces. The last 100 rolls and up to 30 favorites stay in this browser; no login is required. Optional sound and an opt-in, sensitivity-adjustable mobile motion gesture are available (HTTPS and sensor permission required). Run `npm run test:dice` for notation, saved-data validation, sensor math and physical face checks. The motion gesture still needs testing on physical iOS/Android devices.

## Documentation

- [PLANNING.md](./PLANNING.md) - Project planning and roadmap
- [AI_FIRST_ARCHITECTURE.md](./docs/AI_FIRST_ARCHITECTURE.md) - AI-first architecture design

## License

Private project - All rights reserved.

### Cache de compilação

O Next.js reutiliza o cache de disco experimental do Turbopack em builds sucessivos.
Para investigar divergências, compare com um redeploy sem cache no Vercel.
A verificação de tipos continua ativa em cada build.
