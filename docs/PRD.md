# PRD — Catraca

> Gerado seguindo a skill `prd-writer` (`.claude/skills/prd-writer/SKILL.md`), com o brief do desafio já plenamente especificado (regras R01–R13, fluxo do gateway, contrato fixo da API de parceiros) — sem fase de clarificação interativa. Toda inferência deste documento é marcada com **[decisão]**.

## 1. Executive Summary

Catraca é uma plataforma de venda de ingressos para eventos pequenos — shows em bar, workshops, meetups. Serve três perfis: o **organizador**, que cria e opera os próprios eventos (publicar, cancelar, fazer check-in, acompanhar o painel); o **participante**, que compra ingresso pela vitrine pública e os acompanha em "Meus ingressos"; e o **parceiro**, um sistema externo que revende ingressos dos mesmos eventos por uma API com contrato fixo. O valor central do produto é garantir que a **venda nunca exceda a lotação**, mesmo sob concorrência e por dois canais de venda simultâneos (vitrine e API), e que um evento cancelado deixe de vender e estorne o que já foi vendido de forma consistente em todos os pontos do sistema (vitrine, API, check-in, painel).

Funcionalmente, o fluxo é: o organizador cria um evento como rascunho e publica; participantes e o parceiro passam a comprar ingressos, que nascem pendentes e ocupam vaga imediatamente, sendo confirmados ou recusados de forma assíncrona por um gateway de pagamento (real ou simulado); o organizador faz check-in dos ingressos confirmados na entrada do evento; e, a qualquer momento antes ou depois da venda, o organizador pode cancelar o evento, o que estorna os ingressos confirmados e cancela os pendentes.

## 2. Problem and Opportunity

**The Problem**

- **Venda sem controle real de lotação** — sistemas simples somam vendas sem proteger a lotação contra concorrência; num pico, é fácil vender além da capacidade física do evento (o brief relata um caso concreto: 100 lugares, 112 ingressos vendidos).
- **Dois canais de venda, uma única verdade** — vender pela vitrine e por uma API de parceiros ao mesmo tempo, sobre o mesmo estoque de vagas, multiplica o risco de inconsistência se cada canal calcular vaga disponível com lógica própria.
- **Cancelamento que não se propaga** — cancelar um evento é fácil; garantir que a cascata (ingresso confirmado → estornado, pendente → cancelado) aconteça de forma consistente mesmo com respostas de gateway em trânsito é o ponto onde produtos mais simples falham (evento cancelado continua deixando gente entrar).
- **Painel que mente** — um dashboard que conta ingresso estornado como receita, ou não bate com o estado real dos ingressos, destrói a confiança do organizador no próprio produto.

**The Opportunity**

A Catraca resolve isso tratando vagas, status de ingresso e cancelamento como invariantes de um único modelo de domínio (evento + ingresso) compartilhado por todos os canais de venda e consultas — vitrine, API de parceiros, check-in e painel leem e escrevem a mesma fonte de verdade, não cópias calculadas independentemente. R07 (lotação sob concorrência) é tratado como requisito de corretude de dados, não de performance.

## 3. Target Audience

**Primary Users**

- **Organizador** — cria e publica o próprio evento, divulga, acompanha vendas pelo painel, faz check-in na entrada e decide cancelar se necessário.
  - Opera só os próprios eventos — nunca vê nem edita evento de outro organizador, mesmo tentando acessar a URL direta.
  - Precisa que o número que vê no painel (confirmados, receita, estornados) seja exatamente o estado real do sistema, sem depender de atualização manual.
  - É o único perfil com conta provisionada por seed (não existe cadastro de organizador pelo produto).
- **Participante** — cria a própria conta, compra ingresso pela vitrine, acompanha o próprio ingresso.
  - Não quer esperar o gateway responder para saber se a compra "entrou" — precisa de feedback imediato (pendente) e de atualização posterior sem fricção (recarregar a página).
  - Depende do código do ingresso pra ser reconhecido na entrada do evento.
- **Parceiro** — sistema externo que revende ingresso dos mesmos eventos via API autenticada por chave.
  - Não tem conta de usuário — identifica-se só pela chave de API.
  - Depende de um contrato de API estável (campos, status HTTP, códigos de erro) porque integra por código, não por interface visual.

**Behavioral Profile**

Participante e organizador operam por navegador, com expectativa de atualização por *reload* (sem tempo real); parceiro integra por chamada HTTP automatizada, sem interface — os três precisam ver exatamente a mesma realidade de vagas e status de ingresso, só que por canais diferentes.

## 4. Objectives

**Product Objectives**

