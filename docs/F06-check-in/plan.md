# Implementation Plan: Check-in (F06)

**Prerequisites:**
- F02 implementada (evento, guard de organizador proprietário)
- F04 implementada (ticket, código, status)

### Stage 1: Caso de uso

**1. Cadeia de verificação de check-in** - Caso de uso que aplica as cinco condições de R10 em ordem fixa como guardas sequenciais, gravando `checkedIn`/`checkedInAt` apenas no caso de sucesso. Referência: spec seções 2–4.

### Stage 2: Rota e frontend

**2. Rota autenticada** - Expor a rota sob o guard de organizador proprietário já usado por F02. Referência: spec seção 5.

**3. Campo de check-in na página de gestão** - Campo de código + botão "Verificar" na página de gestão do evento (F02), com a mensagem resultante destacada. Referência: spec seção 4.
