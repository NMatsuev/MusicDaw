-- =====================================================================
-- create_db.sql — «Веб-приложение для создания музыкальных композиций»
-- PostgreSQL 14+ (рассчитано на 16). Содержит: таблицы, индексы,
-- справочные данные, функции, триггеры, представления и процедуры.
-- При запуске через docker compose выполняется автоматически при первом
-- создании тома с данными.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 4.5.1 Таблицы
-- ---------------------------------------------------------------------
CREATE TABLE users (
    user_id       integer      GENERATED ALWAYS AS IDENTITY,
    login         varchar(50)  NOT NULL,
    email         varchar(255) NOT NULL,
    password_hash varchar(100) NOT NULL,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT ck_users_login_len CHECK (char_length(btrim(login)) >= 3),
    CONSTRAINT ck_users_email_fmt CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);
CREATE UNIQUE INDEX ux_users_login_lower ON users (lower(login));
CREATE UNIQUE INDEX ux_users_email_lower ON users (lower(email));

CREATE TABLE synthesizers (
    synth_id         integer       GENERATED ALWAYS AS IDENTITY,
    code             varchar(30)   NOT NULL,
    name             varchar(60)   NOT NULL,
    description      varchar(255),
    default_waveform varchar(10)   NOT NULL,
    default_attack   numeric(5,3)  NOT NULL,
    default_decay    numeric(5,3)  NOT NULL,
    default_sustain  numeric(4,3)  NOT NULL,
    default_release  numeric(5,3)  NOT NULL,
    default_cutoff   numeric(7,1)  NOT NULL,
    default_q        numeric(5,2)  NOT NULL,
    CONSTRAINT pk_synthesizers PRIMARY KEY (synth_id),
    CONSTRAINT uq_synthesizers_code UNIQUE (code),
    CONSTRAINT ck_synth_wave    CHECK (default_waveform IN ('sine','square','sawtooth','triangle')),
    CONSTRAINT ck_synth_attack  CHECK (default_attack  BETWEEN 0 AND 5),
    CONSTRAINT ck_synth_decay   CHECK (default_decay   BETWEEN 0 AND 5),
    CONSTRAINT ck_synth_sustain CHECK (default_sustain BETWEEN 0 AND 1),
    CONSTRAINT ck_synth_release CHECK (default_release BETWEEN 0 AND 10),
    CONSTRAINT ck_synth_cutoff  CHECK (default_cutoff  BETWEEN 20 AND 20000),
    CONSTRAINT ck_synth_q       CHECK (default_q       BETWEEN 0.1 AND 30)
);

CREATE TABLE projects (
    project_id    integer      GENERATED ALWAYS AS IDENTITY,
    user_id       integer      NOT NULL,
    name          varchar(100) NOT NULL,
    bpm           numeric(5,2) NOT NULL DEFAULT 120,
    beats_per_bar smallint     NOT NULL DEFAULT 4,
    beat_unit     smallint     NOT NULL DEFAULT 4,
    length_bars   smallint     NOT NULL DEFAULT 32,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT pk_projects PRIMARY KEY (project_id),
    CONSTRAINT fk_projects_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT ck_projects_name  CHECK (char_length(btrim(name)) > 0),
    CONSTRAINT ck_projects_bpm   CHECK (bpm BETWEEN 20 AND 300),
    CONSTRAINT ck_projects_beats CHECK (beats_per_bar BETWEEN 1 AND 16),
    CONSTRAINT ck_projects_unit  CHECK (beat_unit IN (2,4,8,16)),
    CONSTRAINT ck_projects_len   CHECK (length_bars BETWEEN 1 AND 999)
);
CREATE INDEX ix_projects_user_updated ON projects (user_id, updated_at DESC);
CREATE INDEX ix_projects_user_name ON projects (user_id, lower(name));

