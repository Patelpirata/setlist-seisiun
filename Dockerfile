# Builds on Intel/AMD and on ARM (Raspberry Pi 4 or 5, 64-bit system)
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS build
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY server/go.mod server/go.sum ./
RUN go mod download
COPY server/*.go ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -ldflags="-s -w" -o /songbook .

FROM alpine:3.22
LABEL org.opencontainers.image.source="https://github.com/Patelpirata/setlist-seisiun" \
      org.opencontainers.image.description="A shared songbook and setlist tool for bands. It comes without songs." \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
COPY --from=build /songbook ./
COPY server/start.sh ./
COPY server/pb_migrations ./pb_migrations
COPY server/pb_public ./pb_public
COPY LICENSE THIRD-PARTY-NOTICES.txt ./
EXPOSE 8090
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:8090/api/health >/dev/null || exit 1
CMD ["./start.sh"]