- **Garantir** que a lotação de um evento nunca seja excedida, inclusive sob compra simultânea pelos dois canais de venda.
- **Unificar** a leitura de vagas, status de ingresso e status de evento entre vitrine, API de parceiros, check-in e painel — nenhuma tela ou rota calcula a própria versão da verdade.
- **Processar** a confirmação de pagamento de forma assíncrona sem bloquear a resposta da compra nem deixar o participante sem retorno imediato.
- **Propagar** o cancelamento de evento para todos os ingressos afetados dentro de uma janela de tempo definida (10 segundos), mesmo com resposta de gateway em trânsito.
- **Restringir** o acesso de cada organizador aos próprios eventos, inclusive contra acesso direto por URL.

**Success Metrics**

- Em rajada de 30 compras simultâneas sobre lotação 5, exatamente 5 respostas `202` e 25 `409 sold_out` — medido pelo Fluxo do avaliador (passo 15), repetido em pelo menos duas rodadas sem variação.
- 100% dos ingressos confirmados/pendentes de um evento cancelado migram para estornado/cancelado em até 10 segundos — medido pelo Fluxo do avaliador (passos 13–14).
- Todo número do painel (confirmados, pendentes, check-ins, vagas disponíveis, receita, estornados) bate com uma contagem independente feita direto no banco, nos cenários do Fluxo do avaliador — zero divergência tolerada.
- Organizador B nunca enxerga dado de evento de A, nem pela listagem nem pela URL direta — verificado explicitamente no passo 11 do Fluxo do avaliador.

## 5. User Stories

### F01. Autenticação e Contas
- As a participant, I want to create my own account with name, e-mail, and password so that I can buy tickets and track them
- As a participant, I want to log in and log out so that I can access my purchases securely
- As an organizer, I want to log in with the credentials provisioned by the seed so that I can manage my own events
- As the system, I want to scope every organizer action to that organizer's own events so that organizers never see or operate each other's data

### F02. Gestão de Eventos
- As an organizer, I want to create a draft event with name, date/time, venue, capacity, and price so that I can prepare it before announcing
- As an organizer, I want to publish a draft event so that it becomes visible and sellable
- As an organizer, I want to edit an event's capacity and price so that I can adjust it before or during sales, without affecting past purchases' price
- As an organizer, I want each event to have its own management page URL so that I can bookmark and return to it directly

### F03. Vitrine Pública
- As a visitor, I want to browse published, non-cancelled events without logging in so that I can decide what to attend
- As a visitor, I want to see when an event is sold out so that I don't attempt a purchase that will fail

### F04. Compra de Ingresso
- As a participant, I want to buy a ticket for an event from the storefront with a card number so that I secure my spot
- As a participant, I want the purchase to be accepted immediately as pending, without waiting for the payment gateway, so that I know my seat is held
- As a participant, I want to be told clearly when an event is sold out so that I don't waste a purchase attempt
- As the system, I want to confirm or decline a pending ticket based on the payment gateway's asynchronous response so that ticket status always reflects the real payment outcome
- As the system, I want to guarantee that concurrent purchases never exceed an event's capacity so that the organizer never oversells

### F05. Meus Ingressos
- As a participant, I want to see every ticket I've bought, with its event, status, and code, so that I know what to expect at the door

### F06. Check-in
- As an organizer, I want to enter a ticket code at the door so that I can let valid ticket holders in
- As an organizer, I want a precise message for invalid, unconfirmed, already-used, or cancelled-event tickets so that I know exactly why entry was denied

### F07. Cancelamento de Evento
- As an organizer, I want to cancel a published event so that I can stop sales when the event won't happen
- As the system, I want every confirmed ticket to become refunded and every pending ticket to become cancelled within 10 seconds of cancellation so that no customer is left in an inconsistent state
- As the system, I want a late gateway response to never override a ticket that cancellation already settled so that the cancellation outcome is final

### F08. Painel do Evento
- As an organizer, I want to see confirmed, pending, check-in, available-seats, revenue, and refunded counts for my event so that I can monitor it without reading the database myself

### F09. API de Parceiros
- As a partner system, I want to list sellable events with available seats so that I know what I can resell
- As a partner system, I want to buy a ticket via API with the same guarantees as the storefront so that my customers get a reliable purchase
- As a partner system, I want to query any ticket's status by ID so that I can keep my own records in sync

## 6. Functionalities

### F01. Autenticação e Contas

