<a id="readme-top"></a>

<div align="center">

<img src="public/logo.svg" alt="Ronda logo" width="160">

<h1>Ronda</h1>

**Despache no mapa, entregue na porta.**

Painel de despacho ao vivo e app do entregador para pequenas operações: uma pessoa despachando e alguns entregadores.

[Começo rápido](#quickstart) · [O que é](#what) · [Como testar](#tests) · [Licença](LICENSE)

[English](README.md) · [Português](README.pt-BR.md) · [Español](README.es.md)

[![CI](https://github.com/edsoncantuaria/ronda/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)
![License MIT](https://img.shields.io/badge/license-MIT-black)

</div>

> [!IMPORTANT]
> Produto de demonstração. Cidade, lojas, pessoas e pedidos do demo são fictícios. Não está publicado como serviço.

<p align="center"><img src="docs/assets/preview.gif" alt="Atribuição de um entregador no painel ao vivo e o histórico de entregas" width="760"></p>

Documentação (em inglês): [openapi.yaml](openapi.yaml) · [protocol](docs/protocol.md) · [privacy](docs/privacy.md) · [decisions](docs/decisions.md) · [product](docs/produto.md) · [courier app](apps/courier/README.md)

<a id="what"></a>

## O que é

O despacho vê a fila e cada entregador num mapa MapLibre, atribui pedidos e acompanha por WebSocket. O entregador aceita regras claras de localização, confirma a coleta e fecha a entrega com o código de 4 dígitos do cliente. Posições registradas sem sinal esperam numa fila no celular e são enviadas depois, sem duplicar.

O backend é um Cloudflare Worker (Hono) com D1 e um Durable Object por negócio. O app do entregador é em Flutter, com uma versão no navegador em `/app.html` para experimentar.

## O que não é

- Sem pagamento, preço, otimização de rota ou busca de endereço.
- Sem tiles de mapa reais: a cidade é gerada pela própria aplicação.
- Um usuário de despacho por negócio, sem perfis.
- A versão iOS não foi compilada nem rodada em aparelho; o consumo de bateria não foi medido.

<a id="quickstart"></a>

## Começo rápido

Precisa de Node 22 ou mais novo. Nenhuma conta, chave ou rede além da instalação dos pacotes.

```sh
npm ci
npm run db:migrate:local
npm run seed:demo
npm run dev
```

`npm run seed:demo` imprime:

```
Demo business ready.
  e-mail:   demo@ronda.test
  password: demo-ronda-2026
  courier app invite: ROTA2026
```

Abra <http://localhost:8861>. Rode o seed com o `npm run dev` parado. As credenciais de demonstração valem só no banco local.

## Recursos

| Você pode conferir               | Como                                                      |
| -------------------------------- | --------------------------------------------------------- |
| O painel atualiza sem recarregar | confirme uma coleta no app e veja o pedido mudar          |
| Fila offline                     | desligue a rede na aba do entregador, ande, religue       |
| Entrega confirmada por código    | erre o código: as tentativas contam e a terceira bloqueia |
| Portabilidade                    | menu da conta → exportar; histórico → CSV                 |
| Interface em EN, PT-BR e ES      | menu da conta no painel                                   |

## O que ele valida

| Regra                                                                                                                                       | Teste                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Campos do cadastro, senha de 8+ caracteres, link de redefinição de uso único, limite de login                                               | [auth.test.ts](test/integration/auth.test.ts)         |
| Campos do pedido e telefone brasileiro, conflito de reatribuição, 3 tentativas de código, pontos fora da janela coleta–entrega e duplicados | [delivery.test.ts](test/integration/delivery.test.ts) |
| Isolamento por negócio, injeção de fórmula no CSV, exportação sem hashes, senha para excluir, retenção                                      | [account.test.ts](test/integration/account.test.ts)   |
| Estados do pedido, previsão de chegada, ordenação de candidatos                                                                             | [domain.test.ts](test/unit/domain.test.ts)            |
| Fila e geometria no cliente                                                                                                                 | [client.test.ts](test/unit/client.test.ts)            |
| Jornada completa em navegador real                                                                                                          | [delivery.spec.ts](e2e/delivery.spec.ts)              |
| Recuperação de senha por e-mail e exclusão de conta                                                                                         | [account.spec.ts](e2e/account.spec.ts)                |
| Sem estouro horizontal nem falha grave de acessibilidade em 390, 768, 1366 e 1440 px                                                        | [quality.spec.ts](e2e/quality.spec.ts)                |
| Toda rota documentada no OpenAPI                                                                                                            | [contract.test.ts](test/integration/contract.test.ts) |

## Telas

|         | English                                                              | Português                                                                  | Español                                                              |
| ------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Landing | ![Landing page, English](docs/assets/landing-en.png)                 | ![Landing page, Portuguese](docs/assets/landing-pt-BR.png)                 | ![Landing page, Spanish](docs/assets/landing-es.png)                 |
| Board   | ![Live dispatch board, English](docs/assets/board-en.png)            | ![Live dispatch board, Portuguese](docs/assets/board-pt-BR.png)            | ![Live dispatch board, Spanish](docs/assets/board-es.png)            |
| History | ![Delivery history and receipt, English](docs/assets/history-en.png) | ![Delivery history and receipt, Portuguese](docs/assets/history-pt-BR.png) | ![Delivery history and receipt, Spanish](docs/assets/history-es.png) |
| Courier | ![Courier app on the way, English](docs/assets/courier-en.png)       | ![Courier app on the way, Portuguese](docs/assets/courier-pt-BR.png)       | ![Courier app on the way, Spanish](docs/assets/courier-es.png)       |

<a id="tests"></a>

## Como testar

Os mesmos comandos do [CI](.github/workflows/ci.yml). Nada precisa de segredo; o e-mail usa um dublê local.

```sh
npm ci
npm run check
npm test
npx playwright install chromium
npm run test:e2e
cd apps/courier && flutter pub get && flutter analyze && flutter test
```

`npm run screenshots` grava todas as telas nas quatro larguras em `capturas/`. `npm run media` refaz as imagens acima (precisa de ffmpeg).

## Configuração

O e-mail de redefinição de senha passa por um relay SMTP: copie `.env.example` para `.env` e `.dev.vars.example` para `.dev.vars`, use o mesmo `MAIL_RELAY_SECRET` nos dois e rode `npm run mail-relay`. Sem ele o app avisa que o e-mail está indisponível. `POSITION_RETENTION_DAYS` define por quantos dias as rotas ficam (90).

Publicação: `wrangler d1 create ronda-db`, coloque o id retornado e o seu endereço (`APP_URL`) no `wrangler.toml`, aplique as migrações com `--remote`, defina os segredos e rode `wrangler deploy`.

## Estrutura

| Pasta           | Conteúdo                                                             |
| --------------- | -------------------------------------------------------------------- |
| `src/`          | Worker: rotas, serviços, regras de domínio, Durable Object, retenção |
| `public/`       | Painel, app web do entregador, landing                               |
| `apps/courier/` | App Flutter do entregador                                            |
| `migrations/`   | Esquema D1                                                           |
| `test/`, `e2e/` | Vitest e Playwright                                                  |

## Perguntas

**Por que não tiles do OpenStreetMap?** A cidade é fictícia. Em [decisions](docs/decisions.md#maps-and-tiles) está como ligar uma fonte real.

**O app rastreia o dia todo?** Não. Só entre a coleta e a entrega, com o compartilhamento ligado.

**A porta 8861 está ocupada.** Use `npx wrangler dev --local --port <outra>`.

## Próximos passos

- [x] Painel, histórico, equipe e comprovantes
- [x] App do entregador (Flutter e navegador) com fila offline
- [x] EN, PT-BR, ES
- [ ] Fonte de tiles real e busca de endereço
- [ ] Gestão de lojas e mais de um usuário de despacho
- [ ] Build iOS e medição de bateria

## Contribuição

[CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [CHANGELOG.md](CHANGELOG.md)

MIT. A fonte Overpass usa a SIL Open Font License; o MapLibre GL JS é BSD-3-Clause.

<div align="center">

[Edson Cantuaria](https://edsondev.com.br) · [↑](#readme-top)

</div>
