# Веб-приложение для создания музыкальных композиций

Облачная мини-DAW: React + Vite (клиент), Node.js + Express (REST API), PostgreSQL, Web Audio API.

## Запуск (Docker)

```bash
cp .env.example .env        # и задайте JWT_SECRET
docker compose up --build
```

Приложение: http://localhost:8080. Скрипт `db/create_db.sql` выполняется автоматически при первом создании тома
с данными. Чтобы пересоздать БД с нуля: `docker compose down -v`.

Почта (приветственное письмо при регистрации) по умолчанию уходит в локальный Mailpit — все письма видны на
http://localhost:8025. Поиск звуков Freesound включается ключом `FREESOUND_API_KEY` в `.env` (см. «Интеграции»).

````

## Запуск для разработки

```bash
docker compose up -d db mailpit         # PostgreSQL и локальный SMTP (необязательно)
cd server && cp .env.example .env && npm install && npm run dev     # http://localhost:3000
cd client && npm install && npm run dev                             # http://localhost:5173 (прокси /api -> :3000)
````

Web MIDI, запись с микрофона и `crypto.randomUUID` требуют HTTPS или `localhost`.

## Структура

```
db/create_db.sql        таблицы, индексы, справочник synthesizers, функции, триггеры, представления, процедуры
db/migrations/          миграции для уже созданной БД (002: уведомления, индекс поиска по названию)
server/src
  routes/               auth, projects (+ samples, samples/import), samples, notifications, integrations
  middleware/           JWT, zod-валидация, multer, rate limit, централизованный обработчик ошибок
  controllers/ services/ repositories/    слоистая архитектура
  realtime/hub.js       WebSocket-сервер уведомлений (/api/ws)
  services/             + notificationService, freesoundService (внешний API), mailService (SMTP)
server/test             интеграционные тесты API (node:test, реальная PostgreSQL)
  schemas/project.js    zod-схемы документа проекта (таблица 4.16)
client/src
  audio/                AudioEngine, Sequencer, SynthVoice, TrackChannel, effects, Exporter, MidiInput, MicRecorder, midiFile, wav
  context/              AuthContext, ProjectContext + projectReducer, UiContext
  components/           TransportBar, TrackList, Timeline, PianoRoll, NoteProperties, SynthPanel, EffectsPanel, SamplesLibrary, ExportDialog
  pages/                AuthPage, ProjectsPage, Workspace
  components/           + NotificationBell, FreesoundPanel
  context/              + NotificationContext (WebSocket с переподключением)
client/tests            тесты интерфейса (vitest + jsdom)
docker-compose.yml      db + mailpit + server + client (nginx проксирует /api и /api/ws на server)
```

## REST API

| Метод и маршрут                                                     | Назначение                                                         | ФТ     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ | ------ |
| POST /api/auth/register                                             | регистрация, сразу выдаёт токен                                    | 1      |
| POST /api/auth/login                                                | вход                                                               | 2      |
| GET /api/projects?q=&sort=&order=                                   | список проектов (v_project_summary): поиск по названию, сортировка | 5      |
| POST /api/projects                                                  | создание проекта (sp_create_project)                               | 3      |
| GET /api/projects/:id                                               | проект целиком (fn_get_project_json)                               | 5      |
| PUT /api/projects/:id                                               | сохранение, одна транзакция (sp_save_project), до 5 МБ             | 4      |
| DELETE /api/projects/:id                                            | удаление проекта и файлов (sp_delete_project)                      | 6      |
| POST /api/projects/:id/samples                                      | загрузка файла / записи, до 30 МБ                                  | 23, 24 |
| GET /api/samples/:id                                                | выдача файла владельцу проекта                                     | 25     |
| GET /api/integrations/status                                        | какие внешние сервисы настроены                                    | —      |
| GET /api/integrations/freesound/search?q=&sort=&page=               | поиск звуков в каталоге Freesound                                  | —      |
| POST /api/projects/:id/samples/import                               | импорт звука Freesound в библиотеку проекта, `{ "soundId": 123 }`  | —      |
| GET /api/notifications?unread=&limit=                               | список уведомлений и число непрочитанных                           | —      |
| POST /api/notifications/read-all, PATCH /api/notifications/:id/read | отметить прочитанными                                              | —      |
| DELETE /api/notifications/:id, DELETE /api/notifications            | удалить одно / все                                                 | —      |
| WebSocket /api/ws                                                   | доставка уведомлений в реальном времени                            | —      |

**Поиск и сортировка проектов.** `q` — подстрока названия без учёта регистра (`%` и `_` ищутся буквально, до 100 символов);
`sort` — `updated` (по умолчанию), `created`, `name`, `bpm`, `tracks`, `notes`; `order` — `asc` или `desc`.
Недопустимые значения дают 400, имя колонки в SQL берётся из белого списка.

## Интеграции с внешними сервисами

- **Freesound** (каталог звуков, https://freesound.org/docs/api/): вкладка «Freesound» в рабочей области — поиск по
  ключевым словам, сортировка (релевантность, популярность, оценки, новизна, длительность), предпрослушивание и импорт
  найденного звука в библиотеку проекта. Сервер скачивает MP3-превью (только с доменов `freesound.org`, не более 30 МБ),
  сохраняет автора и источник в названии файла (требование лицензий Creative Commons). Ключ API бесплатный:
  https://freesound.org/apiv2/apply → `FREESOUND_API_KEY` в `.env`. Без ключа API отвечает 503, вкладка показывает подсказку.
- **Почта (SMTP)**: приветственное письмо при регистрации (nodemailer). По умолчанию — Mailpit из `docker-compose.yml`;
  для реальной почты задайте `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
  Сбой почты не отменяет регистрацию.

## Уведомления (WebSocket)

Клиент после входа открывает `ws(s)://<хост>/api/ws` и первым сообщением присылает `{ "type": "auth", "token": "<JWT>" }`
(токен не передаётся в адресе, чтобы не попадать в журналы). Сервер отвечает `{ "type": "ready" }` и далее присылает:

- `notification` — сохранённое в БД уведомление (регистрация, создание и удаление проекта, импорт звука); отображается
  всплывающим окном и в списке под колокольчиком со счётчиком непрочитанных;
- `project_saved` — тот же проект сохранён в другой вкладке или на другом устройстве (в БД не пишется): рабочая область
  предупреждает, что следующее сохранение заменит чужие изменения. Вкладки различаются заголовком `X-Client-Id`.

Соединение проверяется ping/pong раз в 30 секунд, при обрыве клиент переподключается с нарастающей задержкой и
подгружает пропущенные уведомления. Неавторизованное соединение закрывается через 5 секунд.

## Тесты

```bash
cd server && DATABASE_URL=postgres://daw:daw@localhost:5432/daw npm test   # нужна БД с применённым create_db.sql
cd client && npm test
```

Серверные тесты работают с настоящей PostgreSQL и поднимают тестовый SMTP-сервер; Freesound подменяется заглушкой
(в интернет тесты не ходят). Они проверяют регистрацию и вход, хэширование пароля, валидацию, поиск и сортировку
(включая спецсимволы и попытки инъекции), WebSocket, уведомления, письмо и импорт звука.

Чужой проект/файл всегда даёт 404. Ошибки: `{ "error": { "code", "message" } }`.
