#!/usr/bin/env sh
set -eu

compose_file="docker/docker-compose.test.yml"
database_url="postgresql://flora:flora123@localhost:5433/flora_test"

cleanup() {
  docker compose -f "$compose_file" down -v
}

trap cleanup EXIT INT TERM
docker compose -f "$compose_file" up -d --wait
DATABASE_URL="$database_url" bun run db:migrate
DATABASE_URL="$database_url" TEST_WITH_DB=true ./scripts/run-tests.sh tests
