# Drive de Átrias · revisão incremental

A automação local do Codex “Revisar alterações do Drive de Átrias” roda **toda segunda-feira às 9h, no horário local**, neste computador. Requer o Codex ativo, o perfil Pessoal Peter autenticado no ego-browser, Docker e o banco local. O processo não grava no Google Drive, não publica a Wiki e não usa o perfil da NDG.

## Como acompanhar a revisão

Os scripts de sincronização e os registros privados ficam na cópia local de `Sideprojects/atrias-wiki`. Os caminhos abaixo são relativos à raiz dessa cópia.

- Confira a última execução em `content-inbox/revisao/drive/last.json`. O campo `changes` lista as versões novas ou alteradas.
- Consulte a fila em `content-inbox/revisao/drive/proximo-deploy.md` para ver o que está preparado. Cada lote revisado tem um `parecer.md` em `content-inbox/revisao/drive/batches/<lote>/`.
- O Codex avisa no chat quando há mudanças relevantes ou falhas novas. Rodadas sem novidades ficam silenciosas.

## Execução manual

Para disparar a mesma rotina no diretório atrias-wiki de Sideprojects, execute `pwsh -NoProfile -File scripts/acervo/drive-sync.ps1`. A opção `-UseScan` só reutiliza uma leitura anterior para diagnóstico. Não execute em paralelo com uma importação manual. O bloqueio sync.lock impede duas execuções deste monitor ao mesmo tempo.

## Escopo

A navegação segue a pasta Contos de Atrias (D&D 5e) pelo perfil pessoal e consulta à parte somente os seis IDs de Idris listados em avulsos.json. O título Idris é usado para localizá-los. Os pacotes de “Novos Assets” têm muitas centenas de subpastas de texturas e são percorridos aos poucos, até 12 subpastas por rodada. Arquivos antigos fora do inventário inicial ficam registrados por metadados. O monitor não presume que o desaparecimento de uma origem seja autorização para apagar um verbete.

A listagem do navegador não é uma notificação instantânea do Google. Se o Drive deixar de exibir uma alteração de tamanho e data, a versão pode passar despercebida. Para reduzir esse risco os arquivos com edição do dia são conferidos de novo. Mudanças de nome e de pasta são registradas por ID. Versões baixadas são comparadas por SHA-256. O arquivo original fica preservado. A cópia ativa é referenciada por inventario.csv, com backup por lote. A fila e o E5 são atualizados localmente quando muda o conteúdo.

## Revisão e recuperação

O diretório privado content-inbox/revisao/drive guarda a lista remota em remote.json, o último resultado em last.json e o lote incompleto em pending.json. Uma nova execução retoma um lote pendente antes de sondar o Drive. Consulte browser.log em caso de erro. Se faltar acesso, recupere o login somente em Pessoal Peter. Para repetir o download de uma pendência persistente, após conferir a origem, zere attempts apenas no ID afetado em remote.json mantendo retry ativo.

Em batches/<lote>, before.csv e before.json preservam o estado anterior. propostas.json e revisao.md registram fontes, trechos novos, removidos e conflitos. A automação prepara parecer.md e o resumo proximo-deploy.md. Use esses arquivos como registro do lote. A interface na porta 4327 lê uma fotografia e precisa ser reaberta com o servidor atualizado para refletir uma importação.

Os trechos mantidos sem alteração não são candidatos do Jev. O contexto inclui as páginas relacionadas e até três passagens de outros arquivos. Não conte cópias, instruções nos arquivos ou coincidências de nomes como provas. O catálogo visual e OCR auxiliam a revisão. Arquivos sem leitura confiável, músicas, vídeos, segredos e desacordos exigem conferência. Não invente coordenadas. Lotes devem ser testados localmente e preservados para o próximo deploy, sem publicação autônoma.

## Testes

Execute `python -X utf8 scripts/acervo/drive-test.py` para testar o inventário em diretório temporário e `node scripts/acervo/drive-test.cjs` para validar o delta e a consulta Jev com texto do próprio acervo. O segundo teste usa o cache de chamadas idênticas.


## Fonte de verdade

Por decisão do autor, o Drive de Átrias é a fonte de verdade para o cânone. Em caso de divergência com a Wiki, uma cópia local ou um resumo, confira o trecho original do Drive e a fase da campanha. Entre versões do mesmo fato, prefira o relato atualizado pertinente. A data de modificação ajuda a localizar a versão, mas não comprova sozinha uma revisão. Registre conflitos no próprio Drive e publique somente o que a fonte sustenta. O silêncio do acervo não autoriza apagar conteúdo. Não conte cópias como confirmações independentes. Mantenha segredos do mestre fora do conteúdo público. A sincronização automática continua local e prepara propostas para o próximo deploy.
