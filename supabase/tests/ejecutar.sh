#!/usr/bin/env bash
# Ejecuta las pruebas SQL contra la base de Supabase local (o la que indique DB_URL).
#   supabase start && supabase db reset      # aplica migraciones + seed
#   ./supabase/tests/ejecutar.sh
# Requiere psql. Cada prueba corre en una transacción que se revierte (no deja datos).
set -euo pipefail

DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
cd "$(dirname "$0")"

fallos=0
for f in 0*.test.sql; do
  echo "=== $f"
  if ! psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$f"; then
    fallos=$((fallos + 1))
    echo "FALLÓ: $f"
  fi
done

if [ "$fallos" -gt 0 ]; then
  echo "Pruebas con fallos: $fallos"
  exit 1
fi
echo "Todas las pruebas pasaron."
