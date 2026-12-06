# Implementation Plan: Cancelamento de Evento (F07)

**Prerequisites:**
- F02 implementada (evento `published`, guard de organizador proprietário)
- F04 implementada (tickets, resolução de gateway com checagem de status antes de escrever)

### Stage 1: Transição e cascata

**1. Transição de cancelamento** - Caso de uso que valida `published` → `cancelled` e a propriedade do organizador, rejeitando qualquer outro status de origem. Referência: spec seções 3–5.

**2. Cascata de tickets** - Caso de uso que resolve, dentro da mesma operação, todo ticket `confirmed` do evento para `refunded` e todo `pending` para `cancelled`, sem tocar tickets já em estado final. Referência: spec seções 3–4.

### Stage 2: Rota e frontend

**3. Rota autenticada** - Expor a rota sob o guard de organizador proprietário já usado por F02. Referência: spec seção 5.

**4. Botão de cancelamento com confirmação** - Ação na página de gestão do evento, com confirmação explícita antes de executar; campos de edição ficam somente leitura após cancelado. Referência: spec seção 4.