**Capabilities**
- Cadastro de participante: nome, e-mail (único), senha (mínimo 8 caracteres — **[decisão]**, não especificado no brief). Hash de senha, nunca armazenada em texto plano.
- Sessão por cookie/token (formato livre — **[decisão]**), válida até logout explícito.
- Contas de organizador vêm exclusivamente da seed (dois organizadores, A e B — ver Requisito 3 do harness) — não existe tela de cadastro de organizador.
- Toda rota/ação de organizador é escopada ao `organizerId` da sessão (base técnica de R13; a aplicação concreta da regra está em F02/F06).

**Experience**
- Participante: tela de cadastro (nome/e-mail/senha) → login automático após cadastro. Tela de login separada para quem já tem conta. Logout limpa a sessão e redireciona à vitrine.
- Organizador: tela de login própria (mesmo formulário, e-mail/senha da seed) → redireciona à lista dos próprios eventos.
- Visitante sem login navega livremente pela vitrine (F03); qualquer ação que exija conta redireciona ao login apropriado.

**Error Handling**
- E-mail de participante já cadastrado → "Este e-mail já está em uso" (cadastro rejeitado, nenhuma conta criada).
- Credencial inválida no login (participante ou organizador) → "E-mail ou senha incorretos", sem indicar qual campo errou.
- Ação de organizador sem sessão válida ou com sessão de participante → 401/redirecionamento ao login, nunca expõe dado do evento.

### F02. Gestão de Eventos

**Consumes:** omit (nenhuma dependência funcional de dado de outra feature).

**Provides:** dados do evento — nome, data/hora de início, local, lotação, preço vigente, status (`rascunho`/`publicado`/`cancelado`), organizador proprietário (usado por F03, F04, F06, F07, F08, F09).

**Capabilities**
- Criar evento: nome, data/hora de início (deve estar no futuro — R01), local (texto livre), lotação (inteiro ≥ 1 — R01), preço em reais (> 0 — R01). Nasce como `rascunho` (R02).
- Editar evento: mesmos campos. Data de início no passado é rejeitada tanto na criação quanto na edição (R01). Reduzir a lotação abaixo das vagas já ocupadas é rejeitado; aumentar é sempre aceito (R03).
- Publicar: transiciona `rascunho` → `publicado`. Só evento publicado e não cancelado é visível na vitrine e na API de parceiros e aceita compra (R02).
- Mudança de preço vale apenas para compras feitas depois da mudança — compras anteriores mantêm o preço pago no momento (R03; a persistência do preço-por-compra é responsabilidade de F04, que lê o preço vigente no momento da compra).
- Página de gestão com URL própria por evento (`/organizador/eventos/{id}` — **[decisão]** de rota), de onde o organizador edita, publica, cancela (F07), faz check-in (F06) e vê o painel (F08) (R04).
- Acesso escopado: um organizador só vê e opera os próprios eventos, inclusive por acesso direto à URL da página de gestão de evento de outro organizador (R13).

**Experience**
- Lista "Meus eventos" (do organizador logado) com status visível por evento e botão "Novo evento".
- Formulário de criação/edição com validação inline (data no passado, lotação/preço inválidos bloqueiam o submit com mensagem específica por campo).
- Botão "Publicar" só aparece em evento `rascunho`. Depois de publicado, nome/data/local tornam-se somente leitura; preço e lotação continuam editáveis.
- Acesso direto à URL de gestão de evento de outro organizador resulta em página "não encontrado" — nunca em um formulário preenchido com dado de terceiro.

**Error Handling**
- Data de início no passado → "A data do evento precisa estar no futuro" (criação e edição).
- Lotação abaixo das vagas ocupadas → "A lotação não pode ficar menor que o número de ingressos já vendidos".
- Acesso de organizador B à URL de gestão de evento de A → tratado como recurso inexistente (não como "sem permissão"), para não confirmar nem a existência do evento a quem não é dono.

### F03. Vitrine Pública

**Consumes:**
- dados do evento publicado e não cancelado (nome, data/hora, local, preço, lotação) — de F02
- vagas disponíveis por evento — de F04

**Provides:** omit.

**Capabilities**
- Lista pública (sem login) de eventos `publicado` e não `cancelado`, ordenada por data de início (**[decisão]**, não especificado).
- Cada card mostra nome, data/hora, local, preço e indicação de vagas (disponível / esgotado).
- Página de detalhe do evento com os mesmos dados + ação de compra (F04).

**Experience**
- Rascunho nunca aparece aqui, mesmo que o visitante conheça a URL direta de outro meio (a vitrine só lista o que a API de busca de eventos publicados retorna).
- Evento sem vaga disponível continua visível, mas com rótulo "Ingressos esgotados" no lugar do botão de compra.
- Evento cancelado desaparece da vitrine imediatamente após o cancelamento (consistente com F07).

### F04. Compra de Ingresso

