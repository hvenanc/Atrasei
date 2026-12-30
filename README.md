# Atrasei

Sistema da coordenação escolar para cadastrar turmas e alunos, registrar chegadas em atraso e imprimir relatórios por período, turma e aluno.

## Executar localmente

Use Node.js 24 e execute `npm ci` para instalar as dependências. Configure as variáveis de ambiente descritas em `.env.example` no arquivo local `.env`. Inicie com `npm run dev`.

O acesso usa Firebase Authentication apenas com e-mail e senha e os registros ficam no Firestore. O painel requer um perfil administrativo ativo. Ao criar uma conta nova, conclua o cadastro da escola.

## Verificar e compilar

Para provisionamento e testes de integração, instale também as dependências administrativas com `npm ci --prefix functions`.

Execute `npm test` para os testes unitários e `npm run build` para gerar a versão de produção em `dist/`. Use `npm run preview` para conferir essa versão.

## Configuração Firebase

A configuração local copiada do Monitor de Saídas aponta para o mesmo projeto Firebase. Para manter dados, autenticação e regras independentes, configure um projeto Firebase próprio no arquivo `.env`, habilite o provedor de e-mail e senha e crie o Firestore. Se publicar, selecione explicitamente o projeto de destino na CLI do Firebase.

## Importar turmas

Em **Turmas → Importar turmas**, cole um nome por linha e escolha turno e ano comuns ao lote, ou envie um CSV com as colunas `nome`, `turno` e `ano`. O botão **Baixar modelo CSV** gera um exemplo. São aceitos até 100 turmas por lote e arquivos de até 256 KB em UTF-8 ou Windows-1252, com vírgula, ponto e vírgula ou tabulação.

Revise a prévia antes de confirmar. Linhas inválidas bloqueiam a importação. Turmas com o mesmo nome, turno e ano, inclusive arquivadas ou excluídas, são ignoradas. A gravação do lote é atômica e restrita à coordenação administrativa da escola.

## Importar alunos em lote

Em **Turmas → Importar alunos em lote**, escolha a turma de destino e cole um nome por linha (até 200 alunos). Também é possível enviar CSV com a coluna `nome` usando o modelo disponível. A prévia informa alunos novos, repetidos e inválidos. Corrija os inválidos antes de confirmar; nomes já cadastrados na turma, inclusive arquivados, serão ignorados. A lista é limpa após a confirmação e a turma permanece selecionada para o próximo lote.

## Saídas e comprovantes térmicos

Em **Saídas**, selecione turma e aluno e informe data, hora e motivo da saída fora do horário regular. O sistema não possui uma grade de horários; esse enquadramento é informado pela coordenação. Os registros ficam na coleção `departures`, separados das saídas temporárias de sala.

Depois de registrar uma chegada ou saída, use **Imprimir** na linha do registro. Acima da tabela, selecione papel de **58 mm** ou **80 mm** e configure a mesma largura no driver da impressora, sem cabeçalhos e rodapés do navegador. O comprovante contém escola, estudante, turma, data e hora, motivo do atraso ou da saída, responsável pelo registro e identificador.

Em **Relatórios**, filtre chegadas, saídas ou ambas; a impressão do relatório e o download de texto respeitam os filtros. Para disponibilizar a funcionalidade em produção, publique também o arquivo `firestore.rules` atualizado no projeto de destino. Testes de integração: `npm run test:integration`.

Em **Relatórios → Baixar Excel**, gere um arquivo `.xlsx` com os mesmos filtros e a mesma ordenação da tela. Se houver mais páginas, carregue os registros restantes para habilitar o download. A aba **Movimentações** contém a tabela `Movimentacoes` com os registros, seus respectivos IDs e horários de Brasília (`America/Sao_Paulo`) no formato `DD/MM/AAAA HH:mm:ss`. A aba **Emissão** identifica a escola, o responsável e os filtros aplicados. As duas abas são protegidas contra edição e os filtros da tabela permanecem disponíveis. Para armazenar o relatório no OneDrive, envie o arquivo baixado à pasta desejada.

## Aparência

Use o botão de tema no topo ou na tela de login para alternar entre modo claro e escuro. A preferência é salva neste navegador; sem uma escolha salva, o aplicativo acompanha o tema do sistema. Os relatórios impressos permanecem em fundo branco.

## Publicação e serviços antigos

A integração com Google Drive foi removida. O aplicativo mantém a impressão e reimpressão de comprovantes; o envio e download de anexos não estão disponíveis.

