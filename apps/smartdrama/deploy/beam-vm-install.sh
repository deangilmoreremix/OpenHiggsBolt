#!/usr/bin/env bash
# Install SmartDrama from THIS checkout on a Beam VM (or any Ubuntu 24.04 x86_64 host with Docker + Compose).
# See BEAM_VM.md. Never runs aid.sh or build-release-from-source.sh: those download the upstream app.
#
#   bash beam-vm-install.sh [install]      build, configure, start
#   bash beam-vm-install.sh update         rebuild from the checkout (git pull first), apply changed SQL, restart
#   bash beam-vm-install.sh build          only build the three artifacts and the runtime image
#   bash beam-vm-install.sh backup         database, uploads and settings into /data/aid/backups
#   bash beam-vm-install.sh sample-media   optional sample pictures and videos
set -Eeuo pipefail
umask 022

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$(cd "$HERE/.." && pwd)"
DATA="${AID_DATA_ROOT:-/data/aid}"
ENV_FILE="$HERE/docker/.env"
ENV_COPY="$DATA/config/docker.env"
RUNTIME_IMAGE="aid/openjdk:17.0.8-ffmpeg8.1.2-font2.004" # the tag docker-compose.yml expects
NODE_IMAGE="node:22.22.0-bookworm-slim"                  # versions pinned in frontend/web/package.json
MAVEN_IMAGE="maven:3.9.9-eclipse-temurin-17"
SERVICES=(mysql redis aid-server aid-web nginx)          # never aid-updater: it would install upstream releases

say() { printf '==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
compose() { docker compose --env-file "$ENV_FILE" -f "$HERE/docker/docker-compose.yml" "$@"; }
env_value() { # env_value KEY [file]; strips surrounding single quotes
  local v
  v="$(sed -n "s/^$1=//p" "${2:-$ENV_FILE}" 2>/dev/null | tail -n 1)"
  v="${v#\'}"
  printf '%s' "${v%\'}"
}
secret() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }

preflight() {
  [[ "$(id -u)" == 0 ]] || die "run as root"
  [[ "$(uname -m)" == x86_64 ]] || die "x86_64 only"
  docker info >/dev/null 2>&1 || die "Docker is not running (create the Beam VM with --docker-enabled)"
  docker compose version >/dev/null 2>&1 || die "Docker Compose is missing"
}

ensure_env() {
  mkdir -p "$DATA"/{app,config,logs,uploadPath,uploadPath-private,updater,build}
  chmod 700 "$DATA/config"
  if [[ ! -f "$ENV_FILE" && -f "$ENV_COPY" ]]; then
    say "restoring settings from $ENV_COPY"
    install -m 600 "$ENV_COPY" "$ENV_FILE"
  fi
  if [[ ! -f "$ENV_FILE" ]]; then
    [[ -z "$(ls -A "$DATA/mysql-data" 2>/dev/null)" ]] \
      || die "$DATA/mysql-data already holds a database but there is no $ENV_FILE. Restore its .env, or use a fresh VM."
    local url="${AID_PUBLIC_URL:-}" clerk="${AID_CLERK_INSTANCES:-}" hosts="${NEXT_PUBLIC_SMARTVID_HOSTS:-}"
    if [[ -t 0 ]]; then
      [[ -n "$url" ]] || read -rp "Public https address of the studio (Enter to set later): " url
      [[ -n "$clerk" ]] || { read -rsp "AID_CLERK_INSTANCES, one line of JSON, input hidden (Enter to set later): " clerk; echo; }
    fi
    [[ "$clerk" != *"'"* && "$clerk" != *$'\n'* ]] || die "AID_CLERK_INSTANCES must be one line without single quotes"
    (
      umask 077
      cat >"$ENV_FILE" <<EOF
# Written once by beam-vm-install.sh. Keep a copy somewhere safe: these secrets cannot be recreated.
DATA_ROOT=$DATA
AID_UPDATER_DATA_DIR=$DATA/updater
COMPOSE_PROFILES=mysql,redis
HTTP_PORT=80
# Loopback only; moved off 8080, which a Beam desktop VM uses.
BACKEND_PORT=18080
# Admin console: this machine only. Reach it with: beam vm port-forward <vm> 8089
ADMIN_PORT=127.0.0.1:8089
MYSQL_ROOT_PASSWORD=$(secret 24)
DB_PASSWORD=$(secret 24)
REDIS_PASSWORD=$(secret 24)
TOKEN_SECRET=$(secret 48)
SMARTDRAMA_KEY_ENCRYPTION_SECRET=$(secret 32)
AID_PUBLIC_URL=$url
AID_CLERK_ENABLED=true
AID_CLERK_INSTANCES='$clerk'
# Extra SmartVideo-themed host names, comma separated. Read when the web app is built.
NEXT_PUBLIC_SMARTVID_HOSTS=$hosts
EOF
    )
    say "created $ENV_FILE"
  fi
  chmod 600 "$ENV_FILE"
  install -m 600 "$ENV_FILE" "$ENV_COPY"
}

