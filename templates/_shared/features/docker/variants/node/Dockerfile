FROM oven/bun:1-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock* ./
RUN bun install --production

COPY . .
ENV PORT=__PORT__
EXPOSE __PORT__

USER bun
CMD ["bun", "src/index.ts"]
