# Bun version matches `packageManager` in package.json.
FROM oven/bun:1.4.2@sha256:9114c058aeae42162ee16dd5084b95fe9473970bb6bcb5b232ab1630f0546895 AS build
WORKDIR /src

# Manifests first, so the dependency layer is reused until a manifest or the lockfile changes.
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/client/package.json packages/client/
COPY packages/protocol/package.json packages/protocol/
COPY packages/room/package.json packages/room/
RUN bun install --frozen-lockfile --production

COPY . .
RUN bun run build:binary

# The distroless Bun image has no shell or curl; its `bun` runs the health check.
FROM oven/bun:1.4.2-distroless@sha256:1a0c31c7c5f9d193aedf60fe1cebdeb76ac8f6e29f24be8dd8cbd6df72df26ec
COPY --from=build /src/dist/circle /usr/local/bin/circle

ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER 65532:65532

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "const r = await fetch(`http://127.0.0.1:${process.env.PORT}/healthz`); process.exit(r.ok ? 0 : 1)"]

ENTRYPOINT ["/usr/local/bin/circle"]
