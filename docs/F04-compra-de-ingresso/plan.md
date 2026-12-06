# Implementation Plan: Compra de Ingresso (F04)

**Prerequisites:**
- F02 implementada (evento publicado, preço vigente, porta de ocupação a implementar)
- Postgres acessível via `DATABASE_URL`, com suporte a transação explícita (`SELECT ... FOR UPDATE`)

### Stage 1: Modelo de dados e domínio

**1. Modelo `Ticket` no Prisma** - Adicionar a tabela com o ciclo de status completo (incluindo os valores que só F06/F07 produzem) e o preço pago por compra. Gerar e aplicar a migração. Referência: spec seção 6.

**2. Entidade de domínio e gerador de código** - Criar a entidade `Ticket` e o gerador de código único de 8 caracteres usado no check-in. Referência: spec seção 4.

### Stage 2: Garantia de concorrência e caso de uso de compra

**3. Transação de criação com checagem de ocupação** - Implementar a criação do ingresso pendente dentro de uma única transação que trava a linha do evento, conta a ocupação real a partir dos ingressos existentes, e só insere o novo ingresso se houver vaga. Referência: spec seções 3 e 6.

**4. Caso de uso de compra** - Caso de uso que valida o número do cartão e a disponibilidade do evento antes de delegar à transação do Stage 2, e agenda o processamento assíncrono do gateway. Projetar a assinatura para ser chamável tanto pela rota HTTP da vitrine quanto, em processo, pela feature de API de parceiros. Referência: spec seções 3–5.

### Stage 3: Gateway simulado e resolução assíncrona

**5. Simulador de gateway de pagamento** - Implementar a decisão de aprovação/recusa e o atraso de resposta a partir dos últimos dígitos do cartão, com um modo acelerado controlável por configuração para uso em ambiente de teste. Referência: spec seção 3.

**6. Resolução do desfecho do gateway** - Caso de uso que aplica o resultado (confirmar ou recusar) a um ingresso, agindo apenas quando o ingresso ainda está pendente — qualquer outro estado no momento da resolução é ignorado sem erro. Referência: spec seção 4.

### Stage 4: Integração com F02 e exposição HTTP

**7. Adaptador real da porta de ocupação de F02** - Implementar a porta declarada em F02 (`EventOccupancyPort`) usando a contagem real de ingressos, e conectar o adaptador no composition root, substituindo a ausência de implementação daquela feature. Referência: spec seções 2–3.

**8. Rota de compra da vitrine** - Expor a rota autenticada por sessão de participante, reaproveitando o caso de uso do Stage 2 e traduzindo os erros de domínio para o formato de resposta desta rota. Referência: spec seção 5.