# docker run for a build step. AID_BUILD_DOCKER_ARGS adds options (for example a proxy).
builder() {
  # shellcheck disable=SC2086
  docker run --rm ${AID_BUILD_DOCKER_ARGS:-} "$@"
}

build_artifacts() {
  local work="$DATA/build/src" out="$DATA/build/out"
  say "copying the checkout to $work"
  rm -rf "$work" "$out"
  mkdir -p "$work" "$out" "$DATA/build/m2" "$DATA/build/npm"
  tar -C "$SRC" --exclude=node_modules --exclude=.next --exclude=target --exclude='.env' \
    --exclude=./frontend/web/out --exclude=./frontend/web/dist --exclude=./frontend/admin/dist -cf - . |
    tar -C "$work" -xf -

  say "building aid-admin.jar (Maven, Java 17)"
  builder -v "$work:/src" -v "$DATA/build/m2:/root/.m2" -w /src "$MAVEN_IMAGE" \
    mvn -B -ntp clean package -DskipTests
  cp "$work/aid-admin/target/aid-admin.jar" "$out/"

  say "building the admin console"
  builder -v "$work/frontend/admin:/src" -v "$DATA/build/npm:/root/.npm" -w /src "$NODE_IMAGE" \
    sh -c 'npm ci --no-audit --no-fund && npm run build'
  cp -r "$work/frontend/admin/dist" "$out/admin-dist"

  say "building the web app (static export)"
  builder -v "$work/frontend/web:/src" -v "$DATA/build/npm:/root/.npm" -w /src \
    -e NEXT_TELEMETRY_DISABLED=1 -e NODE_OPTIONS=--max-old-space-size=4096 \
    -e NEXT_PUBLIC_SMARTVID_HOSTS="$(env_value NEXT_PUBLIC_SMARTVID_HOSTS)" "$NODE_IMAGE" \
    sh -c 'npm ci --no-audit --no-fund && npm run generate'
  cp -r "$work/frontend/web/dist/public" "$out/web-dist"

  [[ -s "$out/aid-admin.jar" && -f "$out/admin-dist/index.html" && -f "$out/web-dist/index.html" &&
    -f "$out/web-dist/200.html" ]] || die "a build output is missing"
  chmod -R a+rX "$out"
}

build_runtime_image() {
  say "building the runtime image $RUNTIME_IMAGE"
  # shellcheck disable=SC2086
  docker build ${AID_IMAGE_BUILD_ARGS:-} -t "$RUNTIME_IMAGE" - <<'EOF'
FROM eclipse-temurin:17-jdk-noble
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fontconfig fonts-noto-cjk \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /opt/aid-ffmpeg/current /opt/aid-fonts/current \
 && ln -s /usr/bin/ffmpeg /usr/bin/ffprobe /opt/aid-ffmpeg/current/ \
 && ln -s /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc /opt/aid-fonts/current/aid-cjk-font \
 && test -f /opt/aid-fonts/current/aid-cjk-font \
 && /opt/aid-ffmpeg/current/ffmpeg -v error -f lavfi -i color=s=64x64:d=0.2 \
      -vf drawtext=fontfile=/opt/aid-fonts/current/aid-cjk-font:text=ok -c:v libx264 -f null -
ENV LANG=C.UTF-8
EOF
}

publish_artifacts() {
  local out="$DATA/build/out"
  compose stop nginx aid-web aid-server >/dev/null 2>&1 || true
  rm -rf "$DATA/app.previous"
  if [[ -f "$DATA/app/aid-admin.jar" ]]; then mv "$DATA/app" "$DATA/app.previous"; else rm -rf "$DATA/app"; fi
  mv "$out" "$DATA/app"
  rm -rf "$DATA/build/src"
}

mysql_root() { # mysql_root [mysql args]; SQL on stdin
  MYSQL_PWD="$(env_value MYSQL_ROOT_PASSWORD)" docker exec -i -e MYSQL_PWD aid-mysql \
    mysql --default-character-set=utf8mb4 -uroot -N -B "$@"
}

start_database() {
  say "starting MySQL and Redis (the first start imports the schema, a few minutes)"
  compose up -d mysql redis
  local i
  for i in $(seq 1 180); do
    # TCP answers only after the first-start import has finished (the temporary server has no network).
    mysql_root --protocol=TCP -h127.0.0.1 <<<'SELECT 1' >/dev/null 2>&1 && return 0
    sleep 5
  done
  die "MySQL did not become ready: docker logs aid-mysql"
}