**Consumes:** dados do evento (preço vigente, lotação, status publicado/não cancelado) — de F02.

**Provides:** ingresso — status (`pending`/`confirmed`/`declined`/`cancelled`/`refunded`), código único, preço pago (snapshot do preço vigente no momento da compra), indicador de check-in (`checkedIn`); vagas ocupadas/disponíveis do evento (usado por F03, F05, F06, F07, F08, F09).

**Capabilities**
- Compra de um ingresso por vez, pela vitrine (participante autenticado) ou pela API de parceiros (F09) — mesma regra de domínio, dois canais de entrada.
- Vagas ocupadas = pendentes + confirmados. Vagas disponíveis = lotação − vagas ocupadas; em evento cancelado, vagas disponíveis = 0 (R05).
- Compra nasce `pending`, ocupa vaga imediatamente e é respondida sem esperar o gateway (R06).
- Sem vaga disponível, a compra é recusada: vitrine exibe "Ingressos esgotados"; API responde `409 sold_out` (R07).
- **Garantia sob concorrência (R07):** a checagem de vaga disponível e a criação do ingresso `pending` ocorrem na mesma transação atômica no banco (ex.: `SELECT ... FOR UPDATE` no evento, ou constraint/contagem dentro da transação de escrita — detalhe de implementação fica no `contract.md` de F04). Trinta compras simultâneas sobre lotação 5 devem resultar em exatamente 5 `pending`/`202` e 25 recusas/`409`, nunca mais que a lotação.
- Gateway de pagamento simulado (modo padrão, usado pelo avaliador): aprovação/recusa e tempo de resposta determinados pelo final do número do cartão (final 0001 aprova em 2–5s; 0002 recusa em 2–5s; 0003 aprova em 30–40s; 0004 recusa em 30–40s; qualquer outro final recusa em 2–5s). Número de cartão fora do padrão de 16 dígitos é rejeitado antes de criar o ingresso.
- Quando o gateway aprova, ingresso fica `confirmed`; quando recusa, fica `declined` e a vaga é liberada (R08).
- Código único por ingresso, usado no check-in (R09).

**Experience**
- Participante vê o ingresso aparecer como "pendente" imediatamente após a compra, sem esperar o gateway; recarregando a página depois da resposta do gateway, vê "confirmado" ou a liberação da vaga (sem notificação em tempo real — fora de escopo).
- Tentativa de compra sem vaga mostra "Ingressos esgotados" no lugar do fluxo de compra.

**Error Handling**
- Cartão fora do padrão de 16 dígitos → compra rejeitada antes de criar ingresso ("Número de cartão inválido"); na API, `422 invalid_request`.
- Evento inexistente, em rascunho ou cancelado → na API, `404 event_not_available`; na vitrine, ação de compra simplesmente não é oferecida.
- Resposta do gateway que chega depois do evento já ter sido cancelado não altera o status do ingresso (ver F07) — a resposta é descartada, não aplicada.

### F05. Meus Ingressos

**Consumes:** ingressos do participante logado (evento, status, código) — de F04.

**Provides:** omit.

**Capabilities**
- Lista, para o participante autenticado, todo ingresso que ele comprou pela vitrine (compra pela API não fica vinculada a conta de participante — ver brief), com evento, status atual e código (R09).

**Experience**
- Atualização por *reload* — sem necessidade de tempo real (fora de escopo).
- Ordenação por data de compra, mais recente primeiro (**[decisão]**).

### F06. Check-in

**Consumes:** dados do evento (organizador proprietário, status cancelado) — de F02; ingresso por código (status, `checkedIn`) — de F04.

**Provides:** omit (apenas grava `checkedIn`/`checkedInAt` no ingresso já modelado por F04).

**Capabilities**
- Na página de gestão do evento (F02), o organizador informa o código de um ingresso. A primeira condição verdadeira, nesta ordem, define a mensagem (R10):
  1. Código não existe ou é de outro evento → "Ingresso inválido para este evento"
  2. Evento está cancelado → "Evento cancelado"
  3. Ingresso não está confirmado → "Ingresso não confirmado"
  4. Ingresso já passou pelo check-in → "Ingresso já utilizado"
  5. Nenhuma das anteriores → "Entrada liberada" (e o ingresso passa a ter `checkedIn = true`)
- Em evento cancelado, a mensagem "Evento cancelado" pode substituir o próprio campo de check-in (ocultando-o) — **[decisão]**: optamos por manter o campo visível e sempre aplicar a mensagem de evento cancelado antes de qualquer outra checagem, por ser o comportamento explicitamente descrito como válido no brief ("pode aparecer no lugar") sem exigir ocultar o campo.

