# Preview de contas no Neon

A branch Git codex/neon-preview parte da revisão de Favoritos. A troca de provedor é explícita por build. Sem NEXT_PUBLIC_WIKI_PROVIDER=neon, a wiki continua usando o Supabase. O preview exige uma branch de banco isolada e não deve apontar para produção.

## Preparação

1. Criar uma branch filha do projeto atrias-wiki no Neon. Conferir que ela tem um endpoint próprio. Ativar Managed Better Auth por email e senha na filha, com acesso imediato, e registrar a origem HTTPS do preview.
2. Criar os buckets avatars e wiki-media na filha, com leitura pública como no acervo original. Provisionar uma credencial de armazenamento com leitura e escrita limitada à branch.
3. Manter os backups fora da árvore do Git. Em uma pasta privada com db.gz e storage.zip, executar `python scripts/neon-export-preview.py PASTA`. Apenas nomes públicos, IDs, avatares e arquivos públicos vão para a subpasta preview. O script não executa SQL do backup.
4. Na raiz da wiki, com as variáveis da filha (DATABASE_URL, NEON_BRANCH_ID, AWS_ENDPOINT_URL_S3, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY), executar `node scripts/neon-import-preview.mjs PASTA/preview`. A importação compara o identificador do banco com o do endpoint, verifica cada imagem e só então grava perfis e referências em transação.
5. Na Vercel, limitar as variáveis ao ambiente Preview e à branch Git específica. Definir DATABASE_URL da filha, NEXT_PUBLIC_WIKI_PROVIDER=neon, NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET aleatório exclusivo, NEXT_PUBLIC_WIKI_MEDIA_URL (endpoint S3 sem barra final), NEON_STORAGE_REGION, NEON_STORAGE_KEY_ID e NEON_STORAGE_SECRET. Gerar um novo build.

## Critérios de revisão

- Em desktop e celular, cadastrar conta de teste, conferir redirecionamento depois do login, editar o nome, enviar avatar, sair e entrar novamente.
- Validar os links de mídia, o nome do último editor e as operações de Favoritos. Conferir o isolamento entre contas e o acesso de membro sem privilégios de mestre.
- Verificar uploads e leitura de imagens pelo navegador. A assinatura para envio direto expira em dois minutos.
- Conferir a transferência mensal e o uso de computação no painel.

A cópia pública dos perfis preserva a autoria, sem habilitar o login das contas antigas. Um cadastro novo recebe outro UUID e não herda privilégios nem favoritos por coincidência de email. Antes de qualquer corte de produção, é preciso validar o vínculo de cada conta migrada com seu UUID original, testar a recuperação de acesso e planejar a reconciliação das alterações recentes. Não promover o banco de teste.

Para remover o experimento, remover as variáveis específicas da branch na Vercel e refazer o build. Isso restaura a configuração anterior, sem reativar um Supabase pausado.
