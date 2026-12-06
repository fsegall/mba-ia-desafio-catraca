# Spec: Gestão de Eventos (F02)

Complexity: **medium** (multiple components, ~5 endpoints, DB schema change, consumida por quase toda feature seguinte).

## 1. Technical Overview

**What:** CRUD de evento com ciclo de vida (`draft` → `published`), escopado por organizador, e a página de gestão por evento que hospeda check-in (F06), cancelamento (F07) e painel (F08).

**Why:** O evento é o agregado raiz de todo o domínio de venda — toda feature seguinte lê dados dele (preço vigente, lotação, status, dono). Modelá-lo com invariantes fortes aqui (data futura, lotação mínima, preço positivo) evita que cada feature consumidora precise revalidar a mesma regra.

**Scope:**
- Incluído: criar/editar/publicar evento; listagem "meus eventos"; página/endpoint de gestão por evento; escopo de acesso por organizador (R13).
- Excluído: cancelamento (F07 estende este agregado com o método de cancelar), check-in (F06), painel (F08) — a página de gestão é o host visual dessas três, mas a lógica de cada uma é entregue por sua própria feature.

## 2. Architecture Impact

**Affected components:**
- `apps/backend/src/domain/event/` (novo) — entidade `Event`, erros de domínio específicos
- `apps/backend/src/usecase/event/` (novo) — create, edit, publish, list-mine, get-by-id
- `apps/backend/src/infra/persistence/prisma-event.repository.ts` (novo)
- `apps/backend/src/infra/http/event/` (novo) — handlers e rotas
- `apps/backend/prisma/schema.prisma` (modificado) — modelo `Event`
- `apps/web/app/organizador/eventos/` (novo) — lista e formulário
- `apps/web/app/organizador/eventos/[id]/` (novo) — página de gestão (host de F06/F07/F08)

