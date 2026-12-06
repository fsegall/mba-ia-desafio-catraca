# Implementation Plan: Gestão de Eventos (F02)

**Prerequisites:**
- F01 implementada (sessão e `requireOrganizer` disponíveis)
- Postgres acessível via `DATABASE_URL`

### Stage 1: Modelo de dados e domínio

**1. Modelo `Event` no Prisma** - Adicionar a tabela com o ciclo de vida de status e o vínculo com o organizador. Gerar e aplicar a migração. Referência: spec seção 6.

**2. Entidade de domínio e porta de ocupação** - Criar a entidade `Event` com suas invariantes de criação/edição e a interface `EventOccupancyPort`, sem adaptador real nesta feature. Referência: spec seções 2–3.

### Stage 2: Casos de uso

**3. Criar e editar evento** - Casos de uso de criação (sempre `draft`) e edição, incluindo a regra de campo imutável pós-publicação e a checagem de lotação contra a porta de ocupação. Referência: spec seções 3–5.

**4. Publicar evento** - Caso de uso de transição `draft` → `published`, rejeitando qualquer outra transição. Referência: spec seção 5.

**5. Listagem e detalhe escopados** - Casos de uso de "meus eventos" e de detalhe por ID, ambos filtrando por organizador autenticado e respondendo como recurso inexistente quando o evento não pertence a ele. Referência: spec seções 3 e 5.

### Stage 3: Infraestrutura e HTTP

**6. Repositório Prisma** - Implementar o repositório de `Event` sobre o modelo do Stage 1, com as queries já escopadas por organizador quando aplicável. Referência: spec seção 4.

**7. Rotas** - Expor as cinco rotas sob o guard de organizador, mapeando os códigos de erro de validação, transição inválida e recurso não encontrado. Referência: spec seção 5.

### Stage 4: Frontend

**8. Lista e formulário de criação** - Página "meus eventos" e formulário de criação, com validação inline dos campos. Referência: spec seção 4.

**9. Página de gestão do evento** - Página por evento com os dados e a edição; estruturada para hospedar check-in, cancelamento e painel sem implementar a lógica dessas três (entregues por F06/F07/F08). Referência: spec seção 4 e `docs/PRD.md` § F02.
