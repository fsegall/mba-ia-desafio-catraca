# Implementation Plan: Autenticação e Contas (F01)

**Prerequisites:**
- Postgres acessível via `DATABASE_URL` (provisionado por `scripts/init.sh`)
- `bcrypt` (ou equivalente) e um gerador de token criptográfico disponíveis como dependência do backend
- Ambiente já escaneado pelos gates (`npm run gates`) antes de declarar a feature pronta

### Stage 1: Modelo de dados e domínio

**1. Modelos `User` e `Session` no Prisma** - Adicionar as duas tabelas ao schema, com o papel do usuário e a relação de sessão. Gerar e aplicar a migração. Referência: spec seção 6.

**2. Entidades de domínio** - Criar as entidades `User` e `Session` com suas invariantes (normalização de e-mail, verificação de expiração de sessão) e os erros de domínio associados a conflito e autenticação inválida. Referência: spec seções 2 e 4.

### Stage 2: Casos de uso

**3. Cadastro de participante** - Caso de uso que valida unicidade de e-mail, aplica hash de senha e persiste a conta com papel de participante, criando a sessão inicial. Referência: spec seções 3–4.

**4. Login** - Caso de uso que resolve a conta por e-mail (qualquer papel), confere a senha e cria uma nova sessão. Referência: spec seções 3–4.

**5. Logout e resolução de sessão atual** - Casos de uso para remover uma sessão pelo token e para resolver o usuário autenticado a partir de um token, incluindo a checagem de expiração. Referência: spec seção 4.

### Stage 3: Infraestrutura e HTTP

**6. Repositórios Prisma** - Implementar os repositórios de `User` e `Session` sobre os modelos do Stage 1. Referência: spec seção 4.

**7. Hashing de senha e geração de token** - Implementar o adaptador de hash de senha e o gerador de token de sessão como peças isoladas e testáveis. Referência: spec seção 3.

**8. Rotas e middleware de autenticação** - Expor as quatro rotas (`register`, `login`, `logout`, `me`), lendo e definindo o cookie de sessão, e atualizar o middleware existente para popular o usuário autenticado na requisição. Criar os dois guards de papel usados pelas features seguintes. Referência: spec seções 4–5.

### Stage 4: Seed e frontend

**9. Seed de contas** - Criar o script de seed idempotente que garante a existência das duas contas de organizador e de uma conta de participante exigidas pelo harness (Requisito 3), reaproveitando os mesmos blocos de domínio usados no cadastro — entidade `User.create` + hash de senha + repositório — sem passar pela rota HTTP nem pelo caso de uso de cadastro (que é específico de participante e cria uma sessão a cada chamada, desnecessária aqui). Referência: spec seção 3 (convenção de seeding) e `AGENTS.md`.

**10. Telas de cadastro e login** - Construir as páginas de cadastro de participante e de login compartilhado (participante e organizador), com o client helper que fala com as quatro rotas e redireciona conforme o papel retornado. Referência: spec seção 4.
