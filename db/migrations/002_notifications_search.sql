-- =====================================================================
-- 002_notifications_search.sql — миграция для УЖЕ созданной базы данных.
-- Добавляет таблицу уведомлений и индексы для поиска/сортировки проектов.
-- Скрипт идемпотентен (можно запускать повторно). Для новой базы эти же
-- объекты уже входят в create_db.sql.
--
--   docker compose exec -T db psql -U daw -d daw < db/migrations/002_notifications_search.sql
-- =====================================================================

CREATE TABLE IF NOT EXISTS notifications (
    notification_id bigint       GENERATED ALWAYS AS IDENTITY,
    user_id         integer      NOT NULL,
    notif_type      varchar(30)  NOT NULL,
    title           varchar(150) NOT NULL,
    body            varchar(500) NOT NULL DEFAULT '',
    data            jsonb        NOT NULL DEFAULT '{}'::jsonb,
    is_read         boolean      NOT NULL DEFAULT false,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT pk_notifications PRIMARY KEY (notification_id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT ck_notif_type CHECK (notif_type IN
        ('welcome', 'project_created', 'project_deleted', 'sample_imported', 'system')),
    CONSTRAINT ck_notif_data CHECK (jsonb_typeof(data) = 'object')
);
CREATE INDEX IF NOT EXISTS ix_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_unread ON notifications (user_id) WHERE NOT is_read;

-- поиск проектов по названию без учёта регистра и сортировка по названию
CREATE INDEX IF NOT EXISTS ix_projects_user_name ON projects (user_id, lower(name));
