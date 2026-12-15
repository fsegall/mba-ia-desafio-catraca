#!/usr/bin/env bash
set -euo pipefail

_INIT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=./resolve-env.sh
source "$_INIT_DIR/resolve-env.sh"

cd "$PROJECT_DIR"
mkdir -p "$PIDS_DIR"

HAS_DB="true"
HAS_WEB="true"
MAX_WAIT=30

log() { echo "[init] $*"; }
die() { echo "[init] ERROR: $*" >&2; exit 1; }

require_command() {
    command -v "$1" > /dev/null 2>&1 || die "missing required command: $1"
}

require_startup_commands() {
    for command_name in awk lsof node npm ps sed; do
        require_command "$command_name"
    done
    # Postgres client binaries (pg_isready/psql/createdb) are NOT required here: the
    # primary path (Docker Compose) runs them inside the postgres container via
    # `docker compose exec`, not on the host. The README only promises Docker, Git
    # and Node.js — a clean host without a Postgres client must still work. Host
    # binaries are only probed lazily, inside the reuse/brew fallback paths below,
    # for hosts that don't have Docker running at all.
}

ensure_postgres() {
    [ "$HAS_DB" = "true" ] || return 0
    # Docker Compose first: it's this project's own Postgres, with known
    # credentials (postgres:postgres) and a fixed port. Checking pg_isready
    # before this risks "reuse" mode against a Postgres that only looks
    # reachable (e.g. a pg_isready shim proxying to the compose container
    # itself) but doesn't accept the passwordless connection "reuse" assumes.
    if [ -f "$PROJECT_DIR/docker-compose.yml" ] && command -v docker > /dev/null 2>&1 && docker info > /dev/null 2>&1; then
        docker compose -f "$PROJECT_DIR/docker-compose.yml" up -d postgres
        APP_PG_MODE="docker"
        wait_for_pg_in_container
        return 0
    fi
    if command -v pg_isready > /dev/null 2>&1 && pg_isready -h 127.0.0.1 -p "$APP_PG_PORT" > /dev/null 2>&1; then
        APP_PG_MODE="reuse"
        log "PostgreSQL already running on :${APP_PG_PORT}."
        return 0
    fi
    if [[ "$OSTYPE" == "darwin"* ]] && command -v brew > /dev/null 2>&1; then
        local formula
        formula=$(brew services list 2>/dev/null | awk '/^postgresql@/ {print $1; exit}')
        if [ -n "$formula" ]; then
            brew services start "$formula" > /dev/null
            APP_PG_MODE="brew"
            require_command pg_isready
            wait_for_pg
            return 0
        fi
    fi
    die "PostgreSQL is not running. Start Docker (preferred) or a local Postgres, then re-run."
}

# Host-level readiness check (reuse/brew modes only — those paths already imply a
# Postgres client exists on the host).
wait_for_pg() {
    for _ in $(seq 1 30); do
        pg_isready -h 127.0.0.1 -p "$APP_PG_PORT" > /dev/null 2>&1 && return 0
        sleep 1
    done
    die "PostgreSQL did not become ready on :${APP_PG_PORT}."
}

# Docker mode: check readiness INSIDE the container via `docker compose exec`, never
# via a host-installed pg_isready — the host is only guaranteed Docker, Git, Node.js.
wait_for_pg_in_container() {
    for _ in $(seq 1 30); do
        docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T postgres pg_isready -U postgres > /dev/null 2>&1 && return 0
        sleep 1
    done
    die "PostgreSQL (container) did not become ready on :${APP_PG_PORT}."
}

ensure_database() {
    [ "$HAS_DB" = "true" ] || return 0
    case "$APP_PG_MODE" in
        reuse|brew) APP_DB_URL="postgres://${USER}@127.0.0.1:${APP_PG_PORT}/${APP_DB_NAME}"; require_command psql; require_command createdb; create_db_as_local_user ;;
        docker) APP_DB_URL="postgres://postgres:postgres@127.0.0.1:${APP_PG_PORT}/${APP_DB_NAME}"; create_db_in_container ;;
        *) die "unknown APP_PG_MODE=${APP_PG_MODE}" ;;
    esac
    log "Database ready: ${APP_DB_NAME}."
}

# reuse/brew modes only — host Postgres client required.
create_db_as_local_user() {
    psql -h 127.0.0.1 -p "$APP_PG_PORT" -U "$USER" -d postgres -tAc \
        "SELECT 1 FROM pg_database WHERE datname='${APP_DB_NAME}'" 2>/dev/null | grep -q 1 && return 0
    createdb -h 127.0.0.1 -p "$APP_PG_PORT" -U "$USER" "$APP_DB_NAME"
}

# Docker mode: run psql/createdb INSIDE the container (the official postgres image
# ships both) instead of requiring a Postgres client on the host.
create_db_in_container() {
    docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T postgres \
        psql -U postgres -d postgres -tAc \
        "SELECT 1 FROM pg_database WHERE datname='${APP_DB_NAME}'" 2>/dev/null | grep -q 1 && return 0
    docker compose -f "$PROJECT_DIR/docker-compose.yml" exec -T postgres \
        createdb -U postgres "$APP_DB_NAME"
}

is_label_alive() {
    local label="$1"
    local pid
    pid="$(app_read_pid_file "$PIDS_DIR/${label}.pid")" || return 1
    app_pid_matches_project "$pid"
}

