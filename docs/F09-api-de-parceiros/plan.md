# Implementation Plan: API de Parceiros (F09)

**Prerequisites:**
- F02 implementada (eventos publicados)
- F04 implementada (`PurchaseTicketUseCase` reaproveitável, tickets)

### Stage 1: Autenticação de parceiro

**1. Guard de `X-Api-Key`** - Middleware que verifica o cabeçalho contra `PARTNER_API_KEY` (config) antes de qualquer handler, respondendo `401 unauthorized` quando ausente ou inválido. Referência: spec seções 3 e 5.

### Stage 2: Casos de uso próprios

**2. Listagem de parceiro** - Caso de uso que lista eventos `published` e não `cancelled` com vagas disponíveis, no formato de resposta do contrato. Referência: spec seções 2 e 4.

**3. Consulta de ingresso** - Caso de uso que busca um ingresso por id, de qualquer canal de venda. Referência: spec seções 2 e 4.

### Stage 3: Rotas

**4. Três rotas sob o guard de parceiro** - Listagem, compra (reaproveitando o caso de uso de compra de F04 sem reimplementá-lo) e consulta, com a ordem de validação de erro fixa da compra e o prefixo legível de id aplicado na resposta. Referência: spec seções 3 e 5.
