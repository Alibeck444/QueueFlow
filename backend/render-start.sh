#!/bin/sh
set -e

python manage.py migrate --noinput

# Демо-данные: безопасно запускать при каждом старте (повторно не дублируются)
if [ "${SEED_DEMO:-0}" = "1" ]; then
  python manage.py seed_demo --history --live
fi

exec daphne -b 0.0.0.0 -p "${PORT:-10000}" config.asgi:application