CREATE TABLE tracks (
    track_id   uuid         NOT NULL,
    project_id integer      NOT NULL,
    track_type varchar(5)   NOT NULL,
    name       varchar(100) NOT NULL,
    position   smallint     NOT NULL,
    color      char(7)      NOT NULL,
    volume     numeric(4,3) NOT NULL DEFAULT 0.8,
    pan        numeric(4,3) NOT NULL DEFAULT 0,
    is_muted   boolean      NOT NULL DEFAULT false,
    is_solo    boolean      NOT NULL DEFAULT false,
    synth_id   integer,
    CONSTRAINT pk_tracks PRIMARY KEY (track_id),
    CONSTRAINT fk_tracks_project FOREIGN KEY (project_id) REFERENCES projects (project_id) ON DELETE CASCADE,
    CONSTRAINT fk_tracks_synth   FOREIGN KEY (synth_id)   REFERENCES synthesizers (synth_id) ON DELETE RESTRICT,
    CONSTRAINT ck_tracks_type   CHECK (track_type IN ('midi','audio')),
    CONSTRAINT ck_tracks_color  CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT ck_tracks_volume CHECK (volume BETWEEN 0 AND 1),
    CONSTRAINT ck_tracks_pan    CHECK (pan BETWEEN -1 AND 1),
    CONSTRAINT ck_tracks_synth  CHECK ((track_type = 'midi' AND synth_id IS NOT NULL)
                                    OR (track_type = 'audio' AND synth_id IS NULL)),
    CONSTRAINT uq_tracks_position UNIQUE (project_id, position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX ix_tracks_synth ON tracks (synth_id) WHERE synth_id IS NOT NULL;

CREATE TABLE synth_settings (
    track_id         uuid         NOT NULL,
    waveform         varchar(10)  NOT NULL,
    attack_sec       numeric(5,3) NOT NULL,
    decay_sec        numeric(5,3) NOT NULL,
    sustain_level    numeric(4,3) NOT NULL,
    release_sec      numeric(5,3) NOT NULL,
    filter_cutoff_hz numeric(7,1) NOT NULL,
    filter_q         numeric(5,2) NOT NULL,
    CONSTRAINT pk_synth_settings PRIMARY KEY (track_id),
    CONSTRAINT fk_synth_settings_track FOREIGN KEY (track_id) REFERENCES tracks (track_id) ON DELETE CASCADE,
    CONSTRAINT ck_ss_wave    CHECK (waveform IN ('sine','square','sawtooth','triangle')),
    CONSTRAINT ck_ss_attack  CHECK (attack_sec  BETWEEN 0 AND 5),
    CONSTRAINT ck_ss_decay   CHECK (decay_sec   BETWEEN 0 AND 5),
    CONSTRAINT ck_ss_sustain CHECK (sustain_level BETWEEN 0 AND 1),
    CONSTRAINT ck_ss_release CHECK (release_sec BETWEEN 0 AND 10),
    CONSTRAINT ck_ss_cutoff  CHECK (filter_cutoff_hz BETWEEN 20 AND 20000),
    CONSTRAINT ck_ss_q       CHECK (filter_q BETWEEN 0.1 AND 30)
);

CREATE TABLE notes (
    note_id       uuid     NOT NULL,
    track_id      uuid     NOT NULL,
    pitch         smallint NOT NULL,
    start_tick    integer  NOT NULL,
    duration_tick integer  NOT NULL,
    velocity      smallint NOT NULL DEFAULT 100,
    CONSTRAINT pk_notes PRIMARY KEY (note_id),
    CONSTRAINT fk_notes_track FOREIGN KEY (track_id) REFERENCES tracks (track_id) ON DELETE CASCADE,
    CONSTRAINT ck_notes_pitch    CHECK (pitch BETWEEN 0 AND 127),
    CONSTRAINT ck_notes_start    CHECK (start_tick >= 0),
    CONSTRAINT ck_notes_duration CHECK (duration_tick > 0),
    CONSTRAINT ck_notes_velocity CHECK (velocity BETWEEN 1 AND 127)
);
CREATE INDEX ix_notes_track_start ON notes (track_id, start_tick);

CREATE TABLE audio_files (
    file_id       integer       GENERATED ALWAYS AS IDENTITY,
    project_id    integer       NOT NULL,
    original_name varchar(255)  NOT NULL,
    storage_path  varchar(500)  NOT NULL,
    mime_type     varchar(50)   NOT NULL,
    size_bytes    bigint        NOT NULL,
    duration_sec  numeric(10,3) NOT NULL,
    sample_rate   integer,
    source        varchar(10)   NOT NULL,
    uploaded_at   timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT pk_audio_files PRIMARY KEY (file_id),
    CONSTRAINT fk_audio_files_project FOREIGN KEY (project_id) REFERENCES projects (project_id) ON DELETE CASCADE,
    CONSTRAINT uq_audio_files_path UNIQUE (storage_path),
    CONSTRAINT ck_af_size   CHECK (size_bytes > 0),
    CONSTRAINT ck_af_dur    CHECK (duration_sec > 0),
    CONSTRAINT ck_af_rate   CHECK (sample_rate IS NULL OR sample_rate BETWEEN 8000 AND 192000),
    CONSTRAINT ck_af_source CHECK (source IN ('upload','recording'))
);
CREATE INDEX ix_audio_files_project ON audio_files (project_id);

CREATE TABLE audio_clips (
    clip_id      uuid          NOT NULL,
    track_id     uuid          NOT NULL,
    file_id      integer       NOT NULL,
    start_tick   integer       NOT NULL,
    offset_sec   numeric(10,3) NOT NULL DEFAULT 0,
    duration_sec numeric(10,3) NOT NULL,
    CONSTRAINT pk_audio_clips PRIMARY KEY (clip_id),
    CONSTRAINT fk_audio_clips_track FOREIGN KEY (track_id) REFERENCES tracks (track_id) ON DELETE CASCADE,
    CONSTRAINT fk_audio_clips_file  FOREIGN KEY (file_id)  REFERENCES audio_files (file_id) ON DELETE CASCADE,
    CONSTRAINT ck_ac_start  CHECK (start_tick >= 0),
    CONSTRAINT ck_ac_offset CHECK (offset_sec >= 0),
    CONSTRAINT ck_ac_dur    CHECK (duration_sec > 0)
);
CREATE INDEX ix_audio_clips_track ON audio_clips (track_id, start_tick);
CREATE INDEX ix_audio_clips_file  ON audio_clips (file_id);

CREATE TABLE track_effects (
    effect_id   uuid        NOT NULL,
    track_id    uuid        NOT NULL,
    effect_type varchar(10) NOT NULL,
    position    smallint    NOT NULL,
    is_enabled  boolean     NOT NULL DEFAULT true,
    params      jsonb       NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT pk_track_effects PRIMARY KEY (effect_id),
    CONSTRAINT fk_track_effects_track FOREIGN KEY (track_id) REFERENCES tracks (track_id) ON DELETE CASCADE,
    CONSTRAINT ck_te_type   CHECK (effect_type IN ('reverb','delay','compressor')),
    CONSTRAINT ck_te_params CHECK (jsonb_typeof(params) = 'object'),
    CONSTRAINT uq_track_effects_position UNIQUE (track_id, position) DEFERRABLE INITIALLY DEFERRED
);

-- Уведомления пользователя (хранятся, чтобы не пропасть, если вкладка была закрыта;
-- в открытое приложение доставляются дополнительно через WebSocket)
CREATE TABLE notifications (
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
CREATE INDEX ix_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX ix_notifications_unread ON notifications (user_id) WHERE NOT is_read;

-- ---------------------------------------------------------------------
-- Справочные данные: встроенные синтезаторы (идентификаторы 1..4 зеркально
-- продублированы в client/src/audio/synthCatalog.js)
-- ---------------------------------------------------------------------
INSERT INTO synthesizers
    (code, name, description, default_waveform, default_attack, default_decay,
     default_sustain, default_release, default_cutoff, default_q)
VALUES
    ('sine_wave',    'Sine Wave',    'Чистый мягкий тон',     'sine',     0.010, 0.150, 0.800, 0.200, 12000, 0.70),
    ('square_lead',  'Square Lead',  'Яркий сольный тембр',   'square',   0.005, 0.100, 0.700, 0.150,  6000, 1.50),
    ('saw_bass',     'Saw Bass',     'Плотный басовый тембр', 'sawtooth', 0.005, 0.200, 0.600, 0.100,  1800, 2.00),
    ('triangle_pad', 'Triangle Pad', 'Медленный мягкий пэд',  'triangle', 0.400, 0.500, 0.800, 0.900,  8000, 0.70);

-- ---------------------------------------------------------------------
-- 4.5.4 Функции (не изменяют данные)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_user_owns_project(p_user_id integer, p_project_id integer)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM projects WHERE project_id = p_project_id AND user_id = p_user_id);
$$;

CREATE OR REPLACE FUNCTION fn_project_duration_sec(p_project_id integer)
RETURNS numeric LANGUAGE sql STABLE AS $$
    SELECT p.length_bars * p.beats_per_bar * (4.0 / p.beat_unit) * 60.0 / p.bpm
    FROM projects p WHERE p.project_id = p_project_id;
$$;

CREATE OR REPLACE FUNCTION fn_project_storage_bytes(p_project_id integer)
RETURNS bigint LANGUAGE sql STABLE AS $$
    SELECT COALESCE(sum(size_bytes), 0)::bigint FROM audio_files WHERE project_id = p_project_id;
$$;

-- Полный JSON-документ проекта. Для чужого или несуществующего проекта — NULL.
CREATE OR REPLACE FUNCTION fn_get_project_json(p_user_id integer, p_project_id integer)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_doc jsonb;
BEGIN
    IF NOT fn_user_owns_project(p_user_id, p_project_id) THEN
        RETURN NULL;
    END IF;

    SELECT jsonb_build_object(
        'id', p.project_id,
        'name', p.name,
        'bpm', p.bpm,
        'timeSignature', jsonb_build_object('numerator', p.beats_per_bar, 'denominator', p.beat_unit),
        'lengthBars', p.length_bars,
        'audioFiles', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                       'id', f.file_id, 'name', f.original_name,
                       'durationSec', f.duration_sec, 'source', f.source)
                   ORDER BY f.file_id)
            FROM audio_files f WHERE f.project_id = p.project_id), '[]'::jsonb),
        'tracks', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', t.track_id, 'type', t.track_type, 'name', t.name,
                    'position', t.position, 'color', t.color,
                    'volume', t.volume, 'pan', t.pan,
                    'mute', t.is_muted, 'solo', t.is_solo,
                    'notes', COALESCE((
                        SELECT jsonb_agg(jsonb_build_object(
                                   'id', n.note_id, 'pitch', n.pitch, 'start', n.start_tick,
                                   'duration', n.duration_tick, 'velocity', n.velocity)
                               ORDER BY n.start_tick, n.pitch)
                        FROM notes n WHERE n.track_id = t.track_id), '[]'::jsonb),
                    'clips', COALESCE((
                        SELECT jsonb_agg(jsonb_build_object(
                                   'id', c.clip_id, 'fileId', c.file_id, 'start', c.start_tick,
                                   'offset', c.offset_sec, 'duration', c.duration_sec)
                               ORDER BY c.start_tick)
                        FROM audio_clips c WHERE c.track_id = t.track_id), '[]'::jsonb),
                    'effects', COALESCE((
                        SELECT jsonb_agg(jsonb_build_object(
                                   'id', e.effect_id, 'type', e.effect_type,
                                   'enabled', e.is_enabled, 'params', e.params)
                               ORDER BY e.position)
                        FROM track_effects e WHERE e.track_id = t.track_id), '[]'::jsonb)
                )
                || CASE WHEN t.track_type = 'midi' THEN
                       jsonb_build_object('synth', jsonb_build_object(
                           'id', t.synth_id,
                           'settings', (
                               SELECT jsonb_build_object(
                                          'waveform', s.waveform, 'attack', s.attack_sec,
                                          'decay', s.decay_sec, 'sustain', s.sustain_level,
                                          'release', s.release_sec, 'cutoff', s.filter_cutoff_hz,
                                          'resonance', s.filter_q)
                               FROM synth_settings s WHERE s.track_id = t.track_id)))
                   ELSE '{}'::jsonb END
                ORDER BY t.position)
            FROM tracks t WHERE t.project_id = p.project_id), '[]'::jsonb)
    )
    INTO v_doc
    FROM projects p
    WHERE p.project_id = p_project_id;

    RETURN v_doc;
