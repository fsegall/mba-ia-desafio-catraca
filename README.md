# Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups) — desafio "do brief ao produto em modo agente". Brief completo fora deste repositório, no enunciado do desafio.

## Como rodar

**Pré-requisitos:** Docker, Git, Node.js LTS.

Em um clone limpo:

```bash
./scripts/init.sh
```

Sobe backend + web + Postgres, roda as migrations e carrega a seed — sem nenhum outro passo.

```bash
./scripts/stop.sh            # derruba tudo que a subida iniciou
./scripts/stop.sh --clean    # derruba e também reseta o estado local gerado (apaga o banco da branch)
./scripts/run-gates.mjs      # roda os gates (lint, typecheck, testes automatizados) — precisa passar na main
```

Subir de novo depois de derrubar funciona sem erro, inclusive a seed (idempotente).

## Endereços

Em `main`, num clone limpo, sem porta ocupada:

- **$WEB** (produto): `http://localhost:3000`
- **$API** (API de parceiros, mesmo backend): `http://localhost:4000`

Se as portas padrão estiverem ocupadas, `./scripts/init.sh` escolhe a próxima livre automaticamente e imprime o endereço real ao final da subida (`Backend http://localhost:<porta>` / `Web http://localhost:<porta>`).

## Credenciais

Provisionadas pela seed (`apps/backend/prisma/seed.ts`), roda de novo sem erro:

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante (seed) | `bob@example.com` | `catraca123` |

**Chave de parceiro (API, header `X-Api-Key`):** `catraca_partner_dev_key` — valor padrão de dev/teste, documentado em `apps/backend/.env.example` (env var `PARTNER_API_KEY`). O gateway de pagamento é sempre simulado no modo padrão (regra pelo final do número do cartão — ver Decisões abaixo); nenhuma chave real de pagamento existe em nenhum ambiente deste projeto.

## Mapa dos artefatos