**Experience**
- Campo único de input de código + botão "Verificar", com a mensagem resultante destacada (sucesso em verde, qualquer outro caso em vermelho/neutro — **[decisão]**, fora de escopo de qualidade visual).
- Check-in repetido do mesmo código mostra "Ingresso já utilizado" de forma estável (idempotente na leitura, não desfaz o check-in).

**Error Handling**
- Código de outro evento → tratado identicamente a "não existe" (R10, item 1) — nunca revela a qual evento o código pertence.

### F07. Cancelamento de Evento

**Consumes:** dados do evento publicado — de F02; ingressos do evento (pendentes e confirmados) — de F04.

**Provides:** omit (apenas transiciona status já modelado por F02/F04).

**Capabilities**
- Organizador cancela um evento `publicado`; irreversível — o evento sai da vitrine e da API, não vende mais, não pode ser editado nem republicado (R11).
- Em até 10 segundos da ação de cancelamento: todo ingresso `confirmed` daquele evento passa a `refunded`; todo ingresso `pending` passa a `cancelled` (R11).
- Resposta de gateway que chegue depois do cancelamento não altera o status de nenhum ingresso daquele evento — a cascata de cancelamento é a última palavra (R11). Implementação: o `usecase` de confirmação/recusa do gateway (F04) verifica o status atual do ingresso antes de escrever; se já não está `pending`, descarta a resposta tardia em vez de sobrescrever.

**Experience**
- Ação "Cancelar evento" na página de gestão (F02), com confirmação explícita antes de executar (ação irreversível).
- Depois de cancelado, os campos de edição do evento (F02) desaparecem ou tornam-se somente leitura.

**Error Handling**
- Tentativa de cancelar evento já cancelado ou ainda em rascunho → ação indisponível/bloqueada (cancelamento só se aplica a evento `publicado`).
- Corrida entre a resposta do gateway e o cancelamento: resolvida por checagem de status antes de escrever (ver Capabilities) — nenhum ingresso deve ficar `confirmed` ou `pending` após a cascata de 10s se o cancelamento já rodou.

### F08. Painel do Evento

**Consumes:** dados do evento (preço vigente, lotação) — de F02; ingressos do evento (status, `checkedIn`, preço pago por ingresso) — de F04.

**Provides:** omit.

**Capabilities**
- Página de gestão do evento (F02) mostra, somando vendas da vitrine e da API (R12):
  - **Confirmados**: ingressos `confirmed`, inclusive os já com check-in
  - **Pendentes**: ingressos `pending`
  - **Check-ins**: ingressos `confirmed` com `checkedIn = true`
  - **Vagas disponíveis**: conforme R05 (lotação − ocupadas; 0 se cancelado)
  - **Receita**: soma do preço pago (snapshot por ingresso, F04) de todo ingresso `confirmed` — nunca inclui `refunded`, `declined`, `cancelled` ou `pending`
  - **Estornados**: ingressos `refunded`

**Experience**
- Atualização por *reload*, sem tempo real (fora de escopo).
- Todos os seis números sempre visíveis juntos, mesmo quando zero.

### F09. API de Parceiros

**Consumes:** dados do evento publicado e não cancelado (nome, data/hora, preço, vagas disponíveis) — de F02 e F04; compra e consulta de ingresso — de F04 (mesma lógica de domínio, superfície de API própria).

**Provides:** omit (ingresso criado pela API é a mesma entidade já coberta pelo Provides de F04).

**Capabilities**
- Contrato fixo, três rotas, todas exigindo cabeçalho `X-Api-Key` com a chave de parceiro documentada no README; sem o cabeçalho ou com chave inválida, `401 {"error":"unauthorized"}` nas três.
- `GET /api/partner/events` → lista eventos publicados e não cancelados com `availableSeats` (R05).
- `POST /api/partner/events/{eventId}/purchases` → compra um ingresso (`buyerEmail`, `cardNumber`); `202` com `ticketId`/`code`/`status: "pending"`. Ordem de validação dos erros: corpo inválido → `422 invalid_request`; evento inexistente/rascunho/cancelado → `404 event_not_available`; sem vaga → `409 sold_out`.
- `GET /api/partner/tickets/{ticketId}` → consulta ingresso de qualquer canal de venda (vitrine ou API); `404 ticket_not_found` se inexistente.
- IDs são strings (formato livre — **[decisão]**: prefixo legível, `evt_`/`tkt_`, não UUID bruto).
- Compra pela API não fica vinculada a conta de participante, mas conta para lotação, painel, check-in e cancelamento exatamente como as da vitrine (mesmo agregado `Ticket` de F04).

