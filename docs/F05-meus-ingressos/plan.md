# Implementation Plan: Meus Ingressos (F05)

**Prerequisites:**
- F01 implementada (sessão de participante)
- F04 implementada (tickets com `participantId`)

### Stage 1: Caso de uso e rota

**1. Listagem de ingressos do participante** - Caso de uso que busca tickets por `participantId` autenticado, ordenados por data de compra descendente, com os dados do evento associado. Referência: spec seções 2 e 4.

**2. Rota autenticada** - Expor a rota sob o guard de sessão de participante. Referência: spec seção 5.

### Stage 2: Frontend

**3. Página "Meus ingressos"** - Lista com evento, status e código por ingresso. Referência: spec seção 4.