```mermaid
graph TD
    A[Organizador] --> B["POST /events, PATCH /events/:id, POST /events/:id/publish"]
    B --> C[EventHandlers]
    C --> D[CreateEvent / EditEvent / PublishEvent UseCases]
    D --> E[EventRepository]
    E --> F[(Postgres: events)]
    D --> G["EventOccupancyPort (interface)"]
    G -.."implementado por F04, não nesta feature".-> H["PrismaTicketOccupancyAdapter (F04)"]
    I[Middleware requireOrganizer] --> C
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Validação de lotação vs. ocupação (R03) | `EditEvent` usecase depende de uma interface `EventOccupancyPort { getOccupiedSeats(eventId) }`, injetada no composition root | Acoplar `EditEvent` diretamente ao repositório de ingressos de F04 | F04 não existe ainda nesta wave (wave 2 vs. wave 3) — a porta é a forma de declarar a dependência de domínio sem violar a ordem de implementação (inversão de dependência); nesta feature, o adaptador real não existe ainda, então o teste desta feature só exercita o caso trivial (ocupação zero); o caso "rejeita redução abaixo da ocupação real" é coberto no contrato de F04, que tem F02 no próprio fechamento de dependência (ver `docs/PRD.md`, nota de modelagem no bloco Cross-Feature Integration) |
| Preço vigente por compra | `Event.priceCents` é sempre o preço *atual*; o preço pago fica congelado no `Ticket` (F04), não aqui | Manter histórico de preço em `Event` | Mais simples: F02 não precisa de versionamento de preço, só precisa expor o valor atual no momento em que F04 lê para criar o ingresso |
| Status do evento | Enum `draft` \| `published` \| `cancelled` no próprio `Event`, com `cancel()` como método de domínio que F07 passa a chamar | Máquina de estados externa | O agregado já é o dono natural do próprio ciclo de vida; `cancel()` é adicionado ao arquivo da entidade quando F07 for implementada — não é um arquivo novo, é extensão do mesmo agregado |
| Escopo por organizador (R13) | Toda consulta/mutação de evento filtra por `organizerId = req.user.id` na própria query, nunca só na camada de apresentação | Carregar o evento e checar depois em memória | Filtrar na query evita até vazar a existência do recurso (404 em vez de 403) para o organizador errado, consistente com a Experience definida no PRD |

## 4. Component Overview

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|---|---|---|---|
| `src/domain/event/event.entity.ts` | New | Entidade `Event` | Invariantes de criação/edição (data futura, lotação ≥ 1, preço > 0, lotação ≥ ocupação conhecida); `publish()` |
| `src/domain/event/event.repository.ts` | New | Interface de persistência | `create`, `update`, `findById`, `findByIdForOrganizer`, `listByOrganizer` |
| `src/domain/event/event-occupancy.port.ts` | New | Porta de ocupação (ver Decisão 1) | `getOccupiedSeats(eventId): Promise<number>` — sem adaptador real nesta feature |
| `src/usecase/event/create-event.usecase.ts` | New | Criação | Valida e persiste como `draft` |
| `src/usecase/event/edit-event.usecase.ts` | New | Edição | Valida campos editáveis conforme status; usa `EventOccupancyPort` para a checagem de lotação |
| `src/usecase/event/publish-event.usecase.ts` | New | Publicação | `draft` → `published`; falha se já publicado/cancelado |
| `src/usecase/event/list-my-events.usecase.ts` | New | Listagem | Escopado por `organizerId` |
| `src/usecase/event/get-event-for-organizer.usecase.ts` | New | Detalhe de gestão | Escopado por `organizerId`; 404 (não 403) se não for o dono |
| `src/infra/persistence/prisma-event.repository.ts` | New | Implementação Prisma | Mapeamento entidade ↔ linha; filtro por `organizerId` embutido nas queries de organizador |
| `src/infra/http/event/create-event.handler.ts` | New | `POST /events` | — |
| `src/infra/http/event/edit-event.handler.ts` | New | `PATCH /events/:id` | — |
| `src/infra/http/event/publish-event.handler.ts` | New | `POST /events/:id/publish` | — |
| `src/infra/http/event/list-my-events.handler.ts` | New | `GET /events/mine` | — |
| `src/infra/http/event/get-event.handler.ts` | New | `GET /events/:id` | Usado pela página de gestão (organizador) |
| `src/infra/http/event/event.routes.ts` | New | Registro das 5 rotas, todas sob `requireOrganizer` | — |

**Frontend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|---|---|---|---|
| `app/organizador/eventos/page.tsx` | New | "Meus eventos" | Lista + botão "Novo evento" |
| `app/organizador/eventos/novo/page.tsx` | New | Formulário de criação | — |
| `app/organizador/eventos/[id]/page.tsx` | New | Página de gestão | Dados do evento + edição; pontos de extensão visual pra F06/F07/F08 (abas ou seções, sem lógica própria delas aqui) |

**Database:**

| Migration File | Tables Affected | Operation | Notes |
|---|---|---|---|
| `<timestamp>_create_event` | `events` | CREATE | `organizer_id` FK para `users.id` |

## 5. API Contracts

**Endpoint: Criar evento**
- **Method:** POST
- **Path:** `/events`
- **Authentication:** sessão de organizador

**Request:**

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `name` | `string` | Yes | 1–160 caracteres | Nome do evento |
| `startsAt` | `string` (ISO 8601) | Yes | instante futuro | Data/hora de início |
| `venue` | `string` | Yes | 1–200 caracteres | Local |
| `capacityTotal` | `integer` | Yes | ≥ 1 | Lotação |
| `priceCents` | `integer` | Yes | > 0 | Preço em centavos |

**Response (Success - 201):** `{ "event": { "id", "name", "startsAt", "venue", "capacityTotal", "priceCents", "status": "draft" } }`

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Data no passado, lotação < 1, ou preço ≤ 0 |

**Endpoint: Editar evento**
- **Method:** PATCH
- **Path:** `/events/{id}`
- **Authentication:** sessão de organizador, dono do evento

**Request:** subconjunto de `{ name, startsAt, venue, capacityTotal, priceCents }` — `name`/`startsAt`/`venue` só aceitos quando o evento está `draft`; `capacityTotal`/`priceCents` aceitos em `draft` e `published`.

**Response (Success - 200):** evento atualizado, mesma forma da criação.

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Data no passado (ao editar campos de `draft`) |
| `CAPACITY_BELOW_OCCUPANCY` | 422 | Nova lotação menor que a ocupação conhecida pela `EventOccupancyPort` |
| `EVENT_NOT_FOUND` | 404 | Evento não existe, ou não pertence ao organizador autenticado (R13 — mesma resposta para os dois casos) |
| `EVENT_IMMUTABLE_FIELD` | 422 | Tentativa de editar `name`/`startsAt`/`venue` de evento já publicado |

**Endpoint: Publicar evento**
- **Method:** POST
- **Path:** `/events/{id}/publish`
- **Authentication:** sessão de organizador, dono do evento

**Response (Success - 200):** evento com `status: "published"`.

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `EVENT_NOT_FOUND` | 404 | Não existe / não é do organizador |
| `INVALID_TRANSITION` | 422 | Evento já publicado ou cancelado |

**Endpoint: Meus eventos**
- **Method:** GET
- **Path:** `/events/mine`
- **Authentication:** sessão de organizador

**Response (Success - 200):** `{ "events": [ { "id", "name", "status", "startsAt" }, ... ] }` — só eventos do organizador autenticado.

**Endpoint: Detalhe de gestão**
- **Method:** GET
- **Path:** `/events/{id}`
- **Authentication:** sessão de organizador, dono do evento

**Response (Success - 200):** evento completo. **Error Codes:** `EVENT_NOT_FOUND` (404) — igual ao de edição, inclusive para evento de outro organizador.

## 6. Data Model

**Table: `events`**

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `text` | No | `cuid()` | Chave primária |
| `organizer_id` | `text` | No | — | FK para `users.id` |
| `name` | `varchar(160)` | No | — | — |
| `starts_at` | `timestamptz` | No | — | — |
| `venue` | `varchar(200)` | No | — | — |
| `capacity_total` | `integer` | No | — | — |
| `price_cents` | `integer` | No | — | Preço vigente atual |
| `status` | `varchar(20)` | No | `'draft'` | `draft` \| `published` \| `cancelled` |
| `created_at` | `timestamptz` | No | `now()` | — |
| `updated_at` | `timestamptz` | No | `now()` | — |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|---|---|---|---|
| `ix_events_organizer_id` | `organizer_id` | btree | Listagem "meus eventos"; filtro de escopo (R13) |
| `ix_events_status` | `status` | btree | Listagem pública de F03/F09 (`published` e não `cancelled`) |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|---|---|---|---|
| `fk_events_organizer` | FOREIGN KEY | `organizer_id REFERENCES users(id)` | Integridade referencial |

## 7. Testing Strategy

**Test File Structure:**

| Test File | Test Type | Target | Coverage Goal |
|---|---|---|---|
| `src/usecase/event/create-event.usecase.spec.ts` | Unit | `CreateEventUseCase` | Caminho feliz + data no passado + lotação/preço inválidos |
| `src/usecase/event/edit-event.usecase.spec.ts` | Unit | `EditEventUseCase` | Redução de lotação aceita quando ocupação (via porta fake) é zero; campos imutáveis pós-publicação |
| `src/usecase/event/publish-event.usecase.spec.ts` | Unit | `PublishEventUseCase` | Transição válida + transição inválida (já publicado) |
| `src/infra/http/event/event.routes.spec.ts` | Integration | Rotas `/events*` | Escopo por organizador (owner vê, outro organizador recebe 404) |

**For each test file, list functions:**

| Test Function | Description | Assertions |
|---|---|---|
| `creates a draft event` | Dados válidos | Persistido com `status=draft` |
| `rejects past start date` | Data no passado | `VALIDATION_ERROR`, nada persistido |
| `rejects capacity below zero occupancy only when actually negative input` | Lotação reduzida sem ocupação real | Aceito (ocupação=0 via porta fake) |
| `blocks editing name after publish` | Campo imutável | `EVENT_IMMUTABLE_FIELD` |
| `organizer B gets 404 on organizer A's event` | Escopo R13 | 404, não 403, sem vazar dado |
