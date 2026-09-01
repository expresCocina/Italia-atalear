-- =====================================================
-- Italia Atelier - Esquema MySQL
-- Migración desde Supabase (PostgreSQL) a MySQL 8.x
-- =====================================================
-- Ejecutar:  mysql -u root -p italia_atelier < server/sql/schema.sql
--
-- Se conservan los IDs como CHAR(36) (UUID) para que los datos
-- exportados de Supabase se puedan importar tal cual, sin remapear
-- claves foráneas.
-- =====================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -----------------------------------------------------
-- usuarios  (reemplaza a auth.users de Supabase Auth)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
    id            CHAR(36)     NOT NULL PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol           ENUM('admin','usuario') NOT NULL DEFAULT 'admin',
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- registros_autorizados  (whitelist de emails)
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS registros_autorizados (
    id         CHAR(36)     NOT NULL PRIMARY KEY,
    email      VARCHAR(255) NOT NULL,
    registrado TINYINT(1)   NOT NULL DEFAULT 0,
    created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_registros_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- categorias
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS categorias (
    id          CHAR(36)     NOT NULL PRIMARY KEY,
    nombre      VARCHAR(150) NOT NULL,
    slug        VARCHAR(150) DEFAULT NULL,
    descripcion TEXT         DEFAULT NULL,
    orden       INT          NOT NULL DEFAULT 0,
    activo      TINYINT(1)   NOT NULL DEFAULT 1,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_categorias_orden (orden),
    KEY idx_categorias_activo (activo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- productos_catalogo
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS productos_catalogo (
    id              CHAR(36)      NOT NULL PRIMARY KEY,
    nombre          VARCHAR(255)  NOT NULL,
    descripcion     TEXT          DEFAULT NULL,
    categoria_id    CHAR(36)      DEFAULT NULL,
    precio_sugerido DECIMAL(12,2) DEFAULT NULL,
    imagen_url      TEXT          DEFAULT NULL,
    imagen_url_2    TEXT          DEFAULT NULL,
    imagen_url_3    TEXT          DEFAULT NULL,
    imagen_url_4    TEXT          DEFAULT NULL,
    estado          ENUM('activo','oculto') NOT NULL DEFAULT 'activo',
    created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_productos_estado (estado),
    KEY idx_productos_created (created_at),
    KEY idx_productos_categoria (categoria_id),
    CONSTRAINT fk_producto_categoria
        FOREIGN KEY (categoria_id) REFERENCES categorias (id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- settings  (clave/valor)
-- OJO: `key` es palabra reservada en MySQL -> siempre con backticks
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    id          CHAR(36)     NOT NULL PRIMARY KEY,
    `key`       VARCHAR(100) NOT NULL,
    `value`     TEXT         DEFAULT NULL,
    tipo        VARCHAR(50)  NOT NULL DEFAULT 'text',
    descripcion VARCHAR(255) DEFAULT NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_settings_key (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- facebook_delete_queue
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS facebook_delete_queue (
    id          CHAR(36)     NOT NULL PRIMARY KEY,
    producto_id CHAR(36)     NOT NULL,
    nombre      VARCHAR(255) DEFAULT NULL,
    procesado   TINYINT(1)   NOT NULL DEFAULT 0,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_fbq_procesado (procesado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------
-- Trigger: al borrar un producto se encola para Facebook
-- (equivalente al trigger que existía en Supabase)
-- -----------------------------------------------------
DROP TRIGGER IF EXISTS trg_producto_delete_queue;
CREATE TRIGGER trg_producto_delete_queue
AFTER DELETE ON productos_catalogo
FOR EACH ROW
    INSERT INTO facebook_delete_queue (id, producto_id, nombre)
    VALUES (UUID(), OLD.id, OLD.nombre);

SET FOREIGN_KEY_CHECKS = 1;
