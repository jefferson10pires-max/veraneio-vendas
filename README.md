# Plataforma de lojas Veraneio

| Ambiente | Projeto Firebase | Endereço | Para quê |
|---|---|---|---|
| **Produção** (alias `producao`) | `site-revendedoras-veraneio` (Blaze) | https://vitrine-de-semijoias.web.app | As revendedoras e clientes de verdade |
| **Homologação** (alias `homologacao`) | `vitrine-homologacao` (Blaze, alerta de R$ 10/mês) | https://vitrine-homologacao.web.app | Testar antes, só com dados fictícios e Mercado Pago de TESTE |

Toda mudança vai **primeiro para a homologação**. Só depois de conferida ela é promovida para a produção.
Na homologação aparece uma faixa laranja "HOMOLOGAÇÃO" no topo de todas as telas.

| Endereço | Quem usa | O que tem |
|---|---|---|
| `site-revendedoras-veraneio.web.app/nome-da-loja` | Cliente final | A vitrine: banners, peças, carrinho, pedido pelo WhatsApp |
| `…/painel` | Revendedora (login próprio) | Acessos, pedidos, carrinhos abandonados, aparência, banners, margem, frete, barra do carrinho, rodapé |
| `…/adm` | Veraneio | Revendedoras, vendas, acessos, produtos, importação da Yampi |

A loja abre em modo demonstração com `?demo` no endereço.

## Publicar (sempre homologação → conferir → produção)

Tudo é feito no **Cloud Shell** (https://shell.cloud.google.com), na pasta `~/veraneio-lojas`.
Não existe projeto padrão: todo comando precisa de `--project homologacao` ou `--project producao`.

### 1. Atualizar o código e rodar os testes

```bash
cd ~/veraneio-lojas && git pull origin lojas-revendedoras
npm run test:regras                 # regras do Firestore no emulador (precisa dar "fail 0")
npm run test:config                 # cada endereço usa o Firebase certo
(cd functions && npm test)          # assinatura / Mercado Pago
```

Os testes de tela (Playwright) rodam com `npx playwright test -c pw.local.config.ts` numa máquina com navegador.

### 2. Publicar na homologação

```bash
unset GOOGLE_APPLICATION_CREDENTIALS
firebase deploy --project homologacao --only firestore,hosting:vitrine,functions
```

A homologação não tem o site de redirecionamento: use sempre `hosting:vitrine` nela.

Enquanto o projeto de teste estiver sem faturamento (plano gratuito do Firebase), tire `functions` do comando: a tela de assinatura e a exclusão de conta não funcionam lá, o resto sim.

Dados fictícios (criar ou refazer): `node ferramentas/semear-homologacao.mjs`. As senhas das lojas de teste ficam em `~/homologacao-contas.txt` no Cloud Shell.

Peças fictícias com foto (60): `node ferramentas/produtos-homologacao.mjs`. Não troca senhas; com `--seco` só mostra o que faria.

### 3. Conferir

- Abra https://vitrine-homologacao.web.app/adm, /painel e uma loja de teste (`/loja-gratuita`, `/loja-assinante`, `/loja-vencida`).
- Assinatura: use os cartões de teste e o Pix de teste do Mercado Pago (credenciais de TESTE, nunca as de produção).

### 4. Promover para a produção (só depois de conferido)

O mesmo código já testado vai para a produção:

```bash
cd ~/veraneio-lojas && git log --oneline -1   # confira que é o mesmo commit que você aprovou
npm run test:regras
unset GOOGLE_APPLICATION_CREDENTIALS
firebase deploy --project producao --only firestore,hosting,functions
```

Se a mudança não tem function ou regras, publique só o que mudou, por exemplo `--only hosting`.

### Como os ambientes ficam separados

- `.firebaserc`: aliases `producao` e `homologacao` e os sites de cada um (target `vitrine` e, só na produção, `redirecionar`).
- `public/config.js`: tem a configuração web dos dois projetos e escolhe pelo endereço: `vitrine-homologacao.web.app` usa a homologação; qualquer outro endereço usa a produção.
- `functions/.env.producao` e `functions/.env.homologacao`: `URL_SITE` de cada ambiente (usada nos retornos e no webhook do Mercado Pago). Não são segredos.
- Segredos (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`) ficam no Secret Manager de **cada** projeto. Homologação usa só as credenciais de TESTE do Mercado Pago.
- Dados nunca são copiados da produção para a homologação.

## Primeiro acesso do ADM (uma vez por projeto)

1. Firebase → Authentication → Usuários → **Adicionar usuário**: cadastre o seu e-mail e uma senha (ou use "Esqueci minha senha" na tela do /painel).
2. Copie o **UID** desse usuário.
3. Firestore → **Iniciar coleção** `admins` → ID do documento = o UID → campo `nome` = `Jefferson`.
4. Entre em `/adm`.

## Dia a dia

- **Produtos:** ADM → Produtos → **Importar da Yampi agora**. Usa a API pública da loja `veraneio` e não precisa de token. Leva cerca de 2 minutos para ~850 peças. Clique de novo sempre que mudar preços ou cadastrar peças na Yampi.
  - Vem da Yampi e é sempre atualizado: nome, categoria, preço, fotos e descrição.
  - Fica com você no ADM e não é sobrescrito: novidade, ordem, esgotado e banho.
  - As categorias importadas ficam em `public/catalogo.js` (`YAMPI_CATEGORIAS`).
- **Nova revendedora:** ADM → Revendedoras → **+ Nova**. O login é criado e o Firebase envia um e-mail para ela criar a senha. Depois, mande a mensagem pronta pelo WhatsApp.
- **Esqueceu a senha:** no cartão da revendedora, toque em **Acesso** para enviar um novo e-mail.
- **Pausar loja:** tira o site do ar sem apagar nada.

## Como funciona sem servidor

- O ADM monta o catálogo de atacado (`atacado/p0, p1…`). Só usuários logados conseguem ler.
- Cada loja tem o seu catálogo público já com o preço final, em `catalogos/{uid}/partes/…`. Ele é publicado pelo painel quando a revendedora salva a margem, e pelo ADM depois de importar ou editar produtos. **O preço de atacado nunca vai para a cliente final.**
- Logo e banners ficam comprimidos no próprio banco (`lojas/{uid}.logo` e `banners/{uid}`, até 4 banners), sem usar o Storage, que é pago.
- A regra de preço está em `public/catalogo.js` (`precoFinal`).

Uma visita na loja gasta cerca de 3 leituras do Firestore.

A pasta `extras/` guarda a versão com Cloud Functions (plano Blaze): sincronização automática da Yampi a cada 6 horas e imagens no Storage. Ela não é publicada.
