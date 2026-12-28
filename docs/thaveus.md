## Produção na Vercel

A sessão da wiki usa Better Auth e Neon. Aplique as migrações de Thaveus em db/migrations. O Vertex recebe o áudio após confirmação, com até 4 MB por arquivo, e consulta o glossário público. A identidade de produção usa THAVEUS_WIF_AUDIENCE e THAVEUS_VERTEX_PROJECT. THAVEUS_VERTEX_DRAFT_MODEL seleciona o modelo do rascunho. Configure ELEVENLABS_API_KEY e ELEVENLABS_VOICE_ID como segredos. Há 60 pedidos de conversa, transcrição, revisão ou narração por hora por conta. Reproduzir áudio salvo não consome a cota. O navegador prioriza o Fifine quando disponível.

# Thaveus na Wiki Átrias

Abra a pena no cabeçalho ou acesse /thaveus com uma conta de membro. A página de Nova Sessão também oferece esse caminho.

## Conversar ou escolher uma categoria

Escreva ou grave direto na recepção. Use **Perguntar ao Thaveus** para consultar a wiki sem criar página. O menu **Configurações** reúne modelo e voz. O modo local permite edição por comandos, sem a conversa livre.

A pesquisa usa nomes e trechos de fichas públicas e crônicas publicadas. Ela retorna uma seleção limitada de páginas, sem consultar arquivos externos. Os links mostram as páginas consultadas. A ausência de uma resposta não comprova que o fato nunca ocorreu.

Para registrar algo, escolha a sugestão ou outra categoria. No caso de uma ficha existente, confira o nome antes de acrescentar. A conversa permite discutir alterações e sinalizar possíveis repetições. Use **Montar a página** para passar à revisão ou **Preparar rascunho** para ir direto. A edição manual, os destinos e as referências ficam em seções expansíveis. A prévia de publicação permite desativar os links automáticos. Eles são gravados no texto da wiki na aprovação. As perguntas, isoladamente, não publicam conteúdo.

## Narrativa e informações de jogo

Ao preparar uma ficha individual com IA, Thaveus escreve a descrição e a história em prosa. As regras explícitas ficam em **Informações de jogo**. O quadro aparece aberto na revisão e recolhido na wiki. A leitura da narrativa não inclui as mecânicas. Confira os valores antes de aprovar. O alerta de dados ausentes compara fórmulas como 1d8 com o relato, sem validar as regras do jogo.

Em **Editar texto à mão**, use uma linha por regra, por exemplo **Dano de fogo | 2d6 por acerto**. O bloco vazio não é publicado. Rascunhos antigos sem regras podem usar **Separar narrativa e regras**. Na edição direta da wiki, esse bloco é uma seção com o título **Informações de jogo**.

## Retomar conversas

Os textos, as respostas, os pedidos de revisão, as escolhas da ficha e o rascunho são salvos por conta. Use **Salvar e sair** para voltar ao início, depois **Retomar conversa**. A prévia volta à revisão para conferir o conteúdo antes de publicar. A lista permite excluir uma conversa sem apagar leituras. O envio aprovado remove o rascunho na mesma transação da publicação. Se uma aba estiver desatualizada, salve uma cópia. Editar uma cópia não atualiza a versão da ficha pública.

Aplique a migração `20261224000000_thaveus_drafts.sql` no banco da wiki antes de usar o recurso. A tabela fica no esquema privado. Os trechos de áudio continuam separados em Minhas leituras. O teste de integração em `tests/thaveus-notebook.test.ts` exige o banco de auditoria local.

## Relatar, revisar e publicar

