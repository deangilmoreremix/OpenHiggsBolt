# SmartDrama in one container for the Beam Pod `smartvideo-microdrama`. See README.md.
# Build context: apps/smartdrama. Same builds as ../beam-vm-install.sh, same runtime parts as ../docker.

FROM maven:3.9.9-eclipse-temurin-17 AS server
WORKDIR /src
COPY . .
RUN mvn -B -ntp clean package -DskipTests && cp aid-admin/target/aid-admin.jar /aid-admin.jar

# The lock files name a mirror; take the same, checksum-verified packages from the npm registry.
FROM node:22.22.0-bookworm-slim AS admin
WORKDIR /src
COPY frontend/admin .
RUN npm ci --no-audit --no-fund --registry=https://registry.npmjs.org --replace-registry-host=always && npm run build

FROM node:22.22.0-bookworm-slim AS web
ARG NEXT_PUBLIC_SMARTVID_HOSTS=
WORKDIR /src
COPY frontend/web .
RUN npm ci --no-audit --no-fund --registry=https://registry.npmjs.org --replace-registry-host=always \
 && NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=4096 npm run generate \
 && test -f dist/public/index.html && test -f dist/public/200.html

# MySQL 5.7 (the version docker-compose.yml runs) with the private libraries it needs.
FROM mysql:5.7 AS mysql
RUN set -e; d=/opt/mysql57; mkdir -p $d/bin $d/lib $d/share $d/plugin; \
    cp /usr/sbin/mysqld /usr/bin/mysql /usr/bin/mysqldump $d/bin/; \
    cp -r /usr/share/mysql/. $d/share/; cp -r /usr/lib64/mysql/plugin/. $d/plugin/; \
    ldd $d/bin/* | awk '$2 == "=>" && $3 ~ /^\// {print $3}' | sort -u \
      | grep -vE '/(libc|libm|libdl|librt|libpthread|libresolv|libstdc\+\+|libgcc_s|libcrypt|libfreebl3|libz)\.so' \
      | xargs -I{} cp -L {} $d/lib/

FROM eclipse-temurin:17-jdk-noble
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fontconfig fonts-noto-cjk nginx redis-server python3 apache2-utils tzdata \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /opt/aid-ffmpeg/current /opt/aid-fonts/current \
 && ln -s /usr/bin/ffmpeg /usr/bin/ffprobe /opt/aid-ffmpeg/current/ \
 && ln -s /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc /opt/aid-fonts/current/aid-cjk-font \
 && test -f /opt/aid-fonts/current/aid-cjk-font \
 && useradd --system --no-create-home --shell /usr/sbin/nologin mysql
COPY --from=mysql /opt/mysql57 /opt/mysql57
RUN LD_LIBRARY_PATH=/opt/mysql57/lib /opt/mysql57/bin/mysqld --version
COPY --from=server /aid-admin.jar /app/aid-admin.jar
COPY --from=admin /src/dist /usr/share/nginx/aid/admin-dist
COPY --from=web /src/dist/public /usr/share/nginx/html
COPY sql /opt/aid/sql
# Only read for the list and order of the SQL files.
COPY deploy/docker/docker-compose.yml /opt/aid/docker-compose.yml
COPY deploy/nginx /opt/aid-nginx
# The user site configuration, moved to loopback; nginx.conf proxies to it.
COPY deploy/docker/nginx/web-static.conf /opt/aid/web-static.conf
RUN sed -i 's/listen 80;/listen 127.0.0.1:8081;/' /opt/aid/web-static.conf \
 && grep -q 'listen 127.0.0.1:8081;' /opt/aid/web-static.conf
COPY deploy/beam-pod/nginx.conf deploy/beam-pod/supervisor.py /opt/aid/
ENV LANG=C.UTF-8
EXPOSE 8000
ENTRYPOINT ["python3", "-u", "/opt/aid/supervisor.py"]
