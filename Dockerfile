FROM oven/bun:latest AS builder

WORKDIR /app
COPY package.json bun.lock* ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --no-save --frozen-lockfile
COPY . .
RUN bun build --compile --outfile=backroll ./src/cli.ts


FROM debian:stable-slim AS runner

RUN apt update && apt install -y postgresql-common
RUN /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
RUN apt install -y postgresql-client-18

COPY --from=builder /app/backroll /usr/bin/backroll

CMD [ "sh", "-c", "echo Please pass your backup script as an argument && backroll -v" ]