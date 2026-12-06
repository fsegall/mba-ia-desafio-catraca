# Spec: Autenticação e Contas (F01)

Complexity: **medium** (multiple components, ~4 endpoints, DB schema change, cross-cutting integration — toda rota autenticada do produto depende disto).

## 1. Technical Overview

**What:** Modelo de conta único (`User`) com papel `participant` ou `organizer`, autenticação por e-mail/senha, sessão por token opaco em cookie HTTP-only, e o middleware de escopo que toda rota autenticada do produto (F02–F09) reutiliza.

**Why:** O produto tem dois perfis autenticados com jornadas diferentes (participante se cadastra; organizador só existe por seed) mas compartilham a mesma primitiva de sessão — modelar os dois como um único `User` com `role` evita duplicar o mecanismo de autenticação, e deixa o middleware de autorização (`requireParticipant` / `requireOrganizer`) simples: checar `role`, não checar "qual tabela".

**Scope:**
- Incluído: cadastro de participante, login/logout (participante e organizador), sessão por cookie, middleware de autenticação e de escopo por organizador (`req.user.id` como `organizerId`), seed de duas contas de organizador.
- Excluído: cadastro de organizador pelo produto (fora de escopo do PRD), autenticação da API de parceiros (chave estática, escopo de F09), recuperação de senha (fora de escopo do brief).

## 2. Architecture Impact

**Affected components:**
- `apps/backend/src/domain/user/` (novo) — entidade `User`, VO de senha, erros de domínio
- `apps/backend/src/domain/session/` (novo) — entidade `Session`
- `apps/backend/src/usecase/auth/` (novo) — register, login, logout, get-current-user
- `apps/backend/src/infra/persistence/` (modificado) — repositórios Prisma de `User`/`Session`
- `apps/backend/src/infra/security/` (novo) — hashing de senha, geração de token
- `apps/backend/src/infra/http/auth/` (novo) — handlers e rotas
- `apps/backend/src/infra/http/middleware/auth.ts` (modificado) — já existe como stub; passa a resolver `req.user` a partir do cookie de sessão
- `apps/backend/prisma/schema.prisma` (modificado) — modelos `User`, `Session`
- `apps/web/app/cadastro/`, `apps/web/app/login/` (novo) — páginas
- `apps/web/lib/auth.ts` (novo) — client-side session helper