# The schema ships with admin/admin123, and the admin API is reachable through the public port,
# so this must succeed before the backend starts.
secure_admin() {
  local db seed current password hash file="$DATA/config/initial-admin-password"
  db="$(env_value DB_NAME)"
  db="${db:-aid}"
  seed="$(grep -m 1 '^INSERT INTO `sys_user` VALUES (1,' "$SRC/sql/aid-init.sql" | grep -o '\$2[aby]\$[0-9][0-9]\$[A-Za-z./0-9]\{53\}')"
  [[ -n "$seed" ]] || die "cannot read the seed admin password hash"
  current="$(mysql_root "$db" <<<'SELECT password FROM sys_user WHERE user_id=1')"
  [[ -n "$current" ]] || die "admin account not found: the schema import failed (docker logs aid-mysql)"
  [[ "$current" == "$seed" ]] || return 0
  if [[ ! -s "$file" ]]; then
    (umask 077 && printf '%s\n' "$(secret 10)" >"$file")
  fi
  password="$(cat "$file")"
  hash="$(printf '%s\n' "$password" | docker run --rm -i httpd:2.4-alpine htpasswd -niBC 10 admin)"
  hash="${hash#admin:}"
  [[ "$hash" == \$2* ]] || die "could not hash the admin password"
  mysql_root "$db" <<<"UPDATE sys_user SET password='$hash', pwd_update_date=NOW() WHERE user_id=1"
  say "admin password replaced; read it with: cat $file"
}

# zz-*.sql are safe to re-run. initdb applies them on the first start only, so re-apply changed ones later.
apply_sql() {
  local applied="$DATA/config/sql-applied" first="$1" db rel sum
  db="$(env_value DB_NAME)"
  db="${db:-aid}"
  touch "$applied"
  for rel in $(grep -o 'sql/zz-[a-z-]*\.sql' "$HERE/docker/docker-compose.yml"); do
    sum="$(sha256sum "$SRC/$rel" | cut -d' ' -f1)"
    grep -qx "$rel $sum" "$applied" && continue
    if [[ "$first" != yes ]]; then
      say "applying $rel"
      mysql_root "$db" <"$SRC/$rel" >/dev/null
    fi
    sed -i "\#^$rel #d" "$applied"
    echo "$rel $sum" >>"$applied"
  done
}

start_app() {
  chmod +x "$HERE/nginx/docker-start.sh" # nginx skips it, and every app route, when not executable
  say "starting the app"
  compose up -d --force-recreate aid-server aid-web nginx
  local i
  for i in $(seq 1 60); do
    curl -fsS -o /dev/null http://127.0.0.1:80/healthz 2>/dev/null &&
      curl -fsS -o /dev/null http://127.0.0.1:80/aid/auth/clerk/config 2>/dev/null && return 0
    sleep 5
  done
  die "the app did not answer: docker logs aid-server"
}

deploy() {
  preflight
  local first=no
  [[ -n "$(ls -A "$DATA/mysql-data" 2>/dev/null)" ]] || first=yes
  if [[ "$first" == yes ]] && docker inspect aid-mysql >/dev/null 2>&1; then
    die "an aid-mysql container already exists (another install?). Use a fresh VM."
  fi
  ensure_env
  build_artifacts
  build_runtime_image
  publish_artifacts
  start_database
  secure_admin
  apply_sql "$first"
  start_app
  say "done. Web app on port 80, admin console on 127.0.0.1:8089."
  [[ -n "$(env_value AID_CLERK_INSTANCES)" ]] ||
    say "nobody can sign in yet: set AID_CLERK_INSTANCES in $ENV_FILE, then: bash $0 restart"
}

backup() {
  preflight
  local dir="$DATA/backups/$(date -u +%Y%m%d-%H%M%S)" db
  db="$(env_value DB_NAME)"
  (
    umask 077
    mkdir -p "$dir"
    MYSQL_PWD="$(env_value MYSQL_ROOT_PASSWORD)" docker exec -e MYSQL_PWD aid-mysql \
      mysqldump -uroot --single-transaction --routines --triggers --default-character-set=utf8mb4 "${db:-aid}" |
      gzip >"$dir/database.sql.gz"
    tar -C "$DATA" -czf "$dir/files.tar.gz" uploadPath uploadPath-private config
  )
  say "backup in $dir (holds every secret: copy it off the VM and keep it private)"
}

case "${1:-install}" in
  install | update) deploy ;;
  build)
    preflight
    ensure_env
    build_artifacts
    build_runtime_image
    say "artifacts in $DATA/build/out"
    ;;
  restart)
    preflight
    install -m 600 "$ENV_FILE" "$ENV_COPY"
    compose up -d "${SERVICES[@]}"
    start_app
    ;;
  backup) backup ;;
  sample-media) bash "$HERE/import-sample-media.sh" "$DATA/uploadPath" ;;
  *) die "usage: $0 [install|update|build|restart|backup|sample-media]" ;;
esac