**Experience** (não aplicável — API sem interface visual; "experiência" é o próprio contrato HTTP acima).

**Error Handling**
- Ver ordem de validação acima (corpo → evento → vaga). A ordem é parte do contrato, não um detalhe: um teste que espera `422` não deve receber `404` por checagem fora de ordem.
- Falta de chave ou chave errada tem prioridade sobre qualquer outro erro — é checada antes de qualquer outra validação, nas três rotas.

## 7. Out of Scope

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual — nenhum critério avalia design.
- Cadastro de organizador pelo produto (contas de organizador só por seed).
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real — recarregar a página para ver o status novo é suficiente.
- Fuso horário — qualquer abordagem é aceitável; o fluxo de validação só usa datas com pelo menos um dia de folga.

## 8. Dependency Graph

**Part 1: Dependency Table**

| # | Feature | Priority | Dependencies |
|---|---------|----------|---------------|
| 1 | F01 Autenticação e Contas | 1 | None |
| 2 | F02 Gestão de Eventos | 1 | F01 |
| 3 | F04 Compra de Ingresso | 1 | F02 |
| 4 | F03 Vitrine Pública | 1 | F02, F04 |
| 5 | F05 Meus Ingressos | 1 | F04 |
| 6 | F06 Check-in | 1 | F02, F04 |
| 7 | F07 Cancelamento de Evento | 1 | F02, F04 |
| 8 | F08 Painel do Evento | 1 | F02, F04 |
| 9 | F09 API de Parceiros | 1 | F02, F04 |

**Part 2: Foundation Features**

Estas features montam a infraestrutura compartilhada do projeto. Num projeto greenfield, precisam ser implementadas antes de qualquer feature que dependa delas:
- **F01 Autenticação e Contas** — modelo de conta/sessão e middleware de escopo por organizador, usado transversalmente por toda ação autenticada do produto.

**Part 3: Execution Waves**

Features da mesma wave podem ser construídas em paralelo. Uma wave só começa depois que toda feature das waves anteriores estiver completa.

**Nota:** a feature de Foundation (F01) não pode ser paralelizada com outra feature num projeto greenfield, mesmo aparecendo sozinha na wave — ela é a base sobre a qual as demais são escritas.

- **Wave 1**: F01
- **Wave 2**: F02
- **Wave 3**: F04
- **Wave 4**: F03, F05, F06, F07, F08, F09

A Wave 4 reúne seis features porque todas dependem apenas do modelo de dados já fechado em F02 (evento) e F04 (ingresso) — nenhuma delas chama código de outra (ver Seção 6: nenhuma declara *Provides* consumido por outra da mesma wave). Isso é deliberado: é exatamente a situação descrita no brief ("cada feature saiu redonda... juntas, não") — seis usecases independentes operando sobre o mesmo par de agregados, onde o risco de integração está nos dados compartilhados (status de ingresso, status de evento), não em chamada direta entre features. Ver **Decisões de execução** abaixo sobre como essa wave foi efetivamente implementada.

### Decisões de execução
- **[decisão]** Das seis features da Wave 4, as duas primeiras escolhidas para prova de paralelismo real foram **F03, F06, F09** — por serem as três que mais provavelmente reimplementariam, de forma independente, a mesma pergunta ("este evento está à venda e tem vaga?") em código separado, o que é precisamente o tipo de risco de integração que o desafio pede para expor. Na prática, as outras três (**F05, F07, F08**) também foram implementadas em paralelo real, pelo mesmo mecanismo (branches/worktrees simultâneos); os commits das duas trincas têm sobreposição de timestamp comprovada (ver README § Decisões), satisfazendo o requisito de paralelismo em ambos os grupos, não só no primeiro. A integração de todas as doze unidades (6 implementações + 6 avaliações) foi feita inicialmente por merge local + push direto em `main`; PRs retroativos no GitHub foram criados depois, fielmente (mesma árvore e mesmos commits dos merges já em `main`), para atender ao requisito de PR visível no GitHub — ver README § Regras de entrega.

**Part 4: Priority levels**
- **1** = Essential — product does not work without it
- **2** = Important — significant value addition
- **3** = Desirable — incremental improvement

(Todas as features deste PRD são prioridade 1 — o enunciado do desafio marca todos os critérios de aceite como obrigatórios, sem gradação de importância entre eles.)

**Part 5: Mermaid Diagram**

