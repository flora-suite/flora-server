# Flora Server - production image containing only the compiled executable.

FROM oven/bun:1.3-alpine AS builder

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY src ./src

# Keep this aligned with the Linux Alpine release asset. APP_VERSION is baked in
# so the binary reports the image version without requiring package.json at runtime.
ARG APP_VERSION=0.1.0
RUN bun build src/index.ts \
    --compile \
    --minify \
    --target=bun-linux-x64-musl-baseline \
    --define "process.env.APP_VERSION=\"${APP_VERSION}\"" \
    --outfile /out/flora-server

FROM alpine:3.20 AS production

WORKDIR /app

RUN apk add --no-cache ca-certificates libgcc libstdc++ && \
    addgroup -g 1001 -S flora && \
    adduser -S -D -H -u 1001 -G flora flora && \
    mkdir -p /app/data && \
    chown -R flora:flora /app

COPY --from=builder --chown=flora:flora /out/flora-server /usr/local/bin/flora-server

USER flora

ENV NODE_ENV=production \
    PORT=3000 \
    LOG_LEVEL=info

EXPOSE 3000
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

ENTRYPOINT ["/usr/local/bin/flora-server"]
