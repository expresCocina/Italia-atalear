-- =====================================================
-- Italia Atelier - Esquema PostgreSQL
-- =====================================================
-- Ejecutar:  npm run db:setup
-- Es idempotente: se puede correr varias veces sin perder datos.
-- =====================================================

-- -----------------------------------------------------
-- usuarios  (administradores del panel)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
    id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text        NOT NULL UNIQUE,
    password_hash text        NOT NULL,
    rol           text        NOT NULL DEFAULT 'admin' CHECK (rol IN ('admin', 'usuario')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------
-- registros_autorizados  (correos que pueden registrarse)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS registros_autorizados (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    email      text        NOT NULL UNIQUE,
    registrado boolean     NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------
-- categorias
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS categorias (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre      text        NOT NULL,
    slug        text,
    descripcion text,
    orden       integer     NOT NULL DEFAULT 0,
    activo      boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------
-- productos_catalogo
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS productos_catalogo (
    id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre          text          NOT NULL,
    descripcion     text,
    categoria_id    uuid          REFERENCES categorias (id) ON DELETE SET NULL,
    precio_sugerido numeric(12,2),
    imagen_url      text,
    imagen_url_2    text,
    imagen_url_3    text,
    imagen_url_4    text,
    estado          text          NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'oculto')),
    created_at      timestamptz   NOT NULL DEFAULT now(),
    updated_at      timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_productos_created   ON productos_catalogo (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_productos_categoria ON productos_catalogo (categoria_id);

-- -----------------------------------------------------
-- settings  (clave/valor)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    key         text        NOT NULL UNIQUE,
    value       text,
    tipo        text        NOT NULL DEFAULT 'text',
    descripcion text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------
-- facebook_delete_queue  (productos borrados, pendientes de quitar del
-- catálogo de Facebook)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS facebook_delete_queue (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    producto_id uuid        NOT NULL,
    nombre      text,
    procesado   boolean     NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------
-- intentos_login  (freno a los intentos fallidos de inicio de sesión, por IP)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS intentos_login (
    ip     text        PRIMARY KEY,
    cuenta integer     NOT NULL,
    caduca timestamptz NOT NULL
);

-- -----------------------------------------------------
-- updated_at se pone al día solo en cada UPDATE
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION tocar_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_usuarios_updated   BEFORE UPDATE ON usuarios              FOR EACH ROW EXECUTE FUNCTION tocar_updated_at();
CREATE OR REPLACE TRIGGER trg_registros_updated  BEFORE UPDATE ON registros_autorizados FOR EACH ROW EXECUTE FUNCTION tocar_updated_at();
CREATE OR REPLACE TRIGGER trg_categorias_updated BEFORE UPDATE ON categorias            FOR EACH ROW EXECUTE FUNCTION tocar_updated_at();
CREATE OR REPLACE TRIGGER trg_productos_updated  BEFORE UPDATE ON productos_catalogo    FOR EACH ROW EXECUTE FUNCTION tocar_updated_at();
CREATE OR REPLACE TRIGGER trg_settings_updated   BEFORE UPDATE ON settings              FOR EACH ROW EXECUTE FUNCTION tocar_updated_at();

-- -----------------------------------------------------
-- Al borrar un producto se encola para Facebook
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION encolar_borrado_facebook() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO facebook_delete_queue (producto_id, nombre) VALUES (OLD.id, OLD.nombre);
    RETURN OLD;
END;
$$;

CREATE OR REPLACE TRIGGER trg_producto_delete_queue
AFTER DELETE ON productos_catalogo
FOR EACH ROW EXECUTE FUNCTION encolar_borrado_facebook();
