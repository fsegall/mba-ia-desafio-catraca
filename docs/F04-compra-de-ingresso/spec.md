# Spec: Compra de Ingresso (F04)

Complexity: **complex** (concorrência com garantia de corretude sob carga, processamento assíncrono, consumida por praticamente toda feature seguinte — F03, F05, F06, F07, F08, F09).

## 1. Technical Overview

**What:** Agregado `Ticket` e o caso de uso de compra, com garantia transacional de que a lotação de um evento nunca é excedida (R07), processamento assíncrono de um gateway de pagamento simulado, e a lógica de domínio reaproveitada diretamente (sem HTTP) pela API de parceiros (F09).

**Why:** Este é o ponto do sistema onde "cada feature funciona isolada, mas juntas quebram" vira risco real — dois canais de venda (vitrine e API) escrevem no mesmo recurso compartilhado (vagas de um evento) ao mesmo tempo. A garantia de corretude precisa estar no nível da transação de banco, não em lógica de aplicação que assume execução serial.

**Scope:**
- Incluído: criação de ingresso pendente com garantia de não exceder lotação sob concorrência; confirmação/recusa assíncrona via gateway simulado; geração de código único; exposição do caso de uso de compra como serviço reaproveitável por F09.
- Excluído: a interface de vitrine que aciona a compra (F03 é quem desenha a tela; esta feature só expõe a rota que ela chama), a reação a cancelamento de evento sobre ingressos já existentes (F07), a leitura agregada para painel (F08).

## 2. Architecture Impact

**Affected components:**
- `apps/backend/src/domain/ticket/` (novo) — entidade `Ticket`, VO de código, erros de domínio
- `apps/backend/src/usecase/ticket/purchase-ticket.usecase.ts` (novo) — núcleo reaproveitado por F04-HTTP e F09
- `apps/backend/src/usecase/ticket/resolve-gateway-outcome.usecase.ts` (novo) — aplica a resposta do gateway a um ingresso pendente
- `apps/backend/src/infra/gateway/payment-gateway.simulator.ts` (novo) — decide aprovação/atraso pelo final do cartão
- `apps/backend/src/infra/persistence/prisma-ticket.repository.ts` (novo) — inclui a contagem de ocupação dentro da transação de compra
- `apps/backend/src/infra/persistence/prisma-event-occupancy.adapter.ts` (novo) — implementação real de `EventOccupancyPort` (declarada em F02), usada pela edição de lotação
- `apps/backend/src/infra/http/ticket/purchase-ticket.handler.ts` (novo) — rota da vitrine
- `apps/backend/prisma/schema.prisma` (modificado) — modelo `Ticket`

