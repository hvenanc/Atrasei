# Publicar o Atrasei na Vercel

O aplicativo é um site estático React/Vite. A Vercel hospeda a interface; Authentication e Firestore continuam no Firebase. As regras Firestore são publicadas separadamente pela CLI Firebase.

## Importar o projeto

1. Envie o código ao seu repositório e importe-o em **Vercel → Add New → Project**. Se usar a CLI Vercel, execute `npx vercel` na raiz do projeto e siga a vinculação da sua conta.
2. Use a raiz deste projeto como Root Directory.
3. A configuração `vercel.json` define Vite, instalação com `npm ci`, build com `npm run build` e saída em `dist`. Use Node.js 24.
4. Em **Settings → Environment Variables**, cadastre as variáveis abaixo nos ambientes de destino, usando os valores do seu projeto Firebase:

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_AUTH_DOMAIN
VITE_USE_EMULATORS=false
```

No painel da Vercel, classifique essas variáveis como **Config**, mantendo seus nomes com `VITE_`. O alerta “Remove the public framework prefix…” aparece ao marcar como Secret um valor destinado ao navegador. Não remova o prefixo: o Vite precisa dele para disponibilizar a configuração Web ao SDK Firebase.

Essas variáveis identificam o aplicativo Firebase; não são credenciais administrativas. A API key usada no navegador deve estar restrita às APIs Firebase no Google Cloud. Chaves privadas, tokens administrativos e credenciais de outros serviços permanecem secretos e nunca devem usar `VITE_`.

Para corrigir um cadastro existente: **Project → Settings → Environment Variables → editar a variável → tipo Config → salvar**. Confira Production/Preview conforme o ambiente usado e faça um novo deployment. Essa classificação é feita no painel da Vercel; `vercel.json` não redefine o tipo das variáveis já cadastradas.

Referências: [Firebase API keys](https://firebase.google.com/docs/projects/api-keys) e [Vercel environment variables](https://vercel.com/docs/cli/env).

`VITE_FIREBASE_AUTH_DOMAIN` pode ser omitida para usar `PROJECT_ID.firebaseapp.com`. Não use o domínio Vercel nessa variável sem configurar um domínio de autenticação personalizado no Firebase. Não são necessárias credenciais administrativas ou chave privada no frontend.

O `.env` local não é enviado pela CLI Vercel: `.vercelignore` o exclui. As variáveis `VITE_*` são incorporadas ao JavaScript durante o build; mudar os valores na Vercel exige um novo deployment.

## Firebase após obter o domínio

Em **Firebase Console → Authentication → Settings → Authorized domains**, adicione o domínio final da Vercel e/ou seu domínio próprio. Para testar o login Google em um domínio de preview, autorize também esse domínio. Mantenha o provedor Google habilitado.

Se ainda não publicou as regras atuais:

```bash
npx firebase deploy --only firestore:rules,firestore:indexes --project SEU_PROJECT_ID
```

Isso é independente do deployment da interface na Vercel e não exige Cloud Functions.

## Verificar o build local

```bash
npm ci
npm run build
npm run preview
```

A pasta `dist/` contém o build gerado. A Vercel normalmente recria essa pasta a partir do código-fonte e das variáveis configuradas no projeto; não é necessário enviar `node_modules`, `.env`, testes ou arquivos da implementação antiga em `functions/`.

O `vercel.json` inclui fallback para `index.html`, cabeçalhos básicos e cache longo dos arquivos com hash em `/assets`. Referência: https://vercel.com/docs/frameworks/frontend/vite