resolve_ports() {
    if is_label_alive "backend"; then
        APP_BACKEND_PORT="$(app_read_env_key "$PROJECT_DIR/apps/backend/.env" "PORT" || echo "")"
    fi
    if [ "$HAS_WEB" = "true" ] && is_label_alive "web"; then
        APP_WEB_PORT="$(app_read_env_key "$PROJECT_DIR/apps/web/.env.local" "PORT" || echo "")"
    fi
    [ -z "${APP_BACKEND_PORT:-}" ] && APP_BACKEND_PORT="$(app_find_free_port $((4000 + APP_OFFSET)))"
    [ -z "${APP_WEB_PORT:-}" ] && APP_WEB_PORT="$(app_find_free_port $((3000 + APP_OFFSET)))"
    export APP_BACKEND_PORT APP_WEB_PORT
}

write_backend_env() {
    local block
    block="PORT=${APP_BACKEND_PORT}
LOG_LEVEL=info
WEB_ORIGIN=http://localhost:${APP_WEB_PORT}"
    if [ "$HAS_DB" = "true" ]; then
        block="${block}
DATABASE_URL=${APP_DB_URL}"
    fi
    app_write_env_keys "$PROJECT_DIR/apps/backend/.env" '^(PORT|LOG_LEVEL|WEB_ORIGIN|DATABASE_URL)=' "$block"
}

write_web_env() {
    [ "$HAS_WEB" = "true" ] || return 0
    local block
    block="PORT=${APP_WEB_PORT}
BACKEND_INTERNAL_URL=http://localhost:${APP_BACKEND_PORT}
NEXT_PUBLIC_BACKEND_URL=http://localhost:${APP_BACKEND_PORT}
NEXT_PUBLIC_WEB_BASE_URL=http://localhost:${APP_WEB_PORT}"
    app_write_env_keys "$PROJECT_DIR/apps/web/.env.local" '^(PORT|BACKEND_INTERNAL_URL|NEXT_PUBLIC_BACKEND_URL|NEXT_PUBLIC_WEB_BASE_URL)=' "$block"
}

install_npm_deps() {
    if [ ! -d "$PROJECT_DIR/node_modules" ] || [ "$PROJECT_DIR/package-lock.json" -nt "$PROJECT_DIR/node_modules/.package-lock.json" ]; then
        npm install --no-audit --no-fund
        return
    fi
    log "npm dependencies present."
}

run_prisma() {
    [ "$HAS_DB" = "true" ] || return 0
    # `npm --workspace` / `npx` resolve to "command not found" on hosts where the
    # project directory name contains a literal ":" (this repo's own folder does) —
    # same root cause as the vitest workaround documented for backend tests.
    # Invoke the already-installed local binaries directly instead.
    (cd "$PROJECT_DIR/apps/backend" && DATABASE_URL="$APP_DB_URL" node ../../node_modules/.bin/prisma generate --allow-no-models > /dev/null)
    (cd "$PROJECT_DIR/apps/backend" && DATABASE_URL="$APP_DB_URL" node ../../node_modules/.bin/prisma migrate deploy)
    (cd "$PROJECT_DIR/apps/backend" && DATABASE_URL="$APP_DB_URL" node ../../node_modules/.bin/tsx prisma/seed.ts)
}

start_detached() {
    local log_file="$1"
    local pid_file="$2"
    shift 2
    node "$PROJECT_DIR/scripts/spawn-detached.mjs" "$log_file" "$pid_file" "$@"
}

start_backend() {
    if is_label_alive "backend"; then return 0; fi
    PORT="$APP_BACKEND_PORT" start_detached "$PIDS_DIR/backend.log" "$PIDS_DIR/backend.pid" \
        npm --workspace @catraca/backend run dev
}

start_web() {
    [ "$HAS_WEB" = "true" ] || return 0
    if is_label_alive "web"; then return 0; fi
    PORT="$APP_WEB_PORT" start_detached "$PIDS_DIR/web.log" "$PIDS_DIR/web.pid" \
        npm --workspace @catraca/web run dev
}

wait_for_ready() {
    local url="$1"
    local port="$2"
    local label="$3"
    if ! command -v curl > /dev/null 2>&1; then
        wait_for_port "$port" "$label"
        return
    fi
    for _ in $(seq 1 "$MAX_WAIT"); do
        if curl -fsS "$url" > /dev/null 2>&1; then return 0; fi
        sleep 1
    done
    log "ERROR: ${label} failed readiness check at ${url}."
    tail -20 "$PIDS_DIR/${label}.log" 2>/dev/null || true
    log "Processes were left running for inspection. Run ./scripts/stop.sh to stop them."
    return 1
}

wait_for_port() {
    local port="$1"
    local label="$2"
    for _ in $(seq 1 "$MAX_WAIT"); do
        local pid
        pid="$(app_read_pid_file "$PIDS_DIR/${label}.pid")" || return 1
        app_port_owned_by_pid_group "$port" "$pid" && return 0
        sleep 1
    done
    log "ERROR: ${label} did not bind :${port}."
    return 1
}

require_startup_commands
ensure_postgres
ensure_database
resolve_ports
write_backend_env
write_web_env
install_npm_deps
run_prisma
start_backend
wait_for_ready "http://localhost:${APP_BACKEND_PORT}/health" "$APP_BACKEND_PORT" "backend"
start_web
if [ "$HAS_WEB" = "true" ]; then wait_for_ready "http://localhost:${APP_WEB_PORT}/" "$APP_WEB_PORT" "web"; fi

log "Ready."
log "  Backend  http://localhost:${APP_BACKEND_PORT}"
if [ "$HAS_WEB" = "true" ]; then log "  Web      http://localhost:${APP_WEB_PORT}"; fi
if [ "$HAS_DB" = "true" ]; then log "  Database ${APP_DB_NAME}"; fi
log "  Logs     ${PIDS_DIR}/{backend,web}.log"