END;
$$;

-- ---------------------------------------------------------------------
-- 4.5.3 Триггеры (триггерная функция каждого имеет префикс tf_)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION tf_users_normalize() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.login := btrim(NEW.login);
    NEW.email := lower(btrim(NEW.email));
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_users_normalize BEFORE INSERT OR UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION tf_users_normalize();

CREATE OR REPLACE FUNCTION tf_projects_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION tf_projects_updated_at();

CREATE OR REPLACE FUNCTION tf_tracks_lock_type() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.track_type IS DISTINCT FROM OLD.track_type THEN
        RAISE EXCEPTION 'Тип дорожки нельзя изменить после создания'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_tracks_lock_type BEFORE UPDATE OF track_type ON tracks
    FOR EACH ROW EXECUTE FUNCTION tf_tracks_lock_type();

CREATE OR REPLACE FUNCTION tf_tracks_synth_defaults() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO synth_settings (track_id, waveform, attack_sec, decay_sec, sustain_level,
                                release_sec, filter_cutoff_hz, filter_q)
    SELECT NEW.track_id, s.default_waveform, s.default_attack, s.default_decay, s.default_sustain,
           s.default_release, s.default_cutoff, s.default_q
    FROM synthesizers s WHERE s.synth_id = NEW.synth_id;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_tracks_synth_defaults AFTER INSERT ON tracks
    FOR EACH ROW WHEN (NEW.track_type = 'midi')
    EXECUTE FUNCTION tf_tracks_synth_defaults();