1. Grave no microfone em HTTPS ou localhost, ou anexe áudio de até 4 MB. Ouça a gravação e confirme a transcrição. Cada trecho é acrescentado ao texto. O limite do serviço de hospedagem pode ser menor.
2. Corrija a transcrição e escolha Preparar rascunho. Também é possível começar com texto.
3. Revise por áudio ou por escrito. A revisão recebe o texto atual, o original, a última pergunta e até oito trocas anteriores. Desfazer revisão recupera a versão anterior. Espere aparecer **Salvo · Só você** antes de fechar a aba. Gravações ainda não transcritas e operações em andamento não são recuperáveis.
4. Confira o capítulo, a data e as fichas. Para alterar apenas fichas, desmarque a publicação em Sessões. Uma citação cria um link sem editar a ficha. Um acréscimo cria um bloco com o título da crônica. Uma ficha nova usa o nome para gerar o endereço.
5. Confira o resumo e escolha Aprovar e publicar. A resposta à pergunta do escriba nunca vale como aprovação de publicação. Todo conteúdo publicado por esse caminho é público. Não inclua segredos de mestre.

## Conversar por voz

Escolha o modelo e a voz separadamente. Depois de gravar, **Transcrever e enviar** passa o texto direto ao modelo selecionado, incluindo o que já estiver no campo. **Transcrever áudio** deixa você conferir o texto primeiro. O microfone só abre quando você inicia uma gravação. Cada resposta pode ser interrompida e reproduzida novamente. Uma nova gravação interrompe a fala.

O retrato mostra quatro expressões. A escuta acompanha a gravação, o pensamento acompanha o processamento e a fala acompanha a reprodução. O desenho volta ao repouso após o término. A interface respeita a preferência do sistema por reduzir movimento.

## Configuração no servidor

Configure os nomes abaixo somente no servidor. Nunca use o prefixo NEXT_PUBLIC_ para chaves. O seletor indica quais opções foram configuradas. A disponibilidade real depende das permissões e do saldo de cada serviço.

| Serviço | Credencial | Modelo padrão | Variável para trocar o modelo |
|---|---|---|---|
| OpenAI | OPENAI_API_KEY | gpt-4o-mini | THAVEUS_OPENAI_MODEL |
| Claude | ANTHROPIC_API_KEY | claude-haiku-5-5 | THAVEUS_CLAUDE_MODEL |
| Gemini | GEMINI_API_KEY ou GOOGLE_API_KEY | gemini-3.1-flash-lite | THAVEUS_GEMINI_MODEL |

Cada pedido vai ao serviço selecionado. Ao mudar de serviço, o próximo pedido inclui o contexto da conversa. Se o serviço falhar, a aplicação mantém o texto para nova tentativa e não o encaminha automaticamente a outro provedor.

