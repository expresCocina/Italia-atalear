-- =====================================================
-- Italia Atelier - Datos semilla
-- Se ejecuta después de schema.sql (npm run db:setup).
-- Es idempotente: se puede correr varias veces sin duplicar ni pisar
-- lo que ya se haya cambiado desde el panel.
-- =====================================================

-- Categorías por defecto. La tabla no tiene clave única sobre el slug,
-- así que cada una se inserta solo si su slug todavía no existe.
INSERT INTO categorias (nombre, slug, orden)
SELECT n.nombre, n.slug, n.orden
  FROM (VALUES
            ('Trajes',     'trajes',     1),
            ('Camisas',    'camisas',    2),
            ('Pantalones', 'pantalones', 3),
            ('Accesorios', 'accesorios', 4)
       ) AS n (nombre, slug, orden)
 WHERE NOT EXISTS (SELECT 1 FROM categorias c WHERE c.slug = n.slug);

-- Configuraciones que la web lee
INSERT INTO settings (key, value, tipo, descripcion) VALUES
    ('site_logo',       '',                                              'text', 'Logo del sitio'),
    ('whatsapp_number', '573222102194',                                  'text', 'Número de WhatsApp'),
    ('store_address',   'Ak. 15 #119-11 Local 207, Usaquén, Bogotá',     'text', 'Dirección de la tienda'),
    ('store_hours',     'Lun - Sáb: 9:00 AM - 7:00 PM',                  'text', 'Horario de atención'),
    ('instagram_url',   'https://instagram.com/italiatelier',            'text', 'URL de Instagram'),
    ('facebook_url',    'https://www.facebook.com/italia.atelier.2025/', 'text', 'URL de Facebook'),
    ('tiktok_url',      'https://www.tiktok.com/@italiatelier',          'text', 'URL de TikTok'),
    ('video_1_url',     '',                                              'text', 'Video 1 de la galería'),
    ('video_2_url',     '',                                              'text', 'Video 2 de la galería')
ON CONFLICT (key) DO UPDATE SET descripcion = EXCLUDED.descripcion;