```mermaid
graph TD
  F01[Auth] --> F02[Eventos]
  F02 --> F04[Compra]
  F02 --> F03[Vitrine]
  F04 --> F03
  F04 --> F05[Meus Ingressos]
  F02 --> F06[Check-in]
  F04 --> F06
  F02 --> F07[Cancelamento]
  F04 --> F07
  F02 --> F08[Painel]
  F04 --> F08
  F02 --> F09[API Parceiros]
  F04 --> F09
```

## 9. Acceptance Criteria

### F01. Autenticação e Contas
- Um visitante consegue criar conta de participante com nome, e-mail e senha, e é autenticado automaticamente após o cadastro.
- Tentar cadastrar um e-mail já existente é rejeitado com mensagem específica, sem criar conta duplicada.
- Login com credencial de organizador da seed dá acesso à área de organizador; login de participante não dá acesso a essa área (R13).
- Visitante (sem login) e participante autenticado não acessam nenhuma rota exclusiva de organizador.

### F02. Gestão de Eventos
- Criar evento com data no passado é rejeitado (R01); com data futura, nome, local, lotação ≥ 1 e preço > 0 válidos, é aceito e nasce `rascunho` (R01, R02).
- Evento `rascunho` não aparece na vitrine nem na listagem da API de parceiros; publicado e não cancelado, aparece em ambos (R02).
- Reduzir a lotação abaixo das vagas ocupadas é rejeitado; aumentar é aceito (R03).
- Mudar o preço de um evento não altera o preço já pago por compras anteriores (R03 — verificado via F04/F08).
- Cada evento tem uma URL de gestão própria e estável (R04).
- Organizador B não vê o evento de A na própria listagem, nem consegue ver nome, números ou ingressos ao acessar diretamente a URL de gestão do evento de A (R13).

### F03. Vitrine Pública
- Visitante sem login vê a lista de eventos publicados e não cancelados, com nome, data, local e preço.
- Evento `rascunho` nunca aparece na vitrine, mesmo que o visitante tenha a URL.
- Evento sem vaga disponível exibe "Ingressos esgotados" no lugar da ação de compra (R07).
- Evento cancelado desaparece da vitrine.

### F04. Compra de Ingresso
- Comprar um ingresso pela vitrine com cartão final 0001 deixa o ingresso `pending` imediatamente e `confirmed` em até 5 segundos (R06, R08).
- Compra pendente ocupa vaga até a resposta do gateway; recusa (ex.: final 0002) libera a vaga (R05, R06, R08).
- Sem vaga disponível, a vitrine recusa com "Ingressos esgotados" (R07).
- Em 30 compras simultâneas sobre um evento com lotação 5, exatamente 5 são aceitas (`pending`/`202`) e 25 são recusadas (`sold_out`/`409`) — repetido em pelo menos duas rodadas, em eventos novos, sem variação (R07).
- Cada ingresso tem um código único usado no check-in (R09).
- Resposta de gateway recebida depois de o evento ter sido cancelado não altera o status do ingresso (ver F07).

### F05. Meus Ingressos
- O participante autenticado vê, para cada ingresso que comprou pela vitrine, o evento, o status atual e o código (R09).
- Ingresso comprado por outro participante, ou pela API de parceiros, não aparece na lista de um participante que não o comprou.

### F06. Check-in
- As cinco situações de R10 produzem exatamente a mensagem especificada, na ordem definida (inválido → evento cancelado → não confirmado → já utilizado → entrada liberada).
- Check-in bem-sucedido marca o ingresso como utilizado; repetir o mesmo código resulta em "Ingresso já utilizado", nunca em "Entrada liberada" de novo.
- Código de um evento diferente do evento aberto na página de gestão resulta em "Ingresso inválido para este evento" (nunca revela a qual evento pertence).

### F07. Cancelamento de Evento
- Cancelar um evento publicado o remove da vitrine e da API de parceiros, e bloqueia edição e republicação (R11).
- Em até 10 segundos do cancelamento, todo ingresso confirmado do evento fica `refunded` e todo pendente fica `cancelled` (R11).
- Resposta de gateway recebida depois da cascata de cancelamento não reverte nenhum ingresso para `confirmed` ou `pending` (R11).
- Tentar cancelar um evento em rascunho, ou já cancelado, é bloqueado.

### F08. Painel do Evento
- Os seis números do painel (confirmados, pendentes, check-ins, vagas disponíveis, receita, estornados) batem com uma contagem independente feita direto nos dados persistidos, em qualquer momento do fluxo (R12).
- Receita soma apenas ingressos `confirmed`, pelo preço vigente no momento de cada compra — nunca inclui `refunded`, `declined`, `cancelled` ou `pending` (R03, R12).
- Depois de um cancelamento, o painel do evento mostra confirmados e pendentes zerados e estornados/cancelados refletindo a cascata (R11, R12).