- A leitura pela ElevenLabs usa ELEVENLABS_API_KEY e ELEVENLABS_VOICE_ID. Escolha uma voz autorizada para uso na conta. A ElevenLabs é o padrão quando configurada. Uma escolha explícita, inclusive Só texto, fica salva por usuário no navegador. A leitura automática envia apenas a resposta curta. Os botões para ouvir o relato original e a crônica enviam o texto escolhido para síntese sob demanda. Textos longos são divididos em trechos de até 3.000 caracteres. O modelo é eleven_multilingual_v2. Os MP3 da ElevenLabs e os textos correspondentes ficam salvos em **Minhas leituras** por conta, inclusive antes da publicação. O áudio original do microfone não entra no arquivo. Abra a leitura e pressione Play para ouvir novamente, mesmo em outra aba. O player busca apenas o áudio salvo. A leitura de trechos alterados pode gerar novos custos. Qualquer membro autorizado a usar o escriba pode gerar custos com as chaves configuradas no servidor.
- A voz do Windows exige o servidor local em Windows, WIKI_LOCAL_LOOPBACK=1 e uma voz pt-BR instalada. A opção Navegador depende do mecanismo de leitura do dispositivo.
- Documentação dos provedores em [ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert), [Anthropic](https://platform.claude.com/docs/en/api/messages/create), [Google](https://ai.google.dev/api/generate-content) e [OpenAI](https://developers.openai.com/api/docs/quickstart).

- A autenticação e o banco seguem a configuração normal da wiki. WIKI_EDITING_ENABLED=false desliga a API do escriba.
- OPENAI_API_KEY habilita a conversa livre com gpt-4o-mini. O servidor envia o relato, as edições, as mensagens e nomes e tipos públicos relevantes para o modelo. Com a chave, o padrão para áudio é whisper-1.
- Para transcrição local, instale faster-whisper no Python do servidor e deixe o modelo previamente disponível em cache. Defina THAVEUS_WHISPER_MODEL=medium e, opcionalmente, THAVEUS_PYTHON com o caminho do executável. O processo local recebe áudio pela entrada padrão. A opção local tem prioridade e requer ambiente Node com Python e scripts/thaveus-transcribe.py disponíveis. O texto pode continuar usando a OpenAI se houver chave.
- Sem chave, a revisão local preserva o relato, sugere referências e reconhece comandos como “Troque cobre por prata”, “Acrescente uma frase”, “Remova um trecho”, “Título: A torre” e “Crie a ficha de Chave de prata”. A identificação de itens nesse modo é heurística. Sem provedor de áudio, o texto permanece disponível.

## Persistência e testes

A API /api/wiki/thaveus exige o token de membro. Apenas a ação publish com approved=true grava. As sugestões do modelo não fornecem IDs nem escolhem operações de escrita. A transação confere revisões, páginas públicas publicadas e ativas, duplicidade de capítulo e validações de fichas. Em base sem campanhas, a prévia indica a criação de Os Improváveis de Solária.

Cada capítulo recebe um registro concluído em ingestion_jobs com o mesmo UUID de session_logs, identidade do autor e IDs de referências. Os links são resolvidos na leitura conforme a visibilidade atual. Áudio, transcrição bruta e conversa não são armazenados pela aplicação. Nenhuma migração adicional é necessária com o esquema atual.

Execute npm run test:thaveus, npm run build e npm run lint. Os testes de serviços externos usam respostas simuladas.

## Vertex AI no Google Cloud

O seletor **Vertex AI · Gemini** usa o projeto definido no servidor por `THAVEUS_VERTEX_PROJECT` e credenciais padrão do aplicativo (ADC). O modelo global padrão é `gemini-3.1-flash-lite`. Para escolher outro modelo compatível com a região global, use `THAVEUS_VERTEX_MODEL`. Ative a API aiplatform.googleapis.com no projeto e conceda ao usuário de execução acesso para fazer previsões e consumir o serviço.

Em desenvolvimento, autentique a conta do projeto com `gcloud auth application-default login`. Em produção, use uma identidade de serviço vinculada à aplicação. Nunca coloque credenciais em variáveis públicas. O servidor envia a conversa para o projeto configurado e não reutiliza a chave do AI Studio. Uma falha de autenticação não reenvia o relato a outro provedor.

O consumo é faturado pelo Google Cloud. Confira o relatório por projeto e serviço. Um saldo prévio não limita a despesa.


## Configuração da voz no Windows

O iniciador local de Átrias lê a chave da ElevenLabs e o identificador da voz de `.env.thaveus.local` no diretório da wiki. O conteúdo é protegido pela conta do Windows com DPAPI e o Git ignora o arquivo. O iniciador decifra os valores em memória antes de iniciar o servidor. Não copie o arquivo para outra máquina nem o carregue com dotenv. Use `-TrocarVoz` para substituir os dois valores.


## Arquivo privado de leituras

Aplique a migração `supabase/migrations/20261223000000_thaveus_readings.sql` no banco da wiki antes de atualizar o servidor. A conexão do servidor precisa de acesso ao esquema privado. O navegador consulta as rotas autenticadas. Um capítulo publicado mostra ao autor as leituras daquela sessão. A gravação não é publicada. Descartar o rascunho não remove leituras arquivadas. O texto salvo documenta a versão ouvida e não restaura o formulário de edição.

Execute `npx tsx tests/thaveus-audio.test.ts` com DATABASE_URL apontando para a base local de testes. O teste usa um gerador simulado.

### Fidelidade das fichas com Gemini

No Gemini direto ou via Vertex AI, a elaboração e cada revisão de ficha usam três chamadas. Uma quarta pode ocorrer se faltarem citações ou persistirem alertas. Sessões usam duas chamadas. A conferência final pode repetir uma vez se restarem alertas de narrativa ou a correção for inválida (máximo de cinco chamadas para fichas e três para sessões). Nos demais provedores remotos a conferência é acionada por alertas. Se ainda houver um detalhe sinalizado como sem fonte, o texto gerado é recusado e a entrada do autor fica disponível. A conferência final compara os sentidos literais e tempos verbais na narrativa e nas notas de sessão. Cada alteração deve apontar um trecho único e uma citação existente. Não altera dados de jogo. A segunda compara a proposta com o nome, o relato e as falas recentes do jogador. Ela pode reescrever o texto e conferir as regras. Metáforas e ritmo são livres desde que expressem fatos relatados. O servidor exige trechos literais de apoio por parágrafo e os remove antes de exibir, narrar ou salvar. Se a conferência falhar, o relato fica disponível para nova tentativa. Conferir a presença dos trechos não garante que cada conclusão do modelo esteja correta. A publicação ainda depende da aprovação do jogador.

A revisão pergunta se uma imagem literária implica uma consequência que o jogador não declarou. Nas fichas, nos relatos de sessão e nas notas, alguns termos de risco também geram alertas automáticos. A conferência compara o texto com a fonte e distingue negações simples. A lista de expressões é uma proteção adicional, não uma prova de equivalência de sentido. Não substitui a leitura do autor.

### Voz literária

A orientação compartilhada `chronicleVoice` em `src/lib/thaveusPersona.ts` define o ritmo da narração de sessões e fichas. A revisão das fontes preserva as frases fiéis e só recebe a proposta e os dados da tarefa. A história é contada em terceira pessoa, com pausas por mudança de foco e transições baseadas nas relações declaradas pelo autor. A conversa mantém a primeira pessoa. Notas e regras continuam objetivas. Esse ajuste usa as chamadas já existentes.

### Exemplos de leitura do próprio Thaveus

As três amostras em `src/lib/thaveusStyle.ts` vêm da narração do Santuário de Thaveus, da abertura revisada e do encerramento da revisão 03. O arquivo identifica cada origem no projeto Contos de Átrias. A seleção é manual. Nomes, acontecimentos e objetos foram substituídos por marcadores. A wiki não lê o acervo em tempo de execução.

As amostras orientam apenas a primeira redação de cada pedido. Não entram na lista de fontes, nas buscas, na conversa de consulta nem na conferência factual final. A revisão detecta marcadores e trechos longos copiados sem apoio do autor. Essa verificação não detecta toda paráfrase. Não há nova chamada de IA.

### Thaveus como agente único

A página abre em **Configurações → Modo de escrita → Thaveus · agente único**. Cada mensagem e cada pedido de rascunho ou revisão usa uma chamada ao modelo. O arquivo `SOUL.md` na raiz da wiki é lido pelo servidor a cada pedido. Na prévia local o iniciador aponta `THAVEUS_SOUL_PATH` para o arquivo do projeto. Mantenha segredos e conteúdo privado fora dele. A conversa consulta registros públicos. As amostras de cadência não são fontes de fatos. A aprovação de publicação continua separada.

Para comparar, selecione **Fluxo anterior**. No Vertex com modelo de rascunho configurado, isso reativa as cinco etapas descritas abaixo. Clientes antigos sem o campo mode mantêm o fluxo anterior. O seletor vale até recarregar a página.

### Rascunhos em cinco etapas no Vertex AI

O iniciador local com `-VertexAI` usa `THAVEUS_VERTEX_DRAFT_MODEL=gemini-3.1-pro-preview` por padrão para fichas e sessões. A conversa continua com `THAVEUS_VERTEX_MODEL`. Fora do iniciador, defina a variável de rascunhos no servidor para ativar o fluxo. Sem ela, a wiki usa o fluxo anterior. Outros provedores continuam independentes.

1. O Arquivista organiza as afirmações e regras com referências numeradas ao relato e às correções. Uma pergunta na revisão pode terminar nesta etapa.
2. Thaveus escreve a partir dos fatos narráveis e de exemplos de estilo. As regras seguem separadas.
3. O Revisor compara a primeira versão com o relato, corrige fatos e regras e formula a pergunta ao autor. Pode repetir uma vez se a validação falhar.
4. O Editor Literário trabalha o ritmo da prosa revisada. A versão revisada serve de reserva se a edição for inválida ou introduzir alertas.
5. Uma nova chamada ao mesmo modelo compara a versão editada com os trechos do autor sem receber os pareceres anteriores. A wiki confere os índices de origem e aplica somente emendas literais sem sobreposição. Uma falha de validação impede a entrega. A checagem não garante fidelidade perfeita. Confira a prévia antes de publicar.

Em **Configurações → Consumo dos rascunhos**, confira o último pedido e o total estimado dos últimos 30 dias (até 200 pedidos por usuário, navegador e endereço). O registro local guarda métricas por etapa, sem o relato. Inclui chamadas que retornaram contagens mesmo se a revisão não terminou. Fechar a aba antes de receber os dados pode deixar o total incompleto. Voz, transcrição e conversa livre ficam de fora. As tarifas estão em `src/lib/thaveusUsage.ts`. Confira os [preços do Vertex AI](https://cloud.google.com/model-garden/pricing) e use o faturamento do Google Cloud para reconciliar créditos, descontos e impostos.


## Consumo do Thaveus no painel administrativo

Aplique db/migrations/20261228000000_thaveus_meter.sql antes de publicar. Em /admin/thaveus, use o acesso administrativo da wiki. Confira o saldo do Google Cloud e salve a conferência inicial. Repita ao renovar o benefício ou identificar consumo externo. O mês civil segue America/Sao_Paulo. THAVEUS_MONTHLY_BRL e THAVEUS_BRL_PER_USD permitem ajustar as referências iniciais. A conferência substitui esses valores no mês selecionado e recalcula os custos em reais. Se houver atraso na cobrança do Google, confira o saldo novamente após a atualização do extrato.

Cada pedido de conversa ou revisão com chamadas Vertex gera uma linha. Transcrição é uma operação separada. O histórico mostra todas as etapas, inclusive o custo conhecido de tentativas com falha. Sem metadados ou preço reconhecido, a estimativa fica parcial. A narração e outros provedores não entram no saldo Vertex. Não há importação retroativa, consulta automática ao Google, bloqueio de uso ou armazenamento de prompts e respostas pelo medidor. Se a gravação falhar, a conversa prossegue e o servidor registra o erro.

### Sincronização do faturamento

Aplique db/migrations/20261228010000_thaveus_billing.sql. Cadastre o identificador do crédito inicial na coluna privada cloud_sync.initial_credit e confira o saldo de partida no painel. Sem essa referência o sistema não soma renovações. A exportação padrão em US deve ser a única do conjunto thaveus_billing no projeto THAVEUS_VERTEX_PROJECT.

O Cloud Scheduler envia POST a /api/cron/thaveus-billing a cada seis horas com OIDC da identidade thaveus-sync e audiência igual à URL de produção. A credencial federada de produção da Vercel executa a consulta com BigQuery Job User no projeto e Data Viewer apenas no conjunto de faturamento. A leitura tem limite de 100 MiB faturáveis por consulta. A primeira carga pode demorar. Sem tabela, o sincronizador valida a conexão e preserva a estimativa local. Erros mantêm a última importação.

O BigQuery exporta custos e descontos aplicados na conta, sem saldo oficial nem valor original de cada concessão. A primeira utilização de um novo ID mensal do benefício estima um crédito pela referência em dólares e pelo câmbio da primeira utilização. A estimativa admite uma concessão por mês UTC. O cálculo parte da última conferência, desconta o benefício aplicado nas horas posteriores e soma os débitos locais das horas ainda sem cobertura. Uma hora parcial na conferência usa a estimativa local. Custos externos, atrasos, correções, câmbio, mais de uma concessão no mês, expiração e créditos sem uso podem gerar diferenças. Confira o saldo no Google nessas situações. Os custos por jogador continuam estimados a partir dos tokens. O faturamento da conta não identifica jogadores.
