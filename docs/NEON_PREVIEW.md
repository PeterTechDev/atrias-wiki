# Contas e mídia no Neon

Use uma branch de banco isolada para o preview. Confira o destino da conexão
antes de executar testes com gravação. O preview configurado na Vercel usa
a branch Git `codex/neon-preview`. Outros ambientes precisam de configuração própria.

- `DATABASE_URL` aponta para a branch com conteúdo, `wiki_profiles` e as tabelas
  `wiki_auth_*` do Better Auth. Use o esquema de `src/lib/wikiAccountOptions.ts`.
- `BETTER_AUTH_URL` precisa ser a origem HTTPS estável do ambiente. Defina um
  `BETTER_AUTH_SECRET` privado e diferente em cada ambiente.
- `NEXT_PUBLIC_WIKI_MEDIA_URL` aponta para o endpoint da mesma branch, sem barra
  final. Os buckets públicos são `avatars` e `wiki-media`.
- Configure `NEON_STORAGE_REGION`, `NEON_STORAGE_KEY_ID` e `NEON_STORAGE_SECRET`
  somente no servidor, com acesso limitado ao armazenamento desse ambiente.

A aplicação usa Better Auth para todas as contas. A senha de contas importadas
continua compatível com bcrypt. A troca de senha grava o formato atual.
O perfil público e as permissões de mestre ficam em tabelas separadas.

Rode `npm run test:header-session`, `npm run test:wiki-session`,
`npm run test:wiki-favorites` e `npm run test:wiki-spoilers`.
No preview, teste cadastro, envio de foto, troca de senha, saída e novo login.
Confira também favoritos e o Arquivo do Mestre com e sem permissão.