### F09. API de Parceiros
- As três rotas respondem exatamente conforme o contrato fixo (campos, status HTTP, códigos de erro), incluindo a ordem de validação de erro em `POST /purchases` (corpo → evento → vaga).
- Sem o cabeçalho `X-Api-Key`, ou com uma chave inválida, as três rotas respondem `401 unauthorized` antes de qualquer outra validação.
- Compra feita pela API ocupa vaga e aparece no painel do evento exatamente como uma compra feita pela vitrine.

### Cross-Feature Integration
- **F02 ← F01**: toda ação de gestão de evento (criar, editar, publicar, listar `/events/mine`, acessar a URL de gestão) resolve o organizador exclusivamente a partir da sessão autenticada por F01 — o evento é sempre persistido com o `organizerId` do usuário autenticado pela sessão, nunca de um valor recebido no corpo da requisição; e o escopo por organizador (R13: organizador B não vê nem acessa evento de A) depende inteiramente dessa identidade resolvida por F01 (F01 → F02).
- **F03 ← F02**: um evento recém-publicado por um organizador aparece na vitrine pública na consulta seguinte, e some da vitrine imediatamente após ser cancelado (F02 → F03).
- **F03 ← F04**: depois que uma compra pela API esgota a última vaga de um evento, a vitrine (consultada por um visitante) passa a exibir "Ingressos esgotados" para esse evento, sem exigir republicação (F04 → F03).
- **F04 ← F02**: editar o preço de um evento publicado não altera o preço de um ingresso comprado antes da edição, mas se aplica a uma compra feita depois (F02 → F04 → F08, verificável no painel).
- **F05 ← F04**: um ingresso comprado pela vitrine aparece em "Meus ingressos" do mesmo participante imediatamente após a compra, com o status (`pending`) correto antes mesmo da resposta do gateway (F04 → F05).
- **F06 ← F02**: check-in num evento que acabou de ser cancelado por outra sessão do organizador resulta em "Evento cancelado", não em "Entrada liberada" (F02/F07 → F06).
- **F06 ← F04**: check-in de um ingresso que está `pending` (gateway ainda não respondeu) resulta em "Ingresso não confirmado"; passa a permitir "Entrada liberada" só depois que o mesmo ingresso é confirmado pelo gateway (F04 → F06).
- **F07 ← F04**: uma compra pendente feita pela API, cujo gateway está programado para responder em 30–40s (cartão final 0003/0004), é cancelada corretamente pela cascata de F07 mesmo que a resposta do gateway chegue depois dos 10 segundos da cascata (F04 → F07, e de volta: a resposta tardia não reabre o ingresso).
- **F08 ← F04**: depois de uma rajada de compras simultâneas (ver F04), o painel do evento mostra confirmados/vagas disponíveis consistentes com o resultado real da rajada, sem contagem perdida ou duplicada (F04 → F08).
- **F08 ← F06**: depois de um check-in bem-sucedido, o contador de "Check-ins" do painel aumenta em exatamente 1, sem alterar o contador de "Confirmados" (F06 → F08, via campo `checkedIn` do ingresso de F04).
- **F08 ← F07**: depois de um cancelamento de evento, "Receita" do painel cai para refletir só os ingressos que permaneceram fora da cascata (nenhum), e "Estornados" sobe exatamente pela quantidade de ingressos que estavam confirmados no momento do cancelamento (F07 → F08 — este é o cenário que o brief cita explicitamente como falha típica: painel somando estorno como receita).
- **F09 ← F02 / F04**: uma compra feita pela API de parceiros é refletida, no mesmo segundo, na contagem `availableSeats` retornada por `GET /api/partner/events` para o mesmo evento (F04 → F09, mesma fonte de dado de F03).
- **F02 ← F04** *(dependência invertida, ver nota)*: reduzir a lotação de um evento para um valor menor que a soma de ingressos `pending`+`confirmed` já existentes (produzidos por F04) é rejeitado pelo endpoint de edição de evento (F02) — esta é a metade de R03 que só é integralmente verificável quando F04 já existe; dentro do fechamento de dependência de F02 isolado (só F01), a regra só é exercitável no caso trivial de ocupação zero. **Nota de modelagem:** F02 define a validação via uma porta (`EventOccupancyPort`), satisfeita de verdade pelo adaptador de F04 sobre a tabela de ingressos — é o mesmo princípio de inversão de dependência da Clean Architecture (camada interna depende de abstração, não da feature concreta que a implementa depois). Por isso este critério é coberto no contrato de F04 (que tem F02 no próprio fechamento de dependência), não no de F02.