```mermaid
graph TD
    A[Browser] --> B["POST /auth/register ou /auth/login"]
    B --> C[RegisterHandler / LoginHandler]
    C --> D[RegisterUseCase / LoginUseCase]
    D --> E[UserRepository]
    D --> F[SessionRepository]
    E --> G[(Postgres: users)]
    F --> H[(Postgres: sessions)]
    D --> I["Set-Cookie: catraca_session"]
    J["Requisição autenticada subsequente"] --> K[AuthMiddleware]
    K --> F
    K --> L["req.user = { id, role, organizerId? }"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|---|---|---|---|
| Mecanismo de sessão | Token opaco aleatório, persistido em tabela `Session`, em cookie HTTP-only | JWT assinado, stateless | JWT evita consulta ao banco por requisição, mas exige gestão de segredo/expiração/revogação; com volume baixo deste desafio, token em banco é mais simples de revogar no logout e mais fácil de inspecionar em relatório de avaliação (basta consultar a tabela) |
| Modelo de conta | `User` único com campo `role` (`participant` \| `organizer`) | Tabelas `Participant` e `Organizer` separadas | Entidades separadas evitariam campos nulos específicos de papel, mas duplicariam o mecanismo de autenticação; como as duas jornadas compartilham e-mail/senha/sessão, um único modelo com discriminador é mais simples e ainda type-safe via union no domínio |
| Hash de senha | `bcryptjs` (algoritmo bcrypt, custo 10, implementação pura em JS) | `bcrypt` (binding nativo) / argon2 | O pacote `bcrypt` exige compilação nativa (node-gyp) — indisponível neste ambiente de build; `bcryptjs` implementa o mesmo algoritmo sem esse requisito, preservando a razão original da escolha (sem binding nativo) **[correção]**: a entrada original desta tabela citava "bcrypt" presumindo ausência de binding nativo, o que descreve `bcryptjs`, não o pacote `bcrypt` em si |
| Origem das contas de organizador | Seed idempotente (`prisma/seed.ts`), nunca endpoint de cadastro | Endpoint de cadastro com flag de admin | O brief exclui cadastro de organizador pelo produto explicitamente — seed é a única via |

**Convenções de projeto fixadas aqui (reaproveitadas por toda feature seguinte):**
- Seeding de estado persistente: `apps/backend/prisma/seed.ts`, executado via `npx prisma db seed` (Prisma lê o campo `prisma.seed` do `package.json`), idempotente por chave única (e-mail). Disparado automaticamente por `scripts/init.sh`.
- Fixtures de arquivo (quando alguma feature precisar): `apps/backend/tests/fixtures/`.
- Configuração de teste: mesmo `apps/backend/.env` do ambiente de desenvolvimento, provisionado por `scripts/init.sh` (banco por branch já isolado pelo harness).
- Mock de dependência externa: não aplicável aqui (nenhuma chamada de rede). O gateway de pagamento simulado de F04 é implementação de produção, não um mock de teste.

## 4. Component Overview

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|---|---|---|---|
| `src/domain/user/user.entity.ts` | New | Entidade `User` | Invariantes de e-mail (normalizado, único), papel, criação a partir de dados brutos |
| `src/domain/user/user.repository.ts` | New | Interface de persistência | `findByEmail`, `findById`, `save` |
| `src/domain/session/session.entity.ts` | New | Entidade `Session` | Token, `userId`, expiração, verificação `isExpired()` |
| `src/domain/session/session.repository.ts` | New | Interface de persistência | `findByToken`, `save`, `deleteByToken` |
| `src/domain/_shared/errors.ts` | Modified | Erros de domínio já existentes | Reaproveita `UnauthenticatedError`/`ForbiddenError`; adiciona `ConflictError` em registro duplicado |
| `src/usecase/auth/register-participant.usecase.ts` | New | Caso de uso de cadastro | Valida e-mail único, aplica hash, persiste `User(role=participant)`, cria `Session` |
| `src/usecase/auth/login.usecase.ts` | New | Caso de uso de login | Resolve `User` por e-mail (qualquer papel), confere hash, cria `Session` |
| `src/usecase/auth/logout.usecase.ts` | New | Caso de uso de logout | Remove a `Session` pelo token |
| `src/usecase/auth/get-current-user.usecase.ts` | New | Resolve usuário autenticado | Busca `Session` por token, confere expiração, retorna `User` |
| `src/infra/security/password-hasher.ts` | New | Hashing de senha | Interface + implementação bcrypt |
| `src/infra/security/session-token.generator.ts` | New | Geração de token | Token aleatório criptograficamente seguro (ex.: 32 bytes, base64url) |
| `src/infra/persistence/prisma-user.repository.ts` | New | Implementação Prisma de `UserRepository` | Mapeamento entidade ↔ linha |
| `src/infra/persistence/prisma-session.repository.ts` | New | Implementação Prisma de `SessionRepository` | Mapeamento entidade ↔ linha |
| `src/infra/http/auth/register.handler.ts` | New | `POST /auth/register` | Valida corpo, chama usecase, define cookie |
| `src/infra/http/auth/login.handler.ts` | New | `POST /auth/login` | Valida corpo, chama usecase, define cookie |
| `src/infra/http/auth/logout.handler.ts` | New | `POST /auth/logout` | Lê cookie, chama usecase, limpa cookie |
| `src/infra/http/auth/get-me.handler.ts` | New | `GET /auth/me` | Retorna usuário autenticado ou 401 |
| `src/infra/http/auth/auth.routes.ts` | New | Registro das 4 rotas | — |
| `src/infra/http/middleware/auth.ts` | Modified | Resolve `req.user` | Lê cookie de sessão, popula `{ id, role, organizerId }` antes do handler (quando presente e válida) |
| `src/infra/http/middleware/require-participant.ts` | New | Guard de rota | 401 se `req.user` ausente ou `role !== 'participant'` |
| `src/infra/http/middleware/require-organizer.ts` | New | Guard de rota | 401 se `req.user` ausente ou `role !== 'organizer'` |

**Frontend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|---|---|---|---|
| `app/cadastro/page.tsx` | New | Formulário de cadastro de participante | Nome/e-mail/senha, redireciona para `/` após sucesso |
| `app/login/page.tsx` | New | Formulário de login (participante e organizador) | E-mail/senha, redireciona conforme `role` retornado |
| `lib/auth.ts` | New | Client helper | `register()`, `login()`, `logout()`, `getCurrentUser()` contra o backend |

**Database:**

| Migration File | Tables Affected | Operation | Notes |
|---|---|---|---|
| `<timestamp>_create_user_and_session` | `users`, `sessions` | CREATE | `users.email` único; `sessions.token` único; `sessions.user_id` FK |

## 5. API Contracts

**Endpoint: Cadastro de participante**
- **Method:** POST
- **Path:** `/auth/register`
- **Authentication:** nenhuma (rota pública)

**Request:**

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `name` | `string` | Yes | 1–120 caracteres | Nome do participante |
| `email` | `string` | Yes | formato de e-mail válido, único | E-mail de login |
| `password` | `string` | Yes | mínimo 8 caracteres | Senha em texto plano (nunca persistida assim) |

**Request Example:**
```json
{ "name": "Ana Silva", "email": "ana@example.com", "password": "senha1234" }
```

**Response (Success - 201):**

| Field | Type | Description |
|---|---|---|
| `user.id` | `string` | ID do usuário criado |
| `user.name` | `string` | Nome |
| `user.email` | `string` | E-mail normalizado (minúsculo) |
| `user.role` | `string` | Sempre `"participant"` neste endpoint |

**Response Example:**
```json
{ "user": { "id": "usr_x1y2", "name": "Ana Silva", "email": "ana@example.com", "role": "participant" } }
```
Resposta inclui `Set-Cookie: catraca_session=<token>; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`.

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `EMAIL_ALREADY_IN_USE` | 409 | E-mail já cadastrado |
| `VALIDATION_ERROR` | 422 | Campo ausente ou inválido |

**Endpoint: Login**
- **Method:** POST
- **Path:** `/auth/login`
- **Authentication:** nenhuma (rota pública)

**Request:**

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `email` | `string` | Yes | formato de e-mail | E-mail de qualquer papel (participante ou organizador) |
| `password` | `string` | Yes | não vazio | Senha em texto plano |

**Response (Success - 200):** mesma forma de `user` do cadastro, com `role` podendo ser `"participant"` ou `"organizer"`. Mesmo `Set-Cookie` do cadastro.

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `INVALID_CREDENTIALS` | 401 | E-mail ou senha incorretos (mensagem genérica, não indica qual campo) |

**Endpoint: Logout**
- **Method:** POST
- **Path:** `/auth/logout`
- **Authentication:** sessão válida (participante ou organizador)

**Response (Success - 204):** corpo vazio; `Set-Cookie: catraca_session=; Max-Age=0` (limpa o cookie).

**Endpoint: Usuário autenticado**
- **Method:** GET
- **Path:** `/auth/me`
- **Authentication:** sessão válida

**Response (Success - 200):** `{ "user": { "id", "name", "email", "role" } }`.

**Error Codes:**

| Code | HTTP Status | Description |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Sem cookie de sessão, ou sessão expirada/inexistente |

## 6. Data Model

**Table: `users`**

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `text` | No | `cuid()` | Chave primária |
| `name` | `varchar(120)` | No | — | Nome |
| `email` | `varchar(255)` | No | — | Normalizado em minúsculo |
| `password_hash` | `varchar(255)` | No | — | bcrypt |
| `role` | `varchar(20)` | No | — | `participant` \| `organizer` |
| `created_at` | `timestamptz` | No | `now()` | — |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|---|---|---|---|
| `ux_users_email` | `email` | unique btree | Login por e-mail; garante unicidade |

**Table: `sessions`**

| Column | Type | Nullable | Default | Description |
|---|---|---|---|---|
| `id` | `text` | No | `cuid()` | Chave primária |
| `user_id` | `text` | No | — | FK para `users.id` |
| `token` | `varchar(64)` | No | — | Token opaco, único |
| `expires_at` | `timestamptz` | No | — | `created_at` + TTL configurado |
| `created_at` | `timestamptz` | No | `now()` | — |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|---|---|---|---|
| `ux_sessions_token` | `token` | unique btree | Resolução de sessão por cookie |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|---|---|---|---|
| `fk_sessions_user` | FOREIGN KEY | `user_id REFERENCES users(id) ON DELETE CASCADE` | Remove sessão se a conta for removida |

**Migration Example:**
```sql
CREATE TABLE users (
    id TEXT PRIMARY KEY DEFAULT gen_cuid(),
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX ux_users_email ON users(email);

CREATE TABLE sessions (
    id TEXT PRIMARY KEY DEFAULT gen_cuid(),
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX ux_sessions_token ON sessions(token);
```
(Prisma gera o `id` via `@default(cuid())`, não `gen_cuid()` — notação SQL acima é ilustrativa do shape, a migração real sai de `prisma migrate dev`.)

## 7. Testing Strategy

**Test File Structure:**

| Test File | Test Type | Target | Coverage Goal |
|---|---|---|---|
| `src/usecase/auth/register-participant.usecase.spec.ts` | Unit | `RegisterParticipantUseCase` | Caminho feliz + e-mail duplicado |
| `src/usecase/auth/login.usecase.spec.ts` | Unit | `LoginUseCase` | Caminho feliz + senha errada |
| `src/infra/http/auth/auth.routes.spec.ts` | Integration | Rotas `/auth/*` | Cadastro, login, logout, `/auth/me`, cookie set/clear |

**For each test file, list functions:**

| Test Function | Description | Assertions |
|---|---|---|
| `registers a new participant` | Cadastro válido | Usuário persistido, `role=participant`, sessão criada |
| `rejects duplicate email` | E-mail já existente | Lança `ConflictError`, nenhum usuário novo persistido |
| `logs in with correct credentials` | Login válido | Retorna `User`, nova `Session` criada |
| `rejects wrong password` | Senha incorreta | Lança `UnauthenticatedError`, mensagem genérica |
| `POST /auth/register returns 201 and sets cookie` | Integração | Status, corpo, header `Set-Cookie` |
| `POST /auth/login with organizer seed credentials returns role organizer` | Integração | Confirma que a mesma rota autentica os dois papéis |
| `GET /auth/me without cookie returns 401` | Integração | Guard funciona sem sessão |