CREATE OR REPLACE FUNCTION tf_synth_track_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tracks WHERE track_id = NEW.track_id AND track_type = 'midi') THEN
        RAISE EXCEPTION 'Настройки синтезатора допустимы только для MIDI-дорожек'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_synth_track_check BEFORE INSERT OR UPDATE OF track_id ON synth_settings
    FOR EACH ROW EXECUTE FUNCTION tf_synth_track_check();

CREATE OR REPLACE FUNCTION tf_notes_track_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM tracks WHERE track_id = NEW.track_id AND track_type = 'midi') THEN
        RAISE EXCEPTION 'Ноты можно размещать только на MIDI-дорожках'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_notes_track_check BEFORE INSERT OR UPDATE OF track_id ON notes
    FOR EACH ROW EXECUTE FUNCTION tf_notes_track_check();

CREATE OR REPLACE FUNCTION tf_clips_refs_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM tracks t
        JOIN audio_files f ON f.project_id = t.project_id
        WHERE t.track_id = NEW.track_id AND t.track_type = 'audio' AND f.file_id = NEW.file_id
    ) THEN
        RAISE EXCEPTION 'Клип допустим только на аудиодорожке и только с файлом того же проекта'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_clips_refs_check BEFORE INSERT OR UPDATE OF track_id, file_id ON audio_clips
    FOR EACH ROW EXECUTE FUNCTION tf_clips_refs_check();

