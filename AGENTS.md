## Project

Catraca — venda de ingressos para eventos pequenos (shows em bar, workshops, meetups). Brief completo: `../INSTRUCTIONS.md` (fora deste repo, no enunciado do desafio). Mapa de artefatos (PRD, specs, contratos, relatórios, estado): ver `README.md`.

## Monorepo

- `apps/web/` — Frontend / Next.js
- `apps/backend/` — API / Fastify + Prisma + Postgres

## Environment

- Use `./scripts/init.sh` to start the project (sobe backend + web + Postgres, roda migration, carrega a seed).
- Use `./scripts/stop.sh` to stop dev processes.
- Use `./scripts/stop.sh --clean` to stop processes and reset generated local state. It drops the branch database when DB support is enabled.
- Do not run app dev servers directly.
- Before starting any task, init the Environment.

## Backend

- Before backend work, load/use the `clean-arch` skill (`.claude/skills/clean-arch/SKILL.md`).
- Follow clean architecture: `domain/` <- `usecase/` <- `infra/`.
- `src/main.ts` is the composition root and the only place that wires concrete infra classes.
- `process.env` is only allowed in `src/config/env.ts`.
- Handlers validate input and call use cases; handlers do not catch errors.
- Run `./scripts/run-gates.mjs` (ou `npm run gates`) before declaring backend work done.
- Use the provided gates and linters. Do not create replacement gates.
- Gateway de pagamento: sempre simulado no modo padrão (regra pelo final do número do cartão — ver contrato de F04). Nenhuma chave real de pagamento em nenhum ambiente deste projeto.

## Code Style

- Keep functions small, focused, and explicitly typed.
- Prefer small modules over large files; follow SOLID (SRP) — a module has only one reason to change.
- Use specific names. Avoid vague names like `data`, `handler`, or `Manager`.
- Avoid `any`, duplicated logic, and deep nesting.
- Early returns over nested ifs. Max 2 levels of indentation.
- Error messages must include the offending value and expected shape.
- Comments explain why, not what.

## Backend Tests And Logs

- Every new backend function gets a test; bug fixes get a regression test.
- Mock external I/O with named fake classes, not inline stubs (inclusive o gateway de pagamento simulado).
- Use structured JSON for observability logs and plain text for CLI output.

## Frontend Tests

- Use Playwright direto (`@playwright/test`) para os fluxos críticos de UI (vitrine, compra, check-in, painel). Não crie teste granular pra todo elemento — só o que pode mudar regra de negócio ou comportamento importante.
- **Desvio documentado:** o harness original (VideoMax) usa a skill `playwright-cli` em vez de Playwright puro. Essa skill não está disponível neste ambiente/sessão, então este projeto usa `@playwright/test` diretamente. Teste de API (curl/supertest) é preferível a E2E de browser sempre que o critério puder ser verificado sem navegador — a maior parte do Fluxo do avaliador é verificável por API.
- Não há critério de qualidade visual neste desafio (fora de escopo explícito) — não existe design system pra seguir aqui.

## Artefatos SDD (por feature)

- PRD: `docs/PRD.md`.
- Por feature, em `docs/F0X-slug/`: `spec.md`, `plan.md`, `contract.md`, `eval-report-<timestamp>.md`, `orchestration-<run-id>.md` (convenção fixa das skills `spec-writer`/`evaluator`/`implement-and-evaluate` — arquivos irmãos de `contract.md`, não numa subpasta).
- Estado do projeto (status, wave, dependências, ciclos, relatório mais recente por feature): `docs/prd_progress.json` (schema canônico, ver `prd-writer/SKILL.md` § PROGRESS FILE SCHEMA). Lido/escrito por `implement-feature`, `evaluator`, `fix-runner` e `implement-and-evaluate`.
- Quem implementa uma feature nunca é quem a avalia (sessão/subagente separado, contexto vazio) — ver skill `evaluator`. Fluxo completo orquestrado por `implement-and-evaluate` (implementer → evaluator → fix-runner, até veredito limpo ou esgotar o orçamento de retries).

## Rules

- NEVER create temp files in the project root, such as ad-hoc scripts or test files.
- IDs são strings na API de parceiros; use um formato legível (ex.: `evt_xxxx`, `tkt_xxxx`), não UUID bruto, pra facilitar leitura dos relatórios de avaliação.