- **PRD:** [`docs/PRD.md`](docs/PRD.md) — features, dependências, waves, critérios de aceite (inclusive cross-feature).
- **Por feature**, em `docs/F0X-slug/`: `spec.md`, `plan.md`, `contract.md`, `eval-report-<timestamp>.md` (um ou mais, o mais recente é o que vale).
- **Estado do projeto:** [`docs/prd_progress.json`](docs/prd_progress.json) — status, wave, relatório mais recente de cada feature. Todas as 9 features (F01–F09) estão `"status": "done"`.
- **Harness/regras dos agentes:** [`AGENTS.md`](AGENTS.md) (`CLAUDE.md` é um symlink para o mesmo arquivo).
- **PRs da wave paralela** (ver Decisões/Regras de entrega abaixo para o contexto de como foram criados):

  | # | Unidade | PR |
  |---|---|---|
  | 1 | F03 — implementação | [#1](https://github.com/fsegall/mba-ia-desafio-catraca/pull/1) |
  | 2 | F06 — implementação | [#2](https://github.com/fsegall/mba-ia-desafio-catraca/pull/2) |
  | 3 | F09 — implementação | [#3](https://github.com/fsegall/mba-ia-desafio-catraca/pull/3) |
  | 4 | F03 — avaliação | [#4](https://github.com/fsegall/mba-ia-desafio-catraca/pull/4) |
  | 5 | F06 — avaliação | [#5](https://github.com/fsegall/mba-ia-desafio-catraca/pull/5) |
  | 6 | F09 — avaliação | [#6](https://github.com/fsegall/mba-ia-desafio-catraca/pull/6) |
  | 7 | F08 — implementação | [#7](https://github.com/fsegall/mba-ia-desafio-catraca/pull/7) |
  | 8 | F05 — implementação | [#8](https://github.com/fsegall/mba-ia-desafio-catraca/pull/8) |
  | 9 | F07 — implementação | [#9](https://github.com/fsegall/mba-ia-desafio-catraca/pull/9) |
  | 10 | F05 — avaliação | [#10](https://github.com/fsegall/mba-ia-desafio-catraca/pull/10) |
  | 11 | F08 — avaliação | [#11](https://github.com/fsegall/mba-ia-desafio-catraca/pull/11) |
  | 12 | F07 — avaliação | [#12](https://github.com/fsegall/mba-ia-desafio-catraca/pull/12) |

## Decisões

- **Stack:** Fastify + Prisma + PostgreSQL no backend, Next.js no frontend — monorepo (`apps/backend/`, `apps/web/`), Clean Architecture (`domain/` ← `usecase/` ← `infra/`, `src/main.ts` como composition root). Escolhida por ser a stack padrão do scaffold `clean-arch` já usado neste curso, com `process.env` isolado em `src/config/env.ts` e separação explícita de camadas — reduz o risco de um use case acoplar a HTTP ou a Prisma diretamente, o que facilitaria exatamente o tipo de regressão cross-feature que o desafio testa.
- **R07 sob concorrência (lotação nunca excedida):** a checagem de vaga disponível e a criação do ingresso `pending` ocorrem na mesma transação Postgres (`prisma.$transaction`), com `SELECT ... FOR UPDATE` no evento (lock de linha) antes de contar ingressos ocupados (`tx.ticket.count()`) e decidir se há vaga. Em caso de colisão de código de ingresso (`P2002`), a transação tenta de novo. Provado por teste de integração real contra Postgres: 30 compras simultâneas sobre evento de lotação 5 resultam em exatamente 5 aceitas / 25 recusadas, repetido em duas rodadas independentes sem variação (ver `docs/F04-compra-de-ingresso/eval-report-*.md`).
- **Resposta assíncrona do gateway:** `PurchaseTicketUseCase` responde a compra imediatamente (ingresso nasce `pending`, ocupa vaga) sem aguardar o gateway — a resolução (`PaymentGateway.scheduleResolution`) é disparada sem `await` (fire-and-forget) e aplicada depois por `ResolveGatewayOutcomeUseCase`, que descarta a resposta se o ingresso já não estiver `pending` (ex.: evento cancelado nesse intervalo — ver F07). O tempo de resposta e o resultado seguem o final do cartão (0001/0002 em 2–5s, 0003/0004 em 30–40s, qualquer outro final recusa em 2–5s); a env var opcional `GATEWAY_FAST_MODE` comprime essas janelas só para teste local manual — vazia/ausente (modo padrão, o do avaliador) usa as janelas reais.
- **Avaliação isolada do implementador:** cada feature foi implementada por um agente e avaliada por outro, em sessão/contexto vazio separado (skills `implement-feature` → `evaluator`, orquestradas por `implement-and-evaluate`), nunca a mesma sessão. O relatório de avaliação mais recente de cada feature é o que vale; nenhum relatório foi editado depois de commitado (um relatório aparece em um único commit — verificável via `git log --follow` no caminho do relatório).
- **Auditoria extra (fora do escopo do enunciado):** depois de todas as 9 features aprovadas, foi rodada a skill nativa de security review do Claude Code (`/security-review`) sobre o estado final de `main`, sem nenhuma alteração de código prevista. Os dois candidatos identificados (chave de parceiro padrão como fallback; cookie de sessão sem `Secure`) foram descartados após filtragem — ambos são comportamento esperado no escopo local-only deste desafio ("Fora de escopo: Deploy e qualquer ambiente além do local" — nenhuma superfície HTTPS existe neste produto, e a env var de chave é documentada como valor de dev por design). Nenhuma mudança de código foi necessária.
- **`./scripts/init.sh` não exige cliente Postgres no host (fix pós-avaliação, 2026-12-15):** o script exigia `pg_isready` incondicionalmente antes mesmo de decidir qual modo usar, e a espera/criação do banco rodavam `pg_isready`/`psql`/`createdb` contra o host mesmo no modo Docker — quebrando a subida em qualquer clone que só tivesse os três pré-requisitos declarados acima (Docker, Git, Node.js). Corrigido para rodar os três comandos **dentro do container** via `docker compose exec` no modo Docker; só os modos de fallback `reuse`/`brew` (Postgres já rodando no próprio host) checam o cliente local. Verificado removendo `pg_isready`/`psql`/`createdb` do `PATH` e confirmando que `./scripts/init.sh` chega em "Ready." só com Docker.
- **Três correções pós-avaliação, 2026-12-17/18:** (1) `Event.availableSeats` não tratava `status: "cancelled"` — um evento cancelado com ingressos já estornados (ocupação zerada pela cascata de `CancelEventUseCase`) calculava vagas disponíveis como `capacidade - 0 = capacidade`, mostrando a capacidade cheia em vez de 0 no painel do organizador; corrigido para retornar 0 sempre que o evento está cancelado (R11), com teste de regressão em `get-event-panel.usecase.spec.ts` e verificado também end-to-end via API real (evento publicado, compra confirmada, cancelamento, painel). (2) `./scripts/stop.sh` derrubava os processos de `backend`/`web` mas nunca o container do Postgres (só fazia `dropdb` por dentro dele, e só sob `--clean`) — agora roda `docker compose down` sempre que o projeto foi subido em modo Docker (e `down -v`, removendo o volume, sob `--clean`); verificado inspecionando `docker ps`/`docker volume ls` antes e depois de cada variante. (3) `node scripts/run-gates.mjs` saía com sucesso sem rodar nenhum teste (só `tsc`/`eslint`/`depcruise`/`check-architecture`/`madge`/`knip`) — adicionado um gate "Backend Tests" (`vitest run --passWithNoTests`), verificado com a suíte completa (140 testes, 32 arquivos) passando dentro dos gates.
- **Itens MANUAL/BLOCKED reavaliados após F08 existir, 2026-12-18/19:** `E2E-ROLE-GUARD-01` (F01) estava `MANUAL` e `E2E-PARTNER-PURCHASE-01` (F09) estava `BLOCKED` porque, nos respectivos momentos de avaliação, nenhuma rota do produto ainda chamava o guard de organizador/usava o painel do evento (F08 não existia). Com F08 implementado, ambos os itens foram reavaliados de ponta a ponta por agentes avaliadores independentes (contexto vazio, nunca o mesmo agente que implementou): `E2E-ROLE-GUARD-01` agora exercita `GET /events/:id/panel` real com sessão anônima (401), participante (403) e organizadora (200); `E2E-PARTNER-PURCHASE-01` agora compra via API de parceiro, aguarda a confirmação do gateway e confirma o painel e a vitrine refletindo a vaga ocupada. Novos relatórios: `docs/F01-autenticacao-e-contas/eval-report-2026-12-18T23-38-56Z.md` (11/11 PASS) e `docs/F09-api-de-parceiros/eval-report-2026-12-19T02-28-28Z.md` (9/9 PASS); `prd_progress.json` atualizado só nos dois campos correspondentes.
- **Metadado de proveniência nos relatórios de avaliação e critério cross-feature F01→F02, 2026-12-21:** os relatórios em `docs/F0X-*/eval-report-*.md` traziam só a branch no cabeçalho, sem o commit avaliado nem a ferramenta/modelo usados; adicionados os campos `Commit` e `Tool / Model` nos 11 relatórios existentes (commit reconstruído a partir do histórico real do git — inclusive das branches de worktree paralelas ainda presentes localmente — e não de suposição) e no template da skill `evaluator` (`references/report-template.md`), para que todo relatório futuro já nasça com esses campos. Separadamente, a aresta F01→F02 do grafo de dependências (Seção 8 do PRD) não tinha nenhum critério cross-feature documentado na Seção 9 — adicionado `F02 ← F01` (toda ação de gestão de evento resolve o organizador a partir da sessão autenticada por F01; o evento é persistido com o `organizerId` da sessão, nunca do corpo da requisição) com o mapeamento no Coverage Manifest do contrato de F02, para os itens já existentes `API-CREATE-01`, `API-LIST-01`, `API-DETAIL-02` (que já verificavam exatamente este comportamento, só não estavam rotulados como o critério cross-feature que são).

## Regras de entrega

- Um projeto por repositório — todo o conteúdo deste desafio vive neste repositório, na branch `main`.
- **Sobre os PRs da wave paralela:** duas trincas de features (F03/F06/F09 e, depois, F05/F07/F08) foram implementadas de fato em paralelo — cada feature em sua própria branch/worktree, ao mesmo tempo (commits com timestamp sobreposto entre as três de cada trinca, confirmado via `git log`), e cada avaliação também em paralelo da mesma forma. Durante a execução, a integração à `main` foi feita por `git merge --no-ff` local seguido de push direto, sem abrir PR no GitHub no momento do merge. Para atender ao requisito de PR visível no GitHub, os 12 PRs listados em **Mapa dos artefatos** foram criados depois, de forma fiel: cada um compara a branch real da feature/avaliação contra o commit de `main` imediatamente anterior ao merge original, e foi fechado como mergeado com a mesma árvore e os mesmos commits (datas de autoria originais preservadas) que já estavam em `main` — não há recodificação nem commit novo de conteúdo, só o registro formal do PR. Os PRs permanecem visíveis no GitHub independentemente do destino das branches de origem.
