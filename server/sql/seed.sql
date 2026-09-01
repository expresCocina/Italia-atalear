-- =====================================================
-- Italia Atelier - Datos semilla
-- Ejecutar DESPUÉS de schema.sql
--   mysql -u root -p italia_atelier < server/sql/seed.sql
-- Es idempotente: se puede correr varias veces sin duplicar.
-- =====================================================

SET NAMES utf8mb4;

-- Categorías por defecto
INSERT INTO categorias (id, nombre, slug, orden, activo) VALUES
    (UUID(), 'Trajes',      'trajes',      1, 1),
    (UUID(), 'Camisas',     'camisas',     2, 1),
    (UUID(), 'Pantalones',  'pantalones',  3, 1),
    (UUID(), 'Accesorios',  'accesorios',  4, 1)
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);

-- Configuraciones que la web lee (las mismas claves que usaba Supabase)
INSERT INTO settings (id, `key`, `value`, tipo, descripcion) VALUES
    (UUID(), 'site_logo',       '',                                                        'text', 'Logo del sitio'),
    (UUID(), 'whatsapp_number', '573222102194',                                            'text', 'Número de WhatsApp'),
    (UUID(), 'store_address',   'Carrera 15 N 119-59 Local 207, Edificio Uni Rueda',       'text', 'Dirección de la tienda'),
    (UUID(), 'store_hours',     'Lun - Sáb: 9:00 AM - 7:00 PM',                            'text', 'Horario de atención'),
    (UUID(), 'instagram_url',   'https://instagram.com/italiatelier',                      'text', 'URL de Instagram'),
    (UUID(), 'facebook_url',    'https://www.facebook.com/italia.atelier.2025/',           'text', 'URL de Facebook'),
    (UUID(), 'tiktok_url',      'https://www.tiktok.com/@italiatelier',                    'text', 'URL de TikTok'),
    (UUID(), 'video_1_url',     '',                                                        'text', 'Video 1 de la galería'),
    (UUID(), 'video_2_url',     '',                                                        'text', 'Video 2 de la galería')
ON DUPLICATE KEY UPDATE descripcion = VALUES(descripcion);
