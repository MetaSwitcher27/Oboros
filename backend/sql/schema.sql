-- Oboros — schéma PostgreSQL 16 (source de vérité ; les modèles SQLAlchemy le reflètent)
CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_uuid()

CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email          VARCHAR(320) NOT NULL UNIQUE,
    phone          VARCHAR(32),
    password_hash  VARCHAR(255) NOT NULL,                       -- Argon2id
    otp_channel    VARCHAR(8)   NOT NULL DEFAULT 'email' CHECK (otp_channel IN ('email','sms')),
    role           VARCHAR(16)  NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    is_verified    BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_login_at  TIMESTAMPTZ
);

CREATE TABLE otp_codes (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash    VARCHAR(64) NOT NULL,                          -- HMAC-SHA256, jamais le code en clair
    channel      VARCHAR(8)  NOT NULL CHECK (channel IN ('email','sms')),
    purpose      VARCHAR(16) NOT NULL CHECK (purpose IN ('register','login')),
    attempts     SMALLINT    NOT NULL DEFAULT 0,
    expires_at   TIMESTAMPTZ NOT NULL,
    consumed_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_otp_user ON otp_codes(user_id);

CREATE TABLE sessions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id           UUID NOT NULL REFERENCES users(id),
    name               VARCHAR(200) NOT NULL,
    status             VARCHAR(16)  NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','review')),
    original_filename  VARCHAR(255) NOT NULL,
    kind               VARCHAR(8)   NOT NULL CHECK (kind IN ('pdf','docx','txt','image')),
    mime_type          VARCHAR(100) NOT NULL,
    size_bytes         INTEGER      NOT NULL,
    entity_count       INTEGER      NOT NULL DEFAULT 0,
    leak_warnings      INTEGER      NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_sessions_owner ON sessions(owner_id, created_at DESC);

-- Mapping vraies données <-> étiquettes : AES-256-GCM (nonce 12 o + ciphertext/tag)
CREATE TABLE encrypted_mappings (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id   UUID NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
    nonce        BYTEA    NOT NULL,
    ciphertext   BYTEA    NOT NULL,
    key_version  SMALLINT NOT NULL DEFAULT 1,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reinjection_runs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id         UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    user_id            UUID NOT NULL REFERENCES users(id),
    input_filename     VARCHAR(255) NOT NULL,
    resolved_count     INTEGER NOT NULL DEFAULT 0,
    unresolved_labels  JSONB   NOT NULL DEFAULT '[]',
    output_size        INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_reinj_session ON reinjection_runs(session_id);

CREATE TABLE audit_logs (
    id             BIGSERIAL PRIMARY KEY,
    user_id        UUID REFERENCES users(id),
    user_email     VARCHAR(320),
    action         VARCHAR(48) NOT NULL,
    resource_type  VARCHAR(32),
    resource_id    VARCHAR(64),
    ip             VARCHAR(64),
    user_agent     VARCHAR(255),
    details        JSONB,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_created ON audit_logs(created_at DESC);
CREATE INDEX ix_audit_action  ON audit_logs(action);
CREATE INDEX ix_audit_user    ON audit_logs(user_id);

-- Journal d'audit en ajout seul : ni UPDATE ni DELETE, même pour l'application.
CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs est en ajout seul';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
