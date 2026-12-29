FROM node:24-alpine@sha256:a34ab6d7f6f4813f4d0c5469d74685604b962fbdbf5793a7bc7b4998ecb867c8 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY pyproject.toml version.mjs vite.config.js index.html ./
COPY shared ./shared
COPY src ./src
COPY public ./public
RUN npm run build

FROM node:24-alpine@sha256:a34ab6d7f6f4813f4d0c5469d74685604b962fbdbf5793a7bc7b4998ecb867c8
ARG APP_VERSION
LABEL org.opencontainers.image.source="https://github.com/adambowles/morse-school"
LABEL org.opencontainers.image.version="${APP_VERSION}"
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DB_PATH=/data/school.sqlite
WORKDIR /app
COPY package.json pyproject.toml version.mjs ./
COPY server ./server
COPY shared ./shared
COPY --from=build /app/dist ./dist
# Fail closed if the caller omitted or mislabelled the version.
# The version itself is always read from pyproject.toml, never a runtime environment variable.
RUN test -n "$APP_VERSION" \
    && node --input-type=module -e 'import { APP_VERSION } from "./version.mjs"; if (APP_VERSION !== process.env.APP_VERSION) throw Error("Docker build version mismatch");' \
    && mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
