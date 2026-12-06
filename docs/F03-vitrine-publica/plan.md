# Implementation Plan: Vitrine Pública (F03)

**Prerequisites:**
- F02 implementada (eventos com status e dados públicos)
- F04 implementada (tickets, para cálculo de vagas disponíveis)

### Stage 1: Casos de uso de leitura pública

**1. Listagem pública** - Caso de uso que busca eventos `published` e não `cancelled`, ordenados por data de início, com vagas disponíveis calculadas por item. Referência: spec seções 2 e 4.

**2. Detalhe público** - Caso de uso que busca um evento por id, tratando `draft`, `cancelled` ou inexistente como não encontrado. Referência: spec seções 2 e 4.

### Stage 2: Rotas e frontend

**3. Rotas públicas** - Expor as duas rotas sob o prefixo `/public`, sem guard de sessão. Referência: spec seção 5.

**4. Página de listagem e de detalhe** - Página inicial com os cards de evento e página de detalhe, ambas com o rótulo "Ingressos esgotados" no lugar da ação de compra quando vagas disponíveis for zero. Referência: spec seção 4.