Se uma versão anterior já foi publicada, a remoção local não desativa a função remota. No projeto Firebase de destino, remova a função antiga com `npx firebase functions:delete driveAction --region southamerica-east1 --project SEU_PROJECT_ID`. Remova também as variáveis `VITE_DRIVE_CLIENT_ID`, `DRIVE_CLIENT_ID` e `DRIVE_ALLOWED_ORIGINS`, os segredos `DRIVE_CLIENT_SECRET` e `DRIVE_TOKEN_ENCRYPTION_KEY` e revogue a autorização OAuth da integração na conta Google. Os arquivos já armazenados e os dados remotos não são apagados pela atualização.

### Política de autenticação

No Firebase Console, habilite apenas **Authentication → Sign-in method → E-mail/senha** (desative Google e outros provedores, incluindo link por e-mail). Em **Authentication → Settings → Password policy**, selecione **Require**, mínimo **8 caracteres**, **letra maiúscula**, **número** e **caractere não alfanumérico**. Essa configuração é necessária também para a redefinição de senha enviada pelo Firebase; regras do Firestore não recebem nem validam senhas.

O cadastro valida os requisitos e a confirmação da senha. O login preserva acesso a senhas antigas; use a recuperação de senha para atualizá-las. Contas que usavam Google devem redefinir a senha e entrar novamente com e-mail/senha. As regras e a função exigem sessões autenticadas pelo provedor `password`, mantendo o isolamento por escola, perfil ativo e permissões de turma.

Publique as alterações com `npx firebase deploy --only firestore:rules --project SEU_PROJECT_ID` e publique o frontend atualizado. A alteração dos arquivos locais não modifica a política nem as regras do projeto remoto.

Datas e horas usam `DD/MM/AAAA HH:mm`, em formato de 24 horas, no fuso `America/Recife` (horário de Brasília, UTC−3), inclusive em filtros e comprovantes, com a exceção do Excel descrita acima. O armazenamento mantém timestamps e chaves ISO para ordenação.

## Participantes e convites no app

A página **Participantes** aparece para o primeiro usuário da escola (`schools/{id}.ownerId`). Ele informa o e-mail da pessoa convidada e pode cancelar convites e desativar ou reativar participantes. Os convidados recebem acesso administrativo às turmas, alunos, chegadas, saídas e relatórios; somente o responsável gerencia a equipe. Desativar o acesso preserva os registros históricos.

Após entrar com o e-mail convidado, confirme o endereço pelo link de verificação e clique em **Já verifiquei meu e-mail**. Convites aparecem em tempo real, expiram em sete dias e podem ser aceitos por quem já pertence a outra escola. Use **Escola ativa** para alternar entre vínculos ativos. O aceite e a criação do perfil administrativo são gravados juntos. O convite é entregue no aplicativo.

Para publicar no Spark, execute `npx firebase deploy --only firestore:rules,firestore:indexes --project SEU_PROJECT_ID` e publique o frontend atualizado. Se uma versão antiga da Cloud Function `participantAction` estiver publicada, retire-a de serviço antes de ativar o novo fluxo: a implementação antiga usa privilégios administrativos e ignora as regras do Firestore.

### Ativação da integridade dos registros

Publique primeiro as regras e índices do Firestore. As novas regras suspendem a criação de movimentações e as gravações de frequência nas escolas antigas até a conclusão da indexação. Com credenciais administrativas, execute para cada escola:

```sh
node scripts/index-records.mjs PROJECT_ID SCHOOL_ID
node scripts/index-records.mjs PROJECT_ID SCHOOL_ID --apply
```

A primeira execução confere as identidades lógicas. A segunda vincula as identidades aos documentos originais, preserva referências e só libera a escola ao terminar. Se houver documentos conflitantes, a ferramenta informa os IDs para revisão pela escola. Uma execução interrompida pode ser repetida. Publique o frontend atualizado na mesma janela de manutenção. Novas escolas inicializam o índice no cadastro.

As alterações e remoções de frequência exigem o campo `justification` e gravam o histórico em `attendanceRecords/{id}/audit`. Chegadas, saídas antecipadas e novas chamadas compartilham um limite de 120 criações por minuto por operador e escola. A coordenação pode consultar `schools/{school}/creationRates` com filtro `count >= 100` para identificar operadores próximos do limite; cada documento representa a janela mais recente do operador. A política ampliada de conteúdo é publicada em modo de relatório para observação das violações no console do navegador.
