# syntax=docker/dockerfile:1
# IWillBeGoogler web (blog + embedded diagram editor).
#
# Self-contained: the build context is this folder (Web/). The diagram editor lives in ./editor.
#
#   docker build -t iwillbegoogler-web Web/          # from the repository root
#   docker build -t iwillbegoogler-web .             # from inside Web/
#   docker compose up --build               # the root docker-compose.yml does the same (context: Web)

FROM oven/bun:1-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . ./
RUN bun run build

# Unprivileged nginx (uid 101, pid and temp paths under /tmp). Port 80 is kept: the host proxy reaches the container by network alias, no -p.
# Binding 80 without root relies on net.ipv4.ip_unprivileged_port_start=0, set explicitly in .github/scripts/deploy-docker.sh (Docker's default since 20.10).
FROM nginxinc/nginx-unprivileged:1-alpine

USER root

# Pick up fixed Alpine packages the base image has not rebuilt yet (Trivy gate: libxslt CVE-2026-9947 / CVE-2026-87636, fixed in 1.1.43-r4).
# CD passes a new value on every run: without it the cached layer keeps the packages of the day it was built.
ARG PKG_REFRESH=0
RUN echo "package refresh $PKG_REFRESH" && apk upgrade --no-cache
ENV API_URL=http://api:8080
# EMQX WebSocket listener for /mqtt (diagram realtime); the root compose sets it too
ENV MQTT_URL=http://emqx:8083
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
USER 101
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
