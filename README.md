# QueueFlow

Электронная очередь: посетитель берёт талон онлайн и следит за своим местом, сотрудник вызывает и обслуживает посетителей, администратор управляет организациями, услугами, окнами и смотрит статистику, а в зале ожидания работает публичное электронное табло. Изменения приходят в реальном времени по WebSocket.

Тема №5 «Система электронных очередей».

## Возможности

| Роль | Что может |
|---|---|
| Гость | Смотреть главную страницу, регистрироваться, входить |
| Посетитель | Получить талон (организация → услуга → подтверждение), видеть место в очереди и примерное время ожидания, отменять талон, смотреть историю |
| Сотрудник | Вызывать следующего, начинать, завершать и пропускать талон своего окна, видеть список ожидающих и секундомер обслуживания |
| Администратор | Статистика с графиками, журнал событий, управление организациями, услугами, окнами и пользователями (создание, смена роли, блокировка) |
| Зал ожидания | Публичное табло `/board/<id организации>` без входа |

## Стек

- **Backend:** Python 3.12+, Django 5.2, Django REST Framework, Django Channels + Daphne (WebSocket), SQLite
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, Recharts, lucide-react
- **Авторизация:** сессии Django + CSRF (без JWT)

## Быстрый старт

Нужны Python 3.12+ и Node.js 20+. Команды для Windows PowerShell; на Linux/macOS замените активацию окружения на `source .venv/bin/activate`, а `copy` на `cp`.

### Запуск через Docker

Нужен Docker Desktop. Docker использует PostgreSQL 17 и корневой файл `.env` (не `backend/.env`).

```powershell
copy .env.example .env
```

Откройте `.env` и замените `change-me` на свои значения (ключ: `python -c "import secrets; print(secrets.token_urlsafe(50))"`; символ `$` в значениях не используйте). Затем:

```powershell
docker compose up --build
```

Сайт: http://localhost:8080 (backend, WebSocket и админка Django `/django-admin/` доступны через тот же адрес). При старте применяются миграции и создаются демо-аккаунты и история талонов за 6 дней, чтобы статистика не была пустой (отключить: `SEED_DEMO=0` в `.env`). Данные PostgreSQL хранятся в томе Docker; сбросить: `docker compose down -v`.

Суперпользователь: `docker compose exec backend python manage.py createsuperuser`. Тесты на PostgreSQL: `docker compose exec backend python manage.py test`.

Docker-запуск рассчитан на демонстрацию: backend работает на сервере разработки Django без автоперезагрузки. Для боевого развёртывания нужны Redis для Channels, `DJANGO_DEBUG=False`, раздача статики и HTTPS.

### Облачный деплой (Neon + Render + Vercel)

| Часть | Сервис | Что делает |
|---|---|---|
| База данных | Neon | PostgreSQL, строка `DATABASE_URL` |
| Backend | Render | Django + Daphne (`render.yaml`, запуск `backend/render-start.sh`) |
| Frontend | Vercel | Статика Vite; `/api/*` проксируется на Render (`frontend/vercel.json`) |

Через прокси Vercel браузер считает API «своим» сайтом, поэтому cookie сессии и CSRF работают без ограничений для сторонних cookie. WebSocket Vercel не проксирует, поэтому сокеты подключаются к Render напрямую (`VITE_WS_ORIGIN`), а личный канал `/ws/updates/` авторизуется токеном на 60 секунд (`POST /api/auth/ws-token/`).

1. Neon: создайте проект и скопируйте прямую строку подключения (без пула).
2. Render: New → Blueprint, укажите `DATABASE_URL` и `DJANGO_FRONTEND_ORIGINS`.
3. В `frontend/vercel.json` подставьте адрес Render.
4. Vercel: Root Directory `frontend`, переменная `VITE_WS_ORIGIN=wss://<адрес Render>`.
5. В Render укажите точный адрес сайта в `DJANGO_FRONTEND_ORIGINS`.

При старте на Render применяются миграции и (при `SEED_DEMO=1` и `DEMO_MODE=1`) создаются демо-данные. Бесплатный Render засыпает после 15 минут без запросов; первая загрузка может занять до минуты.

### 1. Backend

```powershell
git clone https://github.com/Alibeck444/QueueFlow.git
cd QueueFlow\backend

py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

copy .env.example .env
python -c "from django.core.management.utils import get_random_secret_key as k; print(k())"
```

Вставьте сгенерированный ключ в `backend\.env` вместо `change-me`. Затем:

```powershell
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Сервер: http://127.0.0.1:8000 (админка Django: `/admin/`). Для своего суперпользователя выполните `python manage.py createsuperuser`: он автоматически получает роль «Администратор».

### 2. Frontend

В новом терминале:

```powershell
cd QueueFlow\frontend
npm install
npm run dev
```

Сайт: http://localhost:5173. Запросы `/api` и `/ws` Vite проксирует на backend, поэтому оба сервера должны быть запущены.

## Демо-аккаунты

Создаются командой `seed_demo` (работает только при `DJANGO_DEBUG=True`). Пароль у всех: `Demo-Pass-2026!`

| Логин | Роль | Окно |
|---|---|---|
| `demo_visitor` | Посетитель | — |
| `demo_staff1` | Сотрудник | №1 (справки, регистрация) |
| `demo_staff2` | Сотрудник | №2 (справки, консультация) |
| `demo_staff3` | Сотрудник | №3 (регистрация, консультация, другие услуги) |
| `demo_admin` | Администратор | — |

Табло демо-организации: http://localhost:5173/board/ID, где ID выводит команда `seed_demo`.

## Как проверить сценарий целиком

Сессия хранится в cookie, поэтому роли открывайте в разных окнах (одна из них в приватном).

1. Откройте табло `/board/ID`.
2. Войдите как `demo_visitor` и получите талон.
3. В другом окне войдите как `demo_staff1` и нажмите «Вызвать следующего»: посетитель и табло обновятся сразу.
4. Нажмите «Начать обслуживание», затем «Завершить». Талон уйдёт в историю посетителя.
5. Как `demo_admin` откройте статистику и журнал событий.

## Правила очереди

- Номер талона: префикс услуги + номер за день (`A032`). Нумерация идёт отдельно по каждой услуге, выдача защищена транзакцией и ограничением уникальности.
- У посетителя не может быть двух активных талонов на одну услугу (ограничение на уровне БД).
- Статусы и разрешённые переходы:

```
WAITING → CALLED → SERVING → COMPLETED
   ↓         ↓
