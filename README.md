# Event Management Portal

Node.js (Express + Sequelize ORM) backend with a React (Vite) admin/user UI.

| Layer | Tech |
|---|---|
| API | Node.js, Express 5, Sequelize ORM, Joi validation, JWT, Multer (uploads), Socket.IO (real-time logout), Luxon (time zones) |
| DB | SQLite by default (zero setup, file included) — MySQL supported by changing 3 env vars |
| UI | React 19, React Router, Axios, plain CSS |
| Quality | ESLint (both apps), automated API tests (`node:test` + supertest) |

## 1. Quick start (2 minutes)

**Requirements:** Node.js 20.19+ (developed on Node 24) and npm. Nothing else — no database server needed. (The backend alone runs on Node 18+; 20.19+ is only needed to run/build the Vite UI, whose build is already included.)

```bash
cd backend
npm install
npm start            # http://localhost:5000  (creates tables + demo users/categories on first run)
```

The React app is **already built** (`frontend/dist`), and the backend serves it, so open **http://localhost:5000**.

The zip ships with `backend/database.sqlite` already containing the demo users, categories and three sample events (with photos in `backend/uploads`). Delete that file any time to start from a clean DB — it is re-created and re-seeded on the next `npm start`.

### Demo logins

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `Admin@123` |
| User | `alice` | `Alice@123` |
| User | `bob` | `Bob@1234` |

### Development mode (hot reload for the UI)

```bash
# terminal 1
cd backend && npm install && npm run dev      # API on :5000
# terminal 2
cd frontend && npm install && npm run dev     # UI on http://localhost:5173 (proxies /api, /uploads, /socket.io to :5000)
```

To rebuild the UI bundle served by the backend: `cd frontend && npm run build`.

### Optional scripts

| Command (in `backend/`) | What it does |
|---|---|
| `npm run seed:demo` | Adds 3 sample events with generated photos (only if there are no events) |
| `npm test` | Runs the API test suite on a throw-away temp database |
| `npm run lint` | ESLint (also `npm run lint` in `frontend/`) |

## 2. Using MySQL instead of SQLite

1. Create an empty database: `CREATE DATABASE event_portal CHARACTER SET utf8mb4;`
2. `cp backend/.env.example backend/.env` and set:
   ```
   DB_DIALECT=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=event_portal
   DB_USER=root
   DB_PASSWORD=your_password
   ```
3. `npm start` — Sequelize creates all tables on boot and seeds the demo users/categories.

All timestamps are stored in **UTC** (`timezone: '+00:00'` for MySQL), so behaviour is identical on both databases. *(MySQL support is wired through Sequelize but was not run in the dev environment — SQLite is the verified path.)*

## 3. Feature checklist

### API tasks
| # | Requirement | Endpoint |
|---|---|---|
| 1 | Login (username + password) | `POST /api/auth/login` |
| 2 | Add event (title, description, category, multiple photos, publish date-time). Hidden from the list until the publish time | `POST /api/events` (multipart) |
| 3 | Delete event | `DELETE /api/events/:id` |
| 4 | List events in the **user's time zone** | `GET /api/events` |

### Admin (UI + API)
| Requirement | Where |
|---|---|
| See all events with **user info**, **media info**, and a **Published / Not published** filter (publish time passed ⇒ Published, otherwise "Waiting for publish time") | UI: *Manage events* · API: `GET /api/admin/events?status=all\|published\|not_published\|deleted` |
| Delete **temporarily** (soft delete, restorable) or **permanently** (rows + photo files removed) after a confirmation dialog | UI modal · API: `DELETE /api/admin/events/:id?type=temporary\|permanent`, restore: `POST /api/admin/events/:id/restore` |
| Add and view **nested categories** on a separate page (add inside any category, unlimited depth) | UI: *Categories* · API: `GET/POST /api/categories` |

### Extras
* **Single login at a time** with **real-time logout** (see §5)
* Login **rate limiter** (10 attempts / 15 min / IP, configurable)
* Validation everywhere (Joi on the server, HTML + JS checks in the UI), consistent error format
* Helmet, CORS, bcrypt password hashing, upload type/size/count limits, uploaded files cleaned up if a request fails

## 4. API reference

Base URL `http://localhost:5000/api`. Send `Authorization: Bearer <token>` on everything except login, and (recommended) `X-Timezone: <IANA zone>` such as `Asia/Kolkata`. A ready-made **Postman collection** is in `postman/Event-Portal.postman_collection.json` (the Login request stores the token automatically).

Responses look like `{ "success": true, "data": … }`; errors like `{ "success": false, "code": "VALIDATION_ERROR", "message": "…", "errors": [{ "field", "message" }] }`.

### `POST /auth/login`
```json
{ "username": "admin", "password": "Admin@123" }
```
→ `{ data: { token, user: { id, name, username, email, role }, replacedPreviousSession } }`

### `POST /auth/logout` · `GET /auth/me`

