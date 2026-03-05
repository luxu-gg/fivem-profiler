# Build stage
FROM oven/bun:1-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# Build app
COPY . .
RUN bun run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Copy built app (adapter-node output is self-contained)
COPY --from=builder /app/build ./

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000

CMD ["node", "index.js"]
