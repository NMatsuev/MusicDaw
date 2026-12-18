# Веб-приложение для создания музыкальных композиций

Облачная мини-DAW: React + Vite (клиент), Node.js + Express (REST API), PostgreSQL, Web Audio API.

## Запуск (Docker)

```bash
cp .env.example .env        # и задать JWT_SECRET
docker compose up --build
```

Приложение: http://localhost:8080. Скрипт `db/create_db.sql` выполняется автоматически при первом создании тома
с данными. Чтобы пересоздать БД с нуля: `docker compose down -v`.

## Запуск для разработки

```bash
docker compose up -d db                 # только PostgreSQL
cd server && cp .env.example .env && npm install && npm run dev     # http://localhost:3000
cd client && npm install && npm run dev                             # http://localhost:5173 (прокси /api -> :3000)
```

Web MIDI, запись с микрофона и `crypto.randomUUID` требуют HTTPS или `localhost`.

## Структура

```
db/create_db.sql        таблицы, индексы, справочник synthesizers, функции, триггеры, представления, процедуры
server/src
  routes/               auth, projects (+ POST /:id/samples), samples
  middleware/           JWT, zod-валидация, multer, rate limit, централизованный обработчик ошибок
  controllers/ services/ repositories/    слоистая архитектура
  schemas/project.js    zod-схемы документа проекта (таблица 4.16)
client/src
  audio/                AudioEngine, Sequencer, SynthVoice, TrackChannel, effects, Exporter, MidiInput, MicRecorder, midiFile, wav
  context/              AuthContext, ProjectContext + projectReducer, UiContext
  components/           TransportBar, TrackList, Timeline, PianoRoll, NoteProperties, SynthPanel, EffectsPanel, SamplesLibrary, ExportDialog
  pages/                AuthPage, ProjectsPage, Workspace
docker-compose.yml      db + server + client (nginx проксирует /api на server)
```

## REST API

| Метод и маршрут | Назначение | ФТ |
|---|---|---|
| POST /api/auth/register | регистрация, сразу выдаёт токен | 1 |
| POST /api/auth/login | вход | 2 |
| GET /api/projects | список проектов (v_project_summary) | 5 |
| POST /api/projects | создание проекта (sp_create_project) | 3 |
| GET /api/projects/:id | проект целиком (fn_get_project_json) | 5 |
| PUT /api/projects/:id | сохранение, одна транзакция (sp_save_project), до 5 МБ | 4 |
| DELETE /api/projects/:id | удаление проекта и файлов (sp_delete_project) | 6 |
| POST /api/projects/:id/samples | загрузка файла / записи, до 30 МБ | 23, 24 |
| GET /api/samples/:id | выдача файла владельцу проекта | 25 |

Чужой проект/файл всегда даёт 404. Ошибки: `{ "error": { "code", "message" } }`.