-- ---------------------------------------------------------------------
-- 4.5.2 Представления
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_project_summary AS
SELECT p.project_id, p.user_id, p.name, p.bpm,
       p.beats_per_bar::text || '/' || p.beat_unit::text AS time_signature,
       p.length_bars,
       (SELECT count(*) FROM tracks t WHERE t.project_id = p.project_id) AS tracks_count,
       (SELECT count(*) FROM notes n JOIN tracks t ON t.track_id = n.track_id
         WHERE t.project_id = p.project_id) AS notes_count,
       (SELECT count(*) FROM audio_files f WHERE f.project_id = p.project_id) AS files_count,
       p.created_at, p.updated_at
FROM projects p;

CREATE OR REPLACE VIEW v_track_details AS
SELECT t.track_id, t.project_id, t.track_type, t.name, t.position, t.color,
       t.volume, t.pan, t.is_muted, t.is_solo,
       sy.name AS synth_name, ss.waveform,
       (SELECT count(*) FROM notes n WHERE n.track_id = t.track_id)         AS notes_count,
       (SELECT count(*) FROM audio_clips c WHERE c.track_id = t.track_id)   AS clips_count,
       (SELECT count(*) FROM track_effects e WHERE e.track_id = t.track_id) AS effects_count
FROM tracks t
LEFT JOIN synthesizers sy   ON sy.synth_id = t.synth_id
LEFT JOIN synth_settings ss ON ss.track_id = t.track_id;

