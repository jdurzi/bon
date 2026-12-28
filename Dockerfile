# Builds on the machine's own processor, also when the image is for another one.
FROM --platform=$BUILDPLATFORM node:24-bookworm-slim@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Native code comes ready-made in the packages, so nothing has to compile or download more.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY scripts/get-models.mjs scripts/
RUN node scripts/get-models.mjs
COPY . .
RUN npm test && npm run build
# Only the packages with native code, for the processor the image is for.
ARG TARGETARCH
RUN arch=$(echo "$TARGETARCH" | sed s/amd64/x64/) \
  && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --os=linux --cpu="$arch" --libc=glibc \
  && cd node_modules \
  && rm -rf better-sqlite3/deps better-sqlite3/src \
  && find better-sqlite3/prebuilds -type f ! -name "linux-$arch.node" -delete \
  && find onnxruntime-node/bin -mindepth 3 -maxdepth 3 ! -path "*/linux/$arch" -exec rm -rf {} + \
  && mkdir /data

# Only Node and what it needs: no shell, no package manager, no root.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/bon.db ORT_DISABLE_TELEMETRY=1 PATH=/nodejs/bin:/usr/bin:/bin
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/models ./models
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/dist ./dist
COPY --from=build --chown=1000:1000 /data /data
USER 1000:1000
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["dist/server/main.js"]
