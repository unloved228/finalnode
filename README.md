# Autoservice API — backend автомастерской

REST API для автомастерской: клиенты регистрируются, добавляют свои автомобили и создают заказы на ремонт.
Администратор (мастер) видит все заказы, меняет статус и назначает цену.

**Стек:** Node.js, Express, Sequelize, PostgreSQL, JWT (access/refresh), Swagger UI, Jest + Supertest, Docker Compose.

## Модели и связи

```
User (id, name, email, passwordHash, role[client|admin], refreshToken)
  │ 1──∞
Car (id, brand, model, year, plate, userId → User)
  │ 1──∞
Order (id, description, status[new|in_progress|done|cancelled], price, carId → Car, userId → User)
```

- Пользователь имеет много автомобилей, автомобиль имеет много заказов.
- `Order.userId` — владелец заказа (хозяин автомобиля), по нему проверяется доступ.

## Роли

| Действие | client | admin |
|---|---|---|
| Регистрация / логин | да | да |
| Свои автомобили: CRUD | да | — |
| Все автомобили: CRUD | нет | да |
| Свои заказы: создать, читать | да | да |
| Изменить описание заказа | свой, пока статус `new` | любой |
| Менять `status` и `price` | нет | да |
| Удалить заказ | свой, пока статус `new` | любой |
| Список пользователей `/api/users` | нет (403) | да |

Админ создаётся автоматически при старте из `ADMIN_EMAIL` / `ADMIN_PASSWORD`
(по умолчанию `admin@autoservice.com` / `admin123`). Через регистрацию можно создать только клиента.

## Запуск через Docker Compose

```bash
docker compose up --build
```

- API: http://localhost:3000
- Swagger: http://localhost:3000/api/docs

## Запуск без Docker

```bash
npm install
cp .env.example .env     # либо задайте переменные окружения; без DATABASE_URL используется SQLite
npm start
```

## Тесты

```bash
npm install
npm test
```

27 тестов (Jest + Supertest) на SQLite in-memory: регистрация, логин, refresh, CRUD с токеном,
роли, проверка владельца, фильтрация и пагинация.

## Переменные окружения

| Переменная | Описание |
|---|---|
| `PORT` | порт (по умолчанию 3000) |
| `DATABASE_URL` | строка подключения PostgreSQL |
| `DB_SSL` | `true`, если БД требует SSL (Render/Railway внешняя) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | секреты токенов |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | данные администратора |

## Эндпоинты

Все, кроме `/api/auth/register` и `/api/auth/login`, требуют заголовок `Authorization: Bearer <accessToken>`.
Access-токен живёт 15 минут, refresh — 7 дней.

### Auth
| Метод | URL | Описание |
|---|---|---|
| POST | `/api/auth/register` | регистрация клиента |
| POST | `/api/auth/login` | вход, возвращает access + refresh |
| POST | `/api/auth/refresh` | новая пара токенов по refresh |
| POST | `/api/auth/logout` | выход (refresh аннулируется) |

### Users
| Метод | URL | Описание |
|---|---|---|
| GET | `/api/users?page&limit&role` | список пользователей (admin) |

### Cars
| Метод | URL | Описание |
|---|---|---|
| POST | `/api/cars` | добавить автомобиль |
| GET | `/api/cars?page&limit&brand&year&userId` | список (клиент — свои, админ — все) |
| GET | `/api/cars/:id` | получить (владелец/админ) |
| PUT | `/api/cars/:id` | изменить (владелец/админ) |
| DELETE | `/api/cars/:id` | удалить (владелец/админ) |

### Orders
| Метод | URL | Описание |
|---|---|---|
| POST | `/api/orders` | создать заказ на свой автомобиль |
| GET | `/api/orders?page&limit&status&carId&userId` | список (клиент — свои, админ — все) |
| GET | `/api/orders/:id` | получить (владелец/админ) |
| PUT | `/api/orders/:id` | изменить (см. таблицу ролей) |
| DELETE | `/api/orders/:id` | удалить (см. таблицу ролей) |

### Служебные
`GET /health` — проверка работоспособности, `GET /api/docs` — Swagger UI.

Формат списков: `{ "data": [...], "meta": { "page", "limit", "total", "pages" } }`.

## Деплой на Render

1. Залить проект на GitHub.
2. Render → New → **PostgreSQL** (бесплатный) → скопировать *Internal Database URL*.
3. Render → New → **Web Service** → репозиторий, Runtime **Docker**.
4. Environment: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
   (если используете External URL — добавить `DB_SSL=true`).
5. После деплоя: `https://<имя>.onrender.com/api/docs`.

(Railway: New Project → Deploy from GitHub + Add PostgreSQL, переменные те же.)

Sequelize