```mermaid
graph TD
    A[Participante via vitrine] --> B["POST /events/:id/purchases"]
    I["Parceiro via F09 (chamada direta, sem HTTP interno)"] --> C[PurchaseTicketUseCase]
    B --> C
    C --> D["Transação: SELECT events FOR UPDATE + COUNT tickets pending/confirmed"]
    D --> E{"ocupação < lotação?"}
    E -- não --> F["409/sold_out, nenhum ingresso criado"]
    E -- sim --> G["INSERT ticket status=pending"]
    G --> H["agenda callback assíncrono (setTimeout) -> PaymentGatewaySimulator"]
    H --> J[ResolveGatewayOutcomeUseCase]
    J --> K{"ticket ainda está pending?"}
    K -- não --> L["descarta resposta tardia"]
    K -- sim --> M["confirmed ou declined; libera vaga se declined"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Garantia de não exceder lotação sob concorrência (R07) | Transação única: `SELECT * FROM events WHERE id = $1 FOR UPDATE`, depois `COUNT` de tickets `pending`/`confirmed` daquele evento, depois `INSERT` do novo ticket só se contagem < lotação, tudo antes do `COMMIT` | Contador denormalizado (`events.occupied_seats`) atualizado por `UPDATE ... SET occupied = occupied + 1 WHERE occupied < capacity` | O contador denormalizado é uma instrução atômica só, mas exige manter o contador sincronizado em toda transição de status (criar, recusar, cancelar, estornar) espalhada por F04 e F07 — mais superfície de bug de sincronização. O lock de linha no evento serializa só as compras do MESMO evento (eventos diferentes não se bloqueiam entre si) e deriva a contagem sempre da fonte real (linhas de `tickets`), sem estado redundante |
| Processamento assíncrono do gateway | Callback em processo (`setTimeout` após responder 202), sem fila externa | Fila real (BullMQ/Redis) ou webhook HTTP real | Fora de escopo ter infraestrutura de fila para este desafio; a decisão espelha o que o próprio módulo chama de *fire-and-forget sem retry* — se o processo reiniciar entre a compra e o callback, o ingresso fica `pending` indefinidamente, limitação aceita e documentada no README |
| Reaproveitamento pela API de parceiros | `PurchaseTicketUseCase` é chamado diretamente (função, não HTTP) pelo handler de F09 | F09 chamar a própria rota HTTP de F04 internamente (HTTP para HTTP) | Chamar o caso de uso em processo evita round-trip de rede interno e mantém uma única transação de banco por compra, independente do canal de entrada |
| Determinação do desfecho do gateway | Mapeamento pelos últimos 4 dígitos do cartão (`0001`/`0002`/`0003`/`0004`/qualquer outro), com atraso configurável via variável de ambiente só para acelerar teste local | Atraso sempre fixo (30–40s reais mesmo em teste local) | O brief autoriza explicitamente tornar o atraso configurável em ambiente de teste, desde que o modo padrão (usado pelo avaliador) siga a tabela real — `GATEWAY_FAST_MODE` (ver Configuração) |

## 4. Component Overview

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|---|---|---|---|
| `src/domain/ticket/ticket.entity.ts` | New | Entidade `Ticket` | Status (`pending`/`confirmed`/`declined`/`cancelled`/`refunded`), código único, preço pago (snapshot), `checkedIn` |
| `src/domain/ticket/ticket.repository.ts` | New | Interface de persistência | `createIfCapacityAvailable` (transacional, ver Decisão 1), `findByCode`, `findById`, `findByParticipant`, `listByEvent` |
| `src/domain/ticket/ticket-code.generator.ts` | New | Geração de código único | 8 caracteres alfanuméricos, colisão improvável + retry na violação de unicidade |
| `src/domain/event/event-occupancy.port.ts` | Modified (de F02) | Porta já declarada | Nenhuma mudança de assinatura — só ganha implementação real aqui |
| `src/usecase/ticket/purchase-ticket.usecase.ts` | New | Núcleo da compra | Valida cartão (16 dígitos), valida evento (publicado, não cancelado via F02), delega a criação transacional ao repositório, agenda o callback do gateway |
| `src/usecase/ticket/resolve-gateway-outcome.usecase.ts` | New | Aplica resultado do gateway | Só transiciona se o ingresso ainda estiver `pending`; libera vaga implicitamente ao marcar `declined` (a contagem é sempre derivada, não há vaga a "liberar" manualmente) |
| `src/infra/gateway/payment-gateway.simulator.ts` | New | Decide desfecho e atraso | Mapa pelos últimos 4 dígitos do cartão; lê `GATEWAY_FAST_MODE` |
| `src/infra/persistence/prisma-ticket.repository.ts` | New | Implementação Prisma | Implementa a transação da Decisão 1 |
| `src/infra/persistence/prisma-event-occupancy.adapter.ts` | New | Implementação real da porta de F02 | `getOccupiedSeats(eventId)` = `COUNT` de tickets `pending`/`confirmed` daquele evento |
| `src/infra/http/ticket/purchase-ticket.handler.ts` | New | `POST /events/:id/purchases` (vitrine) | Requer sessão de participante |
| `src/infra/http/ticket/ticket.routes.ts` | New | Registro da rota | — |

**Database:**

| Migration File | Tables Affected | Operation | Notes |
|---|---|---|---|
| `<timestamp>_create_ticket` | `tickets` | CREATE | `event_id` FK, `participant_id` FK nullable (compra pela API não tem participante — ver F09) |

## 5. API Contracts

**Endpoint: Comprar ingresso (vitrine)**
- **Method:** POST
- **Path:** `/events/{id}/purchases`
- **Authentication:** sessão de participante

**Request:** `{ "cardNumber": "4000000000000001" }`

**Response (Success - 202):** `{ "ticket": { "id", "code", "status": "pending" } }`

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `INVALID_CARD` | 422 | Número de cartão não tem 16 dígitos |
| `EVENT_NOT_AVAILABLE` | 404 | Evento inexistente, `draft` ou `cancelled` |
| `SOLD_OUT` | 409 | Nenhuma vaga disponível no momento da transação |

**Service (consumido por F09, chamada em processo):**

`PurchaseTicketUseCase.execute({ eventId, cardNumber, buyerEmail?, participantId? })` → `{ ticketId, code, status }` ou lança os mesmos erros de domínio mapeados acima (cada consumidor traduz para o próprio formato de resposta — F09 traduz para o contrato fixo `invalid_request`/`event_not_available`/`sold_out`).

## 6. Data Model

**Table: `tickets`**

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `text` | No | `cuid()` | Chave primária |
| `event_id` | `text` | No | — | FK para `events.id` |
| `participant_id` | `text` | Yes | — | FK para `users.id`; nulo em compra pela API (F09) |
| `code` | `varchar(8)` | No | — | Código único usado no check-in |
| `status` | `varchar(20)` | No | `'pending'` | `pending` \| `confirmed` \| `declined` \| `cancelled` \| `refunded` |
| `price_paid_cents` | `integer` | No | — | Snapshot do preço vigente no momento da compra |
| `checked_in` | `boolean` | No | `false` | Ver F06 |
| `checked_in_at` | `timestamptz` | Yes | — | Ver F06 |
| `buyer_email` | `varchar(255)` | Yes | — | Preenchido em compra pela API (F09); nulo em compra pela vitrine (usa `participant_id`) |
| `created_at` | `timestamptz` | No | `now()` | — |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|---|---|---|---|
| `ux_tickets_code` | `code` | unique btree | Lookup de check-in (F06) |
| `ix_tickets_event_status` | `(event_id, status)` | btree | Contagem de ocupação (R05) e painel (F08) |
| `ix_tickets_participant` | `participant_id` | btree | "Meus ingressos" (F05) |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|---|---|---|---|
| `fk_tickets_event` | FOREIGN KEY | `event_id REFERENCES events(id)` | Integridade referencial |
| `fk_tickets_participant` | FOREIGN KEY | `participant_id REFERENCES users(id)` | Integridade referencial (nula permitida) |

## 7. Testing Strategy

**Test File Structure:**

| Test File | Test Type | Target | Coverage Goal |
|---|---|---|---|
| `src/usecase/ticket/purchase-ticket.usecase.spec.ts` | Unit | `PurchaseTicketUseCase` | Cartão inválido, evento indisponível, delegação à transação |
| `src/usecase/ticket/resolve-gateway-outcome.usecase.spec.ts` | Unit | `ResolveGatewayOutcomeUseCase` | Confirma/recusa quando pending; ignora quando não-pending |
| `src/infra/persistence/prisma-ticket.repository.concurrency.spec.ts` | Integration | `createIfCapacityAvailable` | 30 chamadas concorrentes reais contra Postgres sobre evento de lotação 5 → exatamente 5 sucesso |
| `src/infra/http/ticket/ticket.routes.spec.ts` | Integration | `POST /events/:id/purchases` | Caminho feliz, cartão inválido, evento indisponível, sold out |

**For each test file, list functions:**

| Test Function | Description | Assertions |
|---|---|---|
| `creates a pending ticket and occupies a seat immediately` | Caminho feliz | 202, status pending, contagem de ocupação reflete +1 sem esperar gateway |
| `rejects card without 16 digits before creating a ticket` | Cartão inválido | 422, nenhum ticket persistido |
| `30 concurrent purchases against capacity 5 yield exactly 5 pending and 25 sold_out` | R07 | Contagem exata, repetida em pelo menos 2 rodadas em evento novo |
| `confirms a pending ticket after the gateway approves` | R08 | Status final `confirmed` dentro da janela esperada |
| `declines a pending ticket and the seat becomes available again` | R08 | Status `declined`; nova compra subsequente é aceita |
| `discards a gateway outcome for a ticket that is no longer pending` | Defesa contra resposta tardia | Status permanece inalterado quando já não é `pending` |
