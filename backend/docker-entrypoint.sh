#!/bin/sh
set -e

# Применяем миграции при каждом старте: безопасно, если новых нет
python manage.py migrate --noinput

# Демо-данные и история талонов (команда идемпотентна, работает только при DEBUG=True)
if [ "${SEED_DEMO:-0}" = "1" ]; then
  python manage.py seed_demo --history --live
fi

exec "$@"