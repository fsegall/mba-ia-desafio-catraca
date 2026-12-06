# Implementation Plan: Painel do Evento (F08)

**Prerequisites:**
- F02 implementada (evento, preço vigente, guard de organizador proprietário)
- F04 implementada (tickets, preço pago por ingresso)

### Stage 1: Agregação

**1. Caso de uso de painel** - Caso de uso que lê todos os tickets de um evento e reduz às seis contagens de R12 numa única passada, incluindo a receita por preço pago snapshot e vagas disponíveis pelo mesmo cálculo de F03/F04. Referência: spec seções 2–4.

### Stage 2: Rota e frontend

**2. Rota autenticada** - Expor a rota sob o guard de organizador proprietário já usado por F02. Referência: spec seção 5.

**3. Bloco de seis números** - Seção na página de gestão do evento com os seis valores sempre visíveis juntos. Referência: spec seção 4.