CREATE OR REPLACE VIEW v_audio_library AS
SELECT f.file_id, f.project_id, f.original_name, f.source, f.mime_type, f.size_bytes,
       f.duration_sec, f.uploaded_at,
       (SELECT count(*) FROM audio_clips c WHERE c.file_id = f.file_id) AS clips_count
FROM audio_files f;

CREATE OR REPLACE VIEW v_user_statistics AS
SELECT u.user_id, u.login, u.email, u.created_at,
       (SELECT count(*) FROM projects p WHERE p.user_id = u.user_id) AS projects_count,
       COALESCE((SELECT sum(f.size_bytes) FROM audio_files f
                 JOIN projects p ON p.project_id = f.project_id
                 WHERE p.user_id = u.user_id), 0)::bigint AS storage_bytes,
       (SELECT max(p.updated_at) FROM projects p WHERE p.user_id = u.user_id) AS last_activity
FROM users u;

-- ---------------------------------------------------------------------
-- 4.5.5 Процедуры (вызываются командой CALL внутри транзакции сервера)
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_create_project(p_user_id integer, p_name varchar, INOUT p_project_id integer)
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO projects (user_id, name) VALUES (p_user_id, btrim(p_name))
    RETURNING project_id INTO p_project_id;

    -- одна MIDI-дорожка по умолчанию с синтезатором Sine Wave
    -- (настройки синтезатора создаёт триггер trg_tracks_synth_defaults)
    INSERT INTO tracks (track_id, project_id, track_type, name, position, color, synth_id)
    SELECT gen_random_uuid(), p_project_id, 'midi', 'MIDI 1', 0, '#6ea8ff', s.synth_id
    FROM synthesizers s WHERE s.code = 'sine_wave';
END;
$$;