CANCELLED  SKIPPED → CALLED (повторный вызов)
           CANCELLED
```

- «Вызвать следующего» берёт самый ранний ожидающий талон по услугам окна; пока окно занято, повторный вызов запрещён.
- Каждое действие записывается в журнал событий (`QueueEvent`).
- Администратор не может сменить себе роль или заблокировать себя; пользователей не удаляют, а блокируют, чтобы сохранить историю.
- Организацию или услугу с талонами удалить нельзя: их деактивируют.

## API

Все ответы в JSON. Изменяющие запросы требуют CSRF-токен (`GET /api/auth/csrf/` выставляет cookie `csrftoken`, фронтенд передаёт его в заголовке `X-CSRFToken`).

| Метод и путь | Доступ | Назначение |
|---|---|---|
| `POST /api/auth/register/`, `login/`, `logout/` | гость / вошедший | Регистрация (всегда роль «Посетитель»), вход по логину или email, выход |
| `GET /api/auth/me/` | вошедший | Текущий пользователь |
| `GET /api/organizations/`, `GET /api/services/?organization=` | вошедший | Каталог для выбора талона |
| `GET, POST /api/tickets/` | посетитель | Список (`?scope=active\|history`) и получение талона |
| `GET /api/tickets/<id>/`, `POST /api/tickets/<id>/cancel/` | посетитель | Свой талон, отмена |
| `GET /api/staff/window/` | сотрудник | Окно, текущий талон, очередь |
| `POST /api/staff/call-next/` | сотрудник | Вызвать следующего |
| `POST /api/staff/tickets/<id>/start\|complete\|skip/` | сотрудник | Смена статуса талона своего окна |
| `GET /api/board/<org_id>/` | все | Данные табло (только номера талонов) |
| `GET /api/public/overview/` | все | Цифры для главной страницы |
| `/api/admin/organizations\|services\|windows/` | администратор | CRUD |
| `/api/admin/users/` | администратор | Список, создание, правка (без удаления) |
| `GET /api/admin/stats/?date_from=&date_to=&organization=` | администратор | Статистика |
| `GET /api/admin/events/?event_type=&page=` | администратор | Журнал событий |

Чужие ресурсы возвращают `404` (а не `403`), чтобы не раскрывать, что они существуют. Ошибки правил очереди приходят как `400` с понятным текстом в поле `detail`.

### WebSocket

| Путь | Доступ | Что присылает |
|---|---|---|
| `/ws/board/<org_id>/` | все | `{"type": "queue.changed"}` при любом изменении очереди организации |
| `/ws/updates/` | вошедший | То же для талонов посетителя или для организации сотрудника |

Сервер лишь сообщает, что очередь изменилась; клиент заново запрашивает данные через REST, поэтому права проверяются в одном месте. Если сокет оборвался, интерфейс переходит на частый опрос и переподключается сам.

## Тесты

```powershell
cd backend
python manage.py test
```

Тесты покрывают выдачу и нумерацию талонов, переходы статусов, права ролей, API администратора, статистику, табло и WebSocket. Для frontend `npm run build` проверяет типы TypeScript.

## Структура проекта

```
QueueFlow/
├── backend/
│   ├── config/              # настройки, маршруты, ASGI
│   └── apps/
│       ├── accounts/        # пользователь с ролью, вход и регистрация
│       ├── catalog/         # организации, услуги, окна, seed_demo
│       ├── tickets/         # талоны, бизнес-логика (services.py), табло, WebSocket
│       └── analytics/       # статистика и журнал событий
├── frontend/src/
│   ├── api/  auth/  hooks/  components/  layouts/  pages/  types/  utils/
└── docs/design/             # макеты интерфейса
```

Вся логика очереди находится в `backend/apps/tickets/services.py`: эндпоинты только вызывают её функции, поэтому правила нельзя обойти через API.

## Настройки (`backend/.env`)

| Переменная | Значение |
|---|---|
| `DJANGO_SECRET_KEY` | Секретный ключ (обязателен) |
| `DJANGO_DEBUG` | `True` для разработки, `False` для боевого запуска |
| `DJANGO_ALLOWED_HOSTS` | Допустимые хосты через запятую |

## Ограничения и планы

- Слой WebSocket в памяти (`InMemoryChannelLayer`) работает в одном процессе. Для нескольких процессов нужен Redis (`channels_redis`).
- База SQLite подходит для разработки; для боевого запуска стоит перейти на PostgreSQL.
- Ограничение числа попыток входа и постраничный вывод истории талонов не реализованы.
- Уведомления посетителям (SMS, email) не реализованы.