### `POST /events` — `multipart/form-data`
| Field | Rules |
|---|---|
| `title` | 3–200 chars |
| `description` | 10–5000 chars |
| `categoryId` | existing category |
| `publishAt` | local date-time **in `timezone`**, e.g. `2026-12-31T18:30` (an ISO string with an offset/`Z` is also accepted) |
| `timezone` | optional IANA zone; defaults to the `X-Timezone` header, then UTC |
| `photos` | 1–5 images (JPEG/PNG/GIF/WebP), ≤ 5 MB each; repeat the field for each file |

```bash
curl -X POST http://localhost:5000/api/events \
  -H "Authorization: Bearer $TOKEN" -H "X-Timezone: Asia/Kolkata" \
  -F title="Launch party" -F description="Product launch celebration" \
  -F categoryId=1 -F publishAt="2026-12-31T18:30" \
  -F photos=@a.jpg -F photos=@b.jpg
```

### `GET /events?page=1&limit=10&categoryId=`
Only events whose publish time has passed. `categoryId` also matches all nested sub-categories.

### `DELETE /events/:id`
Soft-deletes. Owners can delete their own events, admins any. `?permanent=true` is admin-only.

### `GET /admin/events?status=&page=&limit=` · `DELETE /admin/events/:id?type=` · `POST /admin/events/:id/restore`  *(admin)*

### `GET /categories` (nested tree) · `GET /categories?flat=true` (with `path`) · `POST /categories` *(admin)*
```json
{ "name": "Hands-on", "parentId": 12 }
```
`parentId` omitted/`null` = top level. Sibling names are unique (case-insensitive).

### Event object
```json
{
  "id": 1, "title": "Indie Rock Night", "description": "…",
  "category": { "id": 2, "name": "Rock", "path": "Music > Rock" },
  "media": [{ "id": 1, "url": "/uploads/<uuid>.png", "originalName": "rock-1.png", "mimeType": "image/png", "size": 1484 }],
  "publishAt": "2020-01-01T04:30:00.000Z",
  "publishAtLocal": "2019-12-31T23:30:00.000-05:00",
  "publishAtDisplay": "31 Dec 2019, 11:30 PM EST",
  "timezone": "America/New_York",
  "status": "published",
  "author": { "id": 2, "name": "Alice Johnson" }
}
```
Admin responses also include the author's `username`/`email` and `deletedAt`.

## 5. How the tricky parts work

### Time zones
* The DB only ever stores **UTC**.
* **Input:** the creator picks a wall-clock time; the server converts it using the supplied IANA zone (`2026-12-31T18:30` + `Asia/Kolkata` ⇒ `2026-12-31T13:00:00Z`). DST is handled by Luxon.
* **Output:** every list endpoint renders `publishAt` in the caller's zone (`X-Timezone` header or `?tz=`), returning the UTC instant, the local ISO time with offset, and a display string.
* The UI auto-detects the browser zone (shown in the top bar) and sends it on every request.
* "Published" is decided on the server by comparing `publishAt` with the current UTC time, so it never depends on a client clock.

### Single login at a time (the Safari → Chrome scenario)
1. Each login creates a new random **session id**, stores it on the user row, and embeds it in the JWT.
2. Every request checks the token's session id against the user's current one — an older token gets `401 SESSION_INVALIDATED`.
3. **Real time:** the browser keeps a Socket.IO connection joined to a room for its session id. When the same user logs in elsewhere, the server emits `force-logout` to the *old* session's room only, and the old browser is immediately sent to the login page with the message *"You have logged in from another browser, so you have been logged out here."* Works both directions.
4. If the old browser was offline/asleep, the next API call (or socket reconnect) shows the same message.

**To try it:** open http://localhost:5000 in Chrome and Safari (or normal + private window), log in as `alice` in the first, then in the second — the first logs out instantly.

> Because the token lives in `localStorage`, two *tabs* in the same browser share one session (expected).

## 6. Project structure
```
backend/
  src/
    config/        env + Sequelize connection
    models/        User, Category (self-referencing), Event (soft delete), EventMedia
    routes/        auth, events, categories, admin
    services/      eventService, categoryService (business logic)
    middleware/    auth, timezone, validate (Joi), upload (Multer), errorHandler
    socket.js      real-time force-logout
    seed.js        demo users + categories    seedDemo.js  sample events
  tests/api.test.js
frontend/src/      pages (Login, Events, AdminEvents, AdminCategories), components, context/AuthContext
postman/           importable collection
```

## 7. Assumptions
* Any logged-in user can create events and delete their own; only admins can manage categories, see all events, delete permanently and restore.
* There is no self-registration (not in scope) — users are seeded; add more rows to `users` with a bcrypt hash if needed.
* A category cannot be deleted while it has sub-categories or events (API only: `DELETE /api/categories/:id`).
* Scheduling a publish time in the past is allowed and simply publishes immediately.
* Set a strong `JWT_SECRET` in `backend/.env` for anything beyond local testing.