CREATE OR REPLACE PROCEDURE sp_save_project(p_user_id integer, p_project_id integer, p_data jsonb)
LANGUAGE plpgsql AS $$
BEGIN
    -- блокировка строки проекта сериализует параллельные сохранения (автосохранение и ручное)
    PERFORM 1 FROM projects WHERE project_id = p_project_id AND user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Проект % не найден', p_project_id USING ERRCODE = 'no_data_found';
    END IF;

    UPDATE projects SET
        name          = COALESCE(NULLIF(btrim(p_data->>'name'), ''), name),
        bpm           = COALESCE((p_data->>'bpm')::numeric, bpm),
        beats_per_bar = COALESCE((p_data #>> '{timeSignature,numerator}')::smallint, beats_per_bar),
        beat_unit     = COALESCE((p_data #>> '{timeSignature,denominator}')::smallint, beat_unit),
        length_bars   = COALESCE((p_data->>'lengthBars')::smallint, length_bars)
    WHERE project_id = p_project_id;

    -- прежние дорожки удаляются каскадно (ноты, клипы, эффекты, настройки синтезатора)
    DELETE FROM tracks WHERE project_id = p_project_id;

    INSERT INTO tracks (track_id, project_id, track_type, name, position, color,
                        volume, pan, is_muted, is_solo, synth_id)
    SELECT (tr.t->>'id')::uuid, p_project_id, tr.t->>'type', COALESCE(NULLIF(tr.t->>'name', ''), 'Track'),
           (tr.ord - 1)::smallint, COALESCE(tr.t->>'color', '#6ea8ff'),
           COALESCE((tr.t->>'volume')::numeric, 0.8), COALESCE((tr.t->>'pan')::numeric, 0),
           COALESCE((tr.t->>'mute')::boolean, false), COALESCE((tr.t->>'solo')::boolean, false),
           CASE WHEN tr.t->>'type' = 'midi'
                THEN COALESCE((tr.t #>> '{synth,id}')::integer,
                              (SELECT min(synth_id) FROM synthesizers))
           END
    FROM jsonb_array_elements(COALESCE(p_data->'tracks', '[]'::jsonb)) WITH ORDINALITY AS tr(t, ord);

    -- триггер уже создал настройки по умолчанию — перезаписываем значениями из документа
    INSERT INTO synth_settings (track_id, waveform, attack_sec, decay_sec, sustain_level,
                                release_sec, filter_cutoff_hz, filter_q)
    SELECT (x.t->>'id')::uuid, x.s->>'waveform', (x.s->>'attack')::numeric, (x.s->>'decay')::numeric,
           (x.s->>'sustain')::numeric, (x.s->>'release')::numeric,
           (x.s->>'cutoff')::numeric, (x.s->>'resonance')::numeric
    FROM (SELECT tr.t, tr.t #> '{synth,settings}' AS s
          FROM jsonb_array_elements(COALESCE(p_data->'tracks', '[]'::jsonb)) AS tr(t)
          WHERE tr.t->>'type' = 'midi') x
    WHERE jsonb_typeof(x.s) = 'object'
    ON CONFLICT (track_id) DO UPDATE SET
        waveform = EXCLUDED.waveform, attack_sec = EXCLUDED.attack_sec, decay_sec = EXCLUDED.decay_sec,
        sustain_level = EXCLUDED.sustain_level, release_sec = EXCLUDED.release_sec,
        filter_cutoff_hz = EXCLUDED.filter_cutoff_hz, filter_q = EXCLUDED.filter_q;

    INSERT INTO notes (note_id, track_id, pitch, start_tick, duration_tick, velocity)
    SELECT (nt.n->>'id')::uuid, (tr.t->>'id')::uuid, (nt.n->>'pitch')::smallint,
           (nt.n->>'start')::integer, (nt.n->>'duration')::integer,
           COALESCE((nt.n->>'velocity')::smallint, 100)
    FROM jsonb_array_elements(COALESCE(p_data->'tracks', '[]'::jsonb)) AS tr(t),
         jsonb_array_elements(COALESCE(tr.t->'notes', '[]'::jsonb)) AS nt(n);

    INSERT INTO audio_clips (clip_id, track_id, file_id, start_tick, offset_sec, duration_sec)
    SELECT (cl.c->>'id')::uuid, (tr.t->>'id')::uuid, (cl.c->>'fileId')::integer,
           (cl.c->>'start')::integer, COALESCE((cl.c->>'offset')::numeric, 0), (cl.c->>'duration')::numeric
    FROM jsonb_array_elements(COALESCE(p_data->'tracks', '[]'::jsonb)) AS tr(t),
         jsonb_array_elements(COALESCE(tr.t->'clips', '[]'::jsonb)) AS cl(c);

    INSERT INTO track_effects (effect_id, track_id, effect_type, position, is_enabled, params)
    SELECT (ef.e->>'id')::uuid, (tr.t->>'id')::uuid, ef.e->>'type', (ef.ord - 1)::smallint,
           COALESCE((ef.e->>'enabled')::boolean, true), COALESCE(ef.e->'params', '{}'::jsonb)
    FROM jsonb_array_elements(COALESCE(p_data->'tracks', '[]'::jsonb)) AS tr(t),
         jsonb_array_elements(COALESCE(tr.t->'effects', '[]'::jsonb)) WITH ORDINALITY AS ef(e, ord);
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_project(p_user_id integer, p_project_id integer, INOUT p_file_paths text[])
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT fn_user_owns_project(p_user_id, p_project_id) THEN
        RAISE EXCEPTION 'Проект % не найден', p_project_id USING ERRCODE = 'no_data_found';
    END IF;

    SELECT COALESCE(array_agg(storage_path), ARRAY[]::text[]) INTO p_file_paths
    FROM audio_files WHERE project_id = p_project_id;

    DELETE FROM projects WHERE project_id = p_project_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_register_audio_file(
    p_user_id integer, p_project_id integer, p_name varchar, p_path varchar, p_mime varchar,
    p_size bigint, p_duration numeric, p_sample_rate integer, p_source varchar, INOUT p_file_id integer)
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT fn_user_owns_project(p_user_id, p_project_id) THEN
        RAISE EXCEPTION 'Проект % не найден', p_project_id USING ERRCODE = 'no_data_found';
    END IF;

    INSERT INTO audio_files (project_id, original_name, storage_path, mime_type,
                             size_bytes, duration_sec, sample_rate, source)
    VALUES (p_project_id, p_name, p_path, p_mime, p_size, p_duration, p_sample_rate, p_source)
    RETURNING file_id INTO p_file_id;

    UPDATE projects SET updated_at = now() WHERE project_id = p_project_id;
END;
$$;
