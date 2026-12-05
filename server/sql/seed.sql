-- =====================================================
-- Italia Atelier - Datos semilla
-- Ejecutar DESPUÉS de schema.sql
--   mysql -u root -p italia_atelier < server/sql/seed.sql
-- Es idempotente: se puede correr varias veces sin duplicar.
-- =====================================================

SET NAMES utf8mb4;

-- Categorías por defecto.
-- La tabla no tiene clave única sobre el slug (los datos importados podrían
-- traer slugs repetidos o vacíos), así que cada una se inserta solo si su
-- slug todavía no existe.
INSERT INTO categorias (id, nombre, slug, orden, activo)
SELECT UUID(), n.nombre, n.slug, n.orden, 1
  FROM (
            SELECT 'Trajes'     AS nombre, 'trajes'     AS slug, 1 AS orden
      UNION ALL SELECT 'Camisas',    'camisas',    2
      UNION ALL SELECT 'Pantalones', 'pantalones', 3
      UNION ALL SELECT 'Accesorios', 'accesorios', 4
  ) AS n
 WHERE NOT EXISTS (SELECT 1 FROM categorias c WHERE c.slug = n.slug);

-- Configuraciones que la web lee (las mismas claves que usaba Supabase)
INSERT INTO settings (id, `key`, `value`, tipo, descripcion) VALUES
    (UUID(), 'site_logo',       '',                                                        'text', 'Logo del sitio'),
    (UUID(), 'whatsapp_number', '573222102194',                                            'text', 'Número de WhatsApp'),
    (UUID(), 'store_address',   'Ak. 15 #119-11 Local 207, Usaquén, Bogotá',               'text', 'Dirección de la tienda'),
    (UUID(), 'store_hours',     'Lun - Sáb: 9:00 AM - 7:00 PM',                            'text', 'Horario de atención'),
    (UUID(), 'instagram_url',   'https://instagram.com/italiatelier',                      'text', 'URL de Instagram'),
    (UUID(), 'facebook_url',    'https://www.facebook.com/italia.atelier.2025/',           'text', 'URL de Facebook'),
    (UUID(), 'tiktok_url',      'https://www.tiktok.com/@italiatelier',                    'text', 'URL de TikTok'),
    (UUID(), 'video_1_url',     '',                                                        'text', 'Video 1 de la galería'),
    (UUID(), 'video_2_url',     '',                                                        'text', 'Video 2 de la galería')
ON DUPLICATE KEY UPDATE descripcion = VALUES(descripcion);
