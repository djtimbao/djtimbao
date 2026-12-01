-- Tabla de Usuarios
CREATE TABLE IF NOT EXISTS usuarios (
    google_id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    nombre TEXT NOT NULL,
    foto TEXT,
    fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Solicitudes de canciones
CREATE TABLE IF NOT EXISTS solicitudes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id TEXT NOT NULL,
    evento_id INTEGER NOT NULL,
    plataforma TEXT CHECK(plataforma IN ('youtube', 'spotify', 'ytmusic')) NOT NULL,
    url_original TEXT NOT NULL,
    titulo TEXT NOT NULL,
    artista TEXT DEFAULT 'Desconocido',
    miniatura TEXT,
    huella_unica TEXT,
    estado TEXT CHECK(estado IN ('pendiente', 'reproducida')) DEFAULT 'pendiente', -- 'pendiente', 'reproducida', 'en_reproduccion'
    orden INTEGER DEFAULT 0,
    fecha_solicitud DATETIME DEFAULT CURRENT_TIMESTAMP,
    hora_reproduccion DATETIME, -- UTC0
    FOREIGN KEY (usuario_id) REFERENCES usuarios(google_id) ON DELETE CASCADE,
    FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE -- Borrado en cascada si el Admin elimina el evento
);

-- Índice compuesto para acelerar búsquedas masivas por evento + estado
CREATE INDEX IF NOT EXISTS idx_solicitudes_evento_estado ON solicitudes(evento_id, estado);

-- Tabla de Próximas Fechas (Gigs)
CREATE TABLE IF NOT EXISTS eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    location TEXT NOT NULL,
    flyerUrl TEXT NOT NULL,
    actionUrl TEXT NOT NULL,
    actionText TEXT DEFAULT '+ Info',
    orden INTEGER DEFAULT 0,
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- SISTEMA DE RANKING (TOP 100 POR EDICION)
-- ============================================================================

-- Ediciones anuales del ranking (ej: top-100-2026, top-100-2027)
CREATE TABLE IF NOT EXISTS ranking_ediciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    titulo TEXT NOT NULL,
    fecha_cierre_utc DATETIME NOT NULL,
    max_votos INTEGER NOT NULL DEFAULT 10,
    playlist_spotify_url TEXT,
    playlist_ytmusic_url TEXT,
    activo INTEGER NOT NULL DEFAULT 1,
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Canciones nominadas por edicion
CREATE TABLE IF NOT EXISTS ranking_canciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    edicion_id INTEGER NOT NULL,
    titulo TEXT NOT NULL,
    artista TEXT NOT NULL DEFAULT 'Desconocido',
    miniatura TEXT,
    plataforma_principal TEXT CHECK(plataforma_principal IN ('youtube', 'ytmusic', 'spotify')) NOT NULL,
    url_principal TEXT NOT NULL,
    url_youtube TEXT,
    url_ytmusic TEXT,
    url_spotify TEXT,
    huella_unica TEXT NOT NULL,
    votos_count INTEGER NOT NULL DEFAULT 0,
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (edicion_id) REFERENCES ranking_ediciones(id) ON DELETE CASCADE,
    UNIQUE(edicion_id, huella_unica)
);

-- Indice compuesto para auto-ordenamiento instantaneo por votos
CREATE INDEX IF NOT EXISTS idx_ranking_canciones_orden
    ON ranking_canciones(edicion_id, votos_count DESC, id ASC);

-- Registro de participacion: bloquea atomicamente a 1 voto por usuario y edicion
CREATE TABLE IF NOT EXISTS ranking_participantes (
    edicion_id INTEGER NOT NULL,
    usuario_id TEXT NOT NULL,
    total_votos INTEGER NOT NULL CHECK(total_votos BETWEEN 1 AND 10),
    ip_hash TEXT,
    fecha_voto DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (edicion_id, usuario_id),
    FOREIGN KEY (edicion_id) REFERENCES ranking_ediciones(id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(google_id) ON DELETE CASCADE
);

-- Indice para auditoria de anomalias por IP hasheada
CREATE INDEX IF NOT EXISTS idx_ranking_participantes_ip
    ON ranking_participantes(edicion_id, ip_hash);

-- Detalle de canciones votadas por cada usuario (evita IDs duplicados en la misma boleta)
CREATE TABLE IF NOT EXISTS ranking_votos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    edicion_id INTEGER NOT NULL,
    usuario_id TEXT NOT NULL,
    cancion_id INTEGER NOT NULL,
    fecha_voto DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (edicion_id) REFERENCES ranking_ediciones(id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(google_id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES ranking_canciones(id) ON DELETE CASCADE,
    UNIQUE(edicion_id, usuario_id, cancion_id)
);

-- Propuestas de canciones enviadas por usuarios (maximo 3 por usuario y edicion)
CREATE TABLE IF NOT EXISTS ranking_propuestas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    edicion_id INTEGER NOT NULL,
    usuario_id TEXT NOT NULL,
    titulo TEXT NOT NULL,
    artista TEXT NOT NULL DEFAULT 'Desconocido',
    miniatura TEXT,
    plataforma_principal TEXT CHECK(plataforma_principal IN ('youtube', 'ytmusic', 'spotify')) NOT NULL,
    url_principal TEXT NOT NULL,
    huella_unica TEXT NOT NULL,
    estado TEXT CHECK(estado IN ('pendiente', 'aprobada', 'rechazada')) NOT NULL DEFAULT 'pendiente',
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (edicion_id) REFERENCES ranking_ediciones(id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(google_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ranking_propuestas_edicion_estado
    ON ranking_propuestas(edicion_id, estado, fecha_creacion ASC);

CREATE INDEX IF NOT EXISTS idx_ranking_propuestas_usuario
    ON ranking_propuestas(edicion_id, usuario_id);

-- Edicion inicial 2026 (Cierre: 31/12/2026 23:59:59 UTC-4 => 2027-01-01T03:59:59Z)
INSERT OR IGNORE INTO ranking_ediciones (slug, titulo, fecha_cierre_utc, max_votos, activo)
VALUES ('top-100-2026', 'Top 100 - 2026', '2027-01-01T03:59:59Z', 10, 1);