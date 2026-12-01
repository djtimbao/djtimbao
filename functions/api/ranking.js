// Ruta: functions/api/ranking.js
// Que es: API REST para gestionar el Top 100 de canciones de cada edicion.
// Responsabilidades:
// 1. Servir el listado del Top 100 ocultando conteos mientras la votacion siga abierta (UTC-4) y proxiar portadas para Canvas.
// 2. Registrar votos atomicos (1 a 10 canciones, 1 vez por edicion) y propuestas de usuarios por enlace o manual (maximo 3 por edicion).
// 3. Proveer endpoints de administracion: extraccion de metadata, CRUD individual y por lote, moderacion de propuestas, cierre y auditoria IP.

import { getDB } from '../_shared/db.js';
import { extractMetadata } from '../_shared/metadata.js';

const DEFAULT_SLUG = 'top-100-2026';
const TOP_RESULTS_LIMIT = 100;
const MAX_PROPOSALS_PER_USER = 3;
const ALLOWED_COVER_DOMAINS = [
    'scdn.co',
    'spotifycdn.com',
    'ytimg.com',
    'img.youtube.com',
    'googleusercontent.com',
    'ggpht.com'
];

function isAllowedCoverHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return ALLOWED_COVER_DOMAINS.some(domain => host === domain || host.endsWith(`.${domain}`));
}

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store'
        }
    });
}

function generarHuella(titulo, artista) {
    const raw = `${titulo} ${artista}`.toLowerCase();
    const sinParentesis = raw.replace(/\[.*?\]|\(.*?\)/g, '');
    const sinBasura = sinParentesis.replace(/\b(official video|video oficial|oficial|official|remix|feat\.?|ft\.?|lyric|topic|vevo)\b/g, '');
    return sinBasura
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

function detectPlatformFromUrl(url) {
    if (!url || typeof url !== 'string') return null;
    const lower = url.trim().toLowerCase();
    if (lower.includes('music.youtube.com')) return 'ytmusic';
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
    if (lower.includes('spotify.com')) return 'spotify';
    return null;
}

function validateTrackUrl(url, expectedPlatform = null) {
    if (!url) return null;
    const clean = String(url).trim();
    if (!clean) return null;

    let parsed;
    try {
        parsed = new URL(clean);
    } catch {
        throw new Error('Formato de URL invalido.');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('La URL debe usar protocolo HTTP o HTTPS.');
    }

    const detected = detectPlatformFromUrl(clean);
    if (!detected) {
        throw new Error('Solo se permiten enlaces de YouTube, YouTube Music o Spotify.');
    }

    if (expectedPlatform && detected !== expectedPlatform) {
        throw new Error(`El enlace no corresponde a la plataforma ${expectedPlatform}.`);
    }

    const lower = clean.toLowerCase();
    if (detected === 'spotify' && !lower.includes('/track/')) {
        throw new Error('El enlace de Spotify debe apuntar a una cancion individual (/track/).');
    }
    if ((detected === 'youtube' || detected === 'ytmusic') && (lower.includes('list=') || lower.includes('/playlist'))) {
        throw new Error('El enlace de YouTube no puede ser una playlist.');
    }

    return clean;
}

function validatePlaylistUrl(url, platform) {
    if (!url) return null;
    const clean = String(url).trim();
    if (!clean) return null;

    let parsed;
    try {
        parsed = new URL(clean);
    } catch {
        throw new Error(`El enlace de playlist de ${platform} no tiene un formato valido.`);
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`El enlace de playlist de ${platform} debe usar HTTP o HTTPS.`);
    }

    const host = parsed.hostname.toLowerCase();
    if (platform === 'spotify' && !host.includes('spotify.com')) {
        throw new Error('El enlace de Spotify debe pertenecer a spotify.com.');
    }
    if (platform === 'ytmusic' && !host.includes('youtube.com') && !host.includes('youtu.be')) {
        throw new Error('El enlace de YouTube Music debe pertenecer a music.youtube.com o youtube.com.');
    }

    return clean;
}

function isVotingClosed(edition) {
    const closeMs = Date.parse(edition.fecha_cierre_utc);
    if (Number.isNaN(closeMs)) return true;
    return Date.now() >= closeMs;
}

async function getEdition(db, slug) {
    const targetSlug = (slug || DEFAULT_SLUG).trim();
    return await db.prepare(`
        SELECT id, slug, titulo, fecha_cierre_utc, max_votos,
               playlist_spotify_url, playlist_ytmusic_url, activo
        FROM ranking_ediciones
        WHERE slug = ?
        LIMIT 1
    `).bind(targetSlug).first();
}

async function hashIp(ip, salt) {
    if (!ip) return null;
    const encoder = new TextEncoder();
    const data = encoder.encode(`${salt || 'djtimbao-default-salt'}:${ip}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

async function verifyTurnstile(token, ip, env) {
    const secret = env.TURNSTILE_SECRET_KEY;
    if (!secret) {
        throw new Error('Falta configurar TURNSTILE_SECRET_KEY en el servidor.');
    }
    if (!token || typeof token !== 'string') {
        return false;
    }

    const formData = new FormData();
    formData.append('secret', secret);
    formData.append('response', token);
    if (ip) formData.append('remoteip', ip);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: formData
    });

    if (!res.ok) return false;
    const outcome = await res.json();
    return outcome.success === true;
}

// ============================================================================
// GET /api/ranking
// ============================================================================
export async function onRequestGet(context) {
    try {
        const { request, env, data } = context;
        const url = new URL(request.url);
        const mode = url.searchParams.get('mode') || 'public';

        // Proxy seguro de portadas oficiales para renderizado limpio en Canvas (sin CORS)
        if (mode === 'cover') {
            const rawCover = url.searchParams.get('url') || '';
            let parsedCover;
            try {
                parsedCover = new URL(rawCover);
            } catch {
                return new Response('URL invalida', { status: 400 });
            }

            if (parsedCover.protocol === 'http:') {
                parsedCover.protocol = 'https:';
            }

            if (parsedCover.protocol !== 'https:' || !isAllowedCoverHost(parsedCover.hostname)) {
                return new Response('Dominio de portada no permitido', { status: 403 });
            }

            const upstream = await fetch(parsedCover.toString(), {
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            if (!upstream.ok) {
                return new Response('No se pudo obtener la portada', { status: 502 });
            }

            const contentType = upstream.headers.get('content-type') || 'image/jpeg';
            if (!contentType.startsWith('image/')) {
                return new Response('Contenido no valido', { status: 400 });
            }

            return new Response(upstream.body, {
                status: 200,
                headers: {
                    'Content-Type': contentType,
                    'Cache-Control': 'public, max-age=86400',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        const db = getDB(env);
        const slug = url.searchParams.get('slug') || DEFAULT_SLUG;

        const edition = await getEdition(db, slug);
        if (!edition) {
            return jsonResponse({ success: false, error: 'Edicion de ranking no encontrada.' }, 404);
        }

        const closed = isVotingClosed(edition);
        const serverNowUtc = new Date().toISOString();

        // Vista privada de administracion (con conteos reales y auditoria IP)
        if (mode === 'admin') {
            if (!data.user || !data.user.isAdmin) {
                return jsonResponse({ success: false, error: 'Acceso denegado.' }, 403);
            }

            const [songsRes, statsRes, anomaliesRes, proposalsRes] = await Promise.all([
                db.prepare(`
                    SELECT id, titulo, artista, miniatura, plataforma_principal, url_principal,
                           url_youtube, url_ytmusic, url_spotify, votos_count, fecha_creacion
                    FROM ranking_canciones
                    WHERE edicion_id = ?
                    ORDER BY votos_count DESC, id ASC
                `).bind(edition.id).all(),
                db.prepare(`
                    SELECT COUNT(*) AS total_participantes, COALESCE(SUM(total_votos), 0) AS total_votos
                    FROM ranking_participantes
                    WHERE edicion_id = ?
                `).bind(edition.id).first(),
                db.prepare(`
                    SELECT ip_hash, COUNT(*) AS cuentas_misma_ip,
                           MIN(fecha_voto) AS primer_voto, MAX(fecha_voto) AS ultimo_voto
                    FROM ranking_participantes
                    WHERE edicion_id = ? AND ip_hash IS NOT NULL
                    GROUP BY ip_hash
                    HAVING COUNT(*) >= 3
                    ORDER BY cuentas_misma_ip DESC
                    LIMIT 20
                `).bind(edition.id).all(),
                db.prepare(`
                    SELECT p.id, p.titulo, p.artista, p.miniatura, p.plataforma_principal,
                           p.url_principal, p.fecha_creacion,
                           u.nombre AS proponente_nombre, u.email AS proponente_email
                    FROM ranking_propuestas p
                    LEFT JOIN usuarios u ON u.google_id = p.usuario_id
                    WHERE p.edicion_id = ? AND p.estado = 'pendiente'
                    ORDER BY p.fecha_creacion ASC
                `).bind(edition.id).all()
            ]);

            const songs = (songsRes.results || []).map((row, index) => ({
                ...row,
                posicion: index + 1
            }));
            const proposals = proposalsRes.results || [];

            return jsonResponse({
                success: true,
                isAdmin: true,
                serverNowUtc,
                edition: { ...edition, closed },
                stats: {
                    totalCanciones: songs.length,
                    totalParticipantes: statsRes?.total_participantes || 0,
                    totalVotos: statsRes?.total_votos || 0,
                    totalPropuestasPendientes: proposals.length
                },
                anomalies: anomaliesRes.results || [],
                proposals,
                songs
            });
        }

        // Estado del usuario autenticado (si existe sesion)
        let hasVoted = false;
        let votedSongIds = [];
        let proposalsUsed = 0;

        if (data.user) {
            const [participant, proposalsCount] = await Promise.all([
                db.prepare(`
                    SELECT total_votos, fecha_voto
                    FROM ranking_participantes
                    WHERE edicion_id = ? AND usuario_id = ?
                    LIMIT 1
                `).bind(edition.id, data.user.google_id).first(),
                db.prepare(`
                    SELECT COUNT(*) AS total
                    FROM ranking_propuestas
                    WHERE edicion_id = ? AND usuario_id = ?
                `).bind(edition.id, data.user.google_id).first()
            ]);

            proposalsUsed = proposalsCount?.total || 0;

            if (participant) {
                hasVoted = true;
                const userVotes = await db.prepare(`
                    SELECT cancion_id
                    FROM ranking_votos
                    WHERE edicion_id = ? AND usuario_id = ?
                    ORDER BY id ASC
                `).bind(edition.id, data.user.google_id).all();

                votedSongIds = (userVotes.results || []).map(v => v.cancion_id);
            }
        }

        // Mientras la votacion esta abierta: nunca devolver votos_count ni orden por votos
        if (!closed) {
            const songsRes = await db.prepare(`
                SELECT id, titulo, artista, miniatura, plataforma_principal, url_principal,
                       url_youtube, url_ytmusic, url_spotify
                FROM ranking_canciones
                WHERE edicion_id = ?
                ORDER BY LOWER(titulo) ASC, id ASC
            `).bind(edition.id).all();

            return jsonResponse({
                success: true,
                serverNowUtc,
                edition: {
                    id: edition.id,
                    slug: edition.slug,
                    titulo: edition.titulo,
                    fecha_cierre_utc: edition.fecha_cierre_utc,
                    max_votos: edition.max_votos,
                    playlist_spotify_url: edition.playlist_spotify_url || null,
                    playlist_ytmusic_url: edition.playlist_ytmusic_url || null,
                    closed: false
                },
                userState: {
                    authenticated: Boolean(data.user),
                    nombre: data.user ? data.user.nombre : null,
                    hasVoted,
                    votedSongIds,
                    proposalsUsed,
                    maxProposals: MAX_PROPOSALS_PER_USER
                },
                totalParticipantes: null,
                songs: songsRes.results || []
            });
        }

        // Votacion cerrada: resultados oficiales auto-ordenados (Top 100 mas votado)
        const [songsRes, statsRes] = await Promise.all([
            db.prepare(`
                SELECT id, titulo, artista, miniatura, plataforma_principal, url_principal,
                       url_youtube, url_ytmusic, url_spotify, votos_count
                FROM ranking_canciones
                WHERE edicion_id = ?
                ORDER BY votos_count DESC, id ASC
                LIMIT ?
            `).bind(edition.id, TOP_RESULTS_LIMIT).all(),
            db.prepare(`
                SELECT COUNT(*) AS total_participantes
                FROM ranking_participantes
                WHERE edicion_id = ?
            `).bind(edition.id).first()
        ]);

        const songs = (songsRes.results || []).map((row, index) => ({
            ...row,
            posicion: index + 1
        }));

        return jsonResponse({
            success: true,
            serverNowUtc,
            edition: {
                id: edition.id,
                slug: edition.slug,
                titulo: edition.titulo,
                fecha_cierre_utc: edition.fecha_cierre_utc,
                max_votos: edition.max_votos,
                playlist_spotify_url: edition.playlist_spotify_url || null,
                playlist_ytmusic_url: edition.playlist_ytmusic_url || null,
                closed: true
            },
            userState: {
                authenticated: Boolean(data.user),
                nombre: data.user ? data.user.nombre : null,
                hasVoted,
                votedSongIds,
                proposalsUsed,
                maxProposals: MAX_PROPOSALS_PER_USER
            },
            totalParticipantes: statsRes?.total_participantes || 0,
            songs
        });
    } catch (error) {
        console.error('[RANKING GET ERROR]', error.message);
        return jsonResponse({ success: false, error: 'Error consultando el ranking.' }, 500);
    }
}

// ============================================================================
// POST /api/ranking (vote | extract | create_song)
// ============================================================================
export async function onRequestPost(context) {
    try {
        const { request, env, data } = context;
        const db = getDB(env);
        const body = await request.json();
        const action = body?.action;

        if (!action) {
            return jsonResponse({ success: false, error: 'Accion requerida.' }, 400);
        }

        // --------------------------------------------------------------------
        // ACCION 1: VOTAR (Publico autenticado, 1 vez por edicion, 1 a 10 temas)
        // --------------------------------------------------------------------
        if (action === 'vote') {
            if (!data.user) {
                return jsonResponse({ success: false, error: 'Debes iniciar sesion con Google para emitir tu voto.' }, 401);
            }

            const edition = await getEdition(db, body.slug);
            if (!edition) {
                return jsonResponse({ success: false, error: 'Edicion no encontrada.' }, 404);
            }

            if (isVotingClosed(edition)) {
                return jsonResponse({ success: false, error: 'La votacion ya cerro. No se aceptan mas votos.' }, 403);
            }

            // Validacion Turnstile
            const clientIp = request.headers.get('CF-Connecting-IP') || '';
            const turnstileOk = await verifyTurnstile(body.turnstileToken, clientIp, env);
            if (!turnstileOk) {
                return jsonResponse({ success: false, error: 'Verificacion de seguridad fallida. Intenta nuevamente.' }, 400);
            }

            // Validacion estricta de boleta (1 a max_votos IDs unicos)
            if (!Array.isArray(body.songIds)) {
                return jsonResponse({ success: false, error: 'Formato de boleta invalido.' }, 400);
            }

            const parsedIds = body.songIds.map(id => Number(id));
            if (parsedIds.some(id => !Number.isInteger(id) || id <= 0)) {
                return jsonResponse({ success: false, error: 'IDs de canciones invalidos.' }, 400);
            }

            const uniqueIds = [...new Set(parsedIds)];
            if (uniqueIds.length !== parsedIds.length) {
                return jsonResponse({ success: false, error: 'No puedes seleccionar la misma cancion mas de una vez.' }, 400);
            }

            if (uniqueIds.length < 1 || uniqueIds.length > edition.max_votos) {
                return jsonResponse({
                    success: false,
                    error: `Debes elegir entre 1 y ${edition.max_votos} canciones.`
                }, 400);
            }

            // Pre-chequeo rapido de participacion previa
            const alreadyVoted = await db.prepare(`
                SELECT 1 FROM ranking_participantes
                WHERE edicion_id = ? AND usuario_id = ?
                LIMIT 1
            `).bind(edition.id, data.user.google_id).first();

            if (alreadyVoted) {
                return jsonResponse({ success: false, error: 'Ya registraste tu voto en esta edicion.' }, 409);
            }

            // Verificar que todas las canciones existan en esta edicion
            const placeholders = uniqueIds.map(() => '?').join(',');
            const validSongsRes = await db.prepare(`
                SELECT id FROM ranking_canciones
                WHERE edicion_id = ? AND id IN (${placeholders})
            `).bind(edition.id, ...uniqueIds).all();

            if ((validSongsRes.results || []).length !== uniqueIds.length) {
                return jsonResponse({ success: false, error: 'Una o mas canciones seleccionadas no son validas.' }, 400);
            }

            const ipHash = await hashIp(clientIp, env.IP_HASH_SALT);

            // Escritura atomica en bloque (el PK de ranking_participantes frena race conditions)
            const statements = [
                db.prepare(`
                    INSERT INTO ranking_participantes (edicion_id, usuario_id, total_votos, ip_hash)
                    VALUES (?, ?, ?, ?)
                `).bind(edition.id, data.user.google_id, uniqueIds.length, ipHash)
            ];

            for (const songId of uniqueIds) {
                statements.push(
                    db.prepare(`
                        INSERT INTO ranking_votos (edicion_id, usuario_id, cancion_id)
                        VALUES (?, ?, ?)
                    `).bind(edition.id, data.user.google_id, songId)
                );
                statements.push(
                    db.prepare(`
                        UPDATE ranking_canciones
                        SET votos_count = votos_count + 1
                        WHERE id = ? AND edicion_id = ?
                    `).bind(songId, edition.id)
                );
            }

            try {
                await db.batch(statements);
            } catch (batchErr) {
                if (String(batchErr.message).toLowerCase().includes('unique') || String(batchErr.message).toLowerCase().includes('constraint')) {
                    return jsonResponse({ success: false, error: 'Ya registraste tu voto en esta edicion.' }, 409);
                }
                throw batchErr;
            }

            // Snapshot unico post-voto (solo se entrega en esta respuesta)
            const [snapshotRes, statsRes] = await Promise.all([
                db.prepare(`
                    SELECT id, titulo, artista, miniatura, plataforma_principal, url_principal, votos_count
                    FROM ranking_canciones
                    WHERE edicion_id = ?
                    ORDER BY votos_count DESC, id ASC
                `).bind(edition.id).all(),
                db.prepare(`
                    SELECT COUNT(*) AS total_participantes
                    FROM ranking_participantes
                    WHERE edicion_id = ?
                `).bind(edition.id).first()
            ]);

            const votedSet = new Set(uniqueIds);
            const snapshot = (snapshotRes.results || []).map((row, index) => ({
                ...row,
                posicion: index + 1,
                votadaPorTi: votedSet.has(row.id)
            }));

            return jsonResponse({
                success: true,
                message: 'Voto registrado correctamente.',
                votedSongIds: uniqueIds,
                totalParticipantes: statsRes?.total_participantes || 1,
                snapshot
            }, 201);
        }

        // --------------------------------------------------------------------
        // ACCION 2: PROPONER CANCION (Publico autenticado, maximo 3 por edicion)
        // --------------------------------------------------------------------
        if (action === 'propose_song') {
            if (!data.user) {
                return jsonResponse({ success: false, error: 'Debes iniciar sesion con Google para proponer una cancion.' }, 401);
            }

            const edition = await getEdition(db, body.slug);
            if (!edition) {
                return jsonResponse({ success: false, error: 'Edicion no encontrada.' }, 404);
            }

            if (isVotingClosed(edition)) {
                return jsonResponse({ success: false, error: 'La votacion ya cerro. No se reciben mas propuestas.' }, 403);
            }

            const countRes = await db.prepare(`
                SELECT COUNT(*) AS total
                FROM ranking_propuestas
                WHERE edicion_id = ? AND usuario_id = ?
            `).bind(edition.id, data.user.google_id).first();

            const proposalsUsed = countRes?.total || 0;
            if (proposalsUsed >= MAX_PROPOSALS_PER_USER) {
                return jsonResponse({
                    success: false,
                    error: `Ya alcanzaste el maximo de ${MAX_PROPOSALS_PER_USER} canciones propuestas en esta edicion.`
                }, 400);
            }

            const isManual = body.mode === 'manual';
            let cleanUrl = '';
            let meta = null;
            let platform = 'youtube';

            if (isManual) {
                const rawTitulo = String(body.titulo || '').trim();
                const rawArtista = String(body.artista || '').trim();

                if (!rawTitulo || !rawArtista) {
                    return jsonResponse({
                        success: false,
                        error: 'Debes escribir el nombre de la cancion y el artista.'
                    }, 400);
                }

                if (rawTitulo.length > 150 || rawArtista.length > 150) {
                    return jsonResponse({
                        success: false,
                        error: 'El titulo y el artista no pueden superar los 150 caracteres.'
                    }, 400);
                }

                meta = await extractMetadata({ mode: 'manual', titulo: rawTitulo, artista: rawArtista });
                cleanUrl = meta.url_original;
                platform = 'youtube';
            } else {
                cleanUrl = validateTrackUrl(body.url);
                meta = await extractMetadata(cleanUrl);
                platform = detectPlatformFromUrl(cleanUrl) || meta.plataforma;
            }

            const titulo = String(meta.titulo || '').trim();
            const artista = String(meta.artista || 'Desconocido').trim() || 'Desconocido';
            const huella = generarHuella(titulo, artista);

            if (!titulo || !huella) {
                return jsonResponse({ success: false, error: 'No se pudo identificar el titulo de la cancion.' }, 400);
            }

            const [existsInRanking, existsInPending] = await Promise.all([
                db.prepare(`
                    SELECT id FROM ranking_canciones
                    WHERE edicion_id = ? AND huella_unica = ?
                    LIMIT 1
                `).bind(edition.id, huella).first(),
                db.prepare(`
                    SELECT id FROM ranking_propuestas
                    WHERE edicion_id = ? AND huella_unica = ? AND estado = 'pendiente'
                    LIMIT 1
                `).bind(edition.id, huella).first()
            ]);

            if (existsInRanking) {
                return jsonResponse({ success: false, error: 'Esta cancion ya esta disponible en la lista para votar.' }, 409);
            }

            if (existsInPending) {
                return jsonResponse({ success: false, error: 'Esta cancion ya fue propuesta y esta pendiente de aprobacion.' }, 409);
            }

            await db.prepare(`
                INSERT INTO ranking_propuestas (
                    edicion_id, usuario_id, titulo, artista, miniatura,
                    plataforma_principal, url_principal, huella_unica, estado
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pendiente')
            `).bind(
                edition.id, data.user.google_id, titulo, artista,
                meta.miniatura || null, platform, cleanUrl, huella
            ).run();

            return jsonResponse({
                success: true,
                message: 'Propuesta enviada para revision.',
                proposalsUsed: proposalsUsed + 1,
                maxProposals: MAX_PROPOSALS_PER_USER,
                proposal: {
                    titulo,
                    artista,
                    miniatura: meta.miniatura || null,
                    plataforma_principal: platform
                }
            }, 201);
        }

        // --------------------------------------------------------------------
        // ACCIONES SOLO ADMIN
        // --------------------------------------------------------------------
        if (!data.user || !data.user.isAdmin) {
            return jsonResponse({ success: false, error: 'Acceso denegado.' }, 403);
        }

        // ACCION 3: AUTOCOMPLETAR METADATA DESDE LINK
        if (action === 'extract') {
            const cleanUrl = validateTrackUrl(body.url);
            const meta = await extractMetadata(cleanUrl);
            const platform = detectPlatformFromUrl(cleanUrl) || meta.plataforma;

            return jsonResponse({
                success: true,
                metadata: {
                    titulo: meta.titulo,
                    artista: meta.artista,
                    miniatura: meta.miniatura,
                    plataforma_principal: platform,
                    url_principal: cleanUrl,
                    huella_unica: meta.huella_unica
                }
            });
        }

        // ACCION 4: CREAR CANCION EN EL RANKING (Catalogo abierto, con aprobacion opcional de propuesta)
        if (action === 'create_song') {
            const edition = await getEdition(db, body.slug);
            if (!edition) {
                return jsonResponse({ success: false, error: 'Edicion no encontrada.' }, 404);
            }

            const titulo = String(body.titulo || '').trim();
            const artista = String(body.artista || 'Desconocido').trim() || 'Desconocido';
            if (!titulo) {
                return jsonResponse({ success: false, error: 'El titulo es obligatorio.' }, 400);
            }

            const urlPrincipal = validateTrackUrl(body.url_principal);
            const plataformaPrincipal = detectPlatformFromUrl(urlPrincipal);

            let urlYoutube = validateTrackUrl(body.url_youtube, 'youtube');
            let urlYtmusic = validateTrackUrl(body.url_ytmusic, 'ytmusic');
            let urlSpotify = validateTrackUrl(body.url_spotify, 'spotify');

            const isManualSearch = urlPrincipal.includes('/results?search_query=');
            if (plataformaPrincipal === 'youtube' && !urlYoutube && !isManualSearch) urlYoutube = urlPrincipal;
            if (plataformaPrincipal === 'ytmusic' && !urlYtmusic) urlYtmusic = urlPrincipal;
            if (plataformaPrincipal === 'spotify' && !urlSpotify) urlSpotify = urlPrincipal;

            const miniatura = body.miniatura ? String(body.miniatura).trim() : null;
            const huella = generarHuella(titulo, artista);

            if (!huella) {
                return jsonResponse({ success: false, error: 'Titulo o artista invalido para generar identificador.' }, 400);
            }

            const proposalId = body.proposal_id ? Number(body.proposal_id) : null;

            try {
                const insertStmt = db.prepare(`
                    INSERT INTO ranking_canciones (
                        edicion_id, titulo, artista, miniatura,
                        plataforma_principal, url_principal,
                        url_youtube, url_ytmusic, url_spotify, huella_unica
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `).bind(
                    edition.id, titulo, artista, miniatura,
                    plataformaPrincipal, urlPrincipal,
                    urlYoutube, urlYtmusic, urlSpotify, huella
                );

                if (Number.isInteger(proposalId) && proposalId > 0) {
                    const approveStmt = db.prepare(`
                        UPDATE ranking_propuestas
                        SET estado = 'aprobada'
                        WHERE id = ? AND edicion_id = ?
                    `).bind(proposalId, edition.id);

                    const results = await db.batch([insertStmt, approveStmt]);
                    return jsonResponse({
                        success: true,
                        id: results[0]?.meta?.last_row_id || null
                    }, 201);
                }

                const insertRes = await insertStmt.run();
                return jsonResponse({
                    success: true,
                    id: insertRes.meta?.last_row_id || null
                }, 201);
            } catch (err) {
                if (String(err.message).toLowerCase().includes('unique')) {
                    return jsonResponse({ success: false, error: 'Esta cancion ya esta cargada en el ranking.' }, 409);
                }
                throw err;
            }
        }

        // ACCION 5: APROBAR PROPUESTA DIRECTAMENTE
        if (action === 'approve_proposal') {
            const proposalId = Number(body.proposal_id);
            if (!Number.isInteger(proposalId) || proposalId <= 0) {
                return jsonResponse({ success: false, error: 'ID de propuesta invalido.' }, 400);
            }

            const proposal = await db.prepare(`
                SELECT id, edicion_id, titulo, artista, miniatura,
                       plataforma_principal, url_principal, huella_unica
                FROM ranking_propuestas
                WHERE id = ? AND estado = 'pendiente'
                LIMIT 1
            `).bind(proposalId).first();

            if (!proposal) {
                return jsonResponse({ success: false, error: 'Propuesta no encontrada o ya procesada.' }, 404);
            }

            const isManualSearch = proposal.url_principal.includes('/results?search_query=');
            const urlYoutube = (proposal.plataforma_principal === 'youtube' && !isManualSearch) ? proposal.url_principal : null;
            const urlYtmusic = proposal.plataforma_principal === 'ytmusic' ? proposal.url_principal : null;
            const urlSpotify = proposal.plataforma_principal === 'spotify' ? proposal.url_principal : null;

            try {
                await db.batch([
                    db.prepare(`
                        INSERT INTO ranking_canciones (
                            edicion_id, titulo, artista, miniatura,
                            plataforma_principal, url_principal,
                            url_youtube, url_ytmusic, url_spotify, huella_unica
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `).bind(
                        proposal.edicion_id, proposal.titulo, proposal.artista, proposal.miniatura,
                        proposal.plataforma_principal, proposal.url_principal,
                        urlYoutube, urlYtmusic, urlSpotify, proposal.huella_unica
                    ),
                    db.prepare(`
                        UPDATE ranking_propuestas
                        SET estado = 'aprobada'
                        WHERE id = ?
                    `).bind(proposal.id)
                ]);

                return jsonResponse({ success: true });
            } catch (err) {
                if (String(err.message).toLowerCase().includes('unique')) {
                    return jsonResponse({
                        success: false,
                        error: 'Esta cancion ya existe en el ranking. Puedes rechazar la propuesta duplicada.'
                    }, 409);
                }
                throw err;
            }
        }

        // ACCION 6: RECHAZAR PROPUESTA
        if (action === 'reject_proposal') {
            const proposalId = Number(body.proposal_id);
            if (!Number.isInteger(proposalId) || proposalId <= 0) {
                return jsonResponse({ success: false, error: 'ID de propuesta invalido.' }, 400);
            }

            await db.prepare(`
                UPDATE ranking_propuestas
                SET estado = 'rechazada'
                WHERE id = ? AND estado = 'pendiente'
            `).bind(proposalId).run();

            return jsonResponse({ success: true });
        }

        // ACCION 7: CARGA MASIVA POR LOTE (Solo Admin)
        if (action === 'bulk_create_songs') {
            const edition = await getEdition(db, body.slug);
            if (!edition) {
                return jsonResponse({ success: false, error: 'Edicion no encontrada.' }, 404);
            }

            if (!Array.isArray(body.songs) || body.songs.length === 0) {
                return jsonResponse({ success: false, error: 'Debes enviar al menos una cancion en el lote.' }, 400);
            }

            if (body.songs.length > 200) {
                return jsonResponse({ success: false, error: 'El lote no puede superar 200 canciones por envio.' }, 400);
            }

            const existingRes = await db.prepare(`
                SELECT huella_unica FROM ranking_canciones WHERE edicion_id = ?
            `).bind(edition.id).all();
            const existingHuellas = new Set((existingRes.results || []).map(r => r.huella_unica));

            const statements = [];
            let skippedDuplicates = 0;
            const errors = [];

            for (let i = 0; i < body.songs.length; i += 1) {
                const item = body.songs[i] || {};
                const titulo = String(item.titulo || '').trim();
                const artista = String(item.artista || 'Desconocido').trim() || 'Desconocido';

                if (!titulo) {
                    errors.push({ index: i, titulo: item.url_principal || 'Sin titulo', error: 'Titulo vacio.' });
                    continue;
                }

                let urlPrincipal;
                try {
                    urlPrincipal = validateTrackUrl(item.url_principal);
                } catch (err) {
                    errors.push({ index: i, titulo, error: err.message });
                    continue;
                }

                const plataformaPrincipal = detectPlatformFromUrl(urlPrincipal);
                const huella = generarHuella(titulo, artista);

                if (!huella) {
                    errors.push({ index: i, titulo, error: 'Titulo o artista invalido.' });
                    continue;
                }

                if (existingHuellas.has(huella)) {
                    skippedDuplicates += 1;
                    continue;
                }

                existingHuellas.add(huella);

                const isManualSearch = urlPrincipal.includes('/results?search_query=');
                const urlYoutube = (plataformaPrincipal === 'youtube' && !isManualSearch) ? urlPrincipal : null;
                const urlYtmusic = plataformaPrincipal === 'ytmusic' ? urlPrincipal : null;
                const urlSpotify = plataformaPrincipal === 'spotify' ? urlPrincipal : null;
                const miniatura = item.miniatura ? String(item.miniatura).trim() : null;

                statements.push(
                    db.prepare(`
                        INSERT OR IGNORE INTO ranking_canciones (
                            edicion_id, titulo, artista, miniatura,
                            plataforma_principal, url_principal,
                            url_youtube, url_ytmusic, url_spotify, huella_unica
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `).bind(
                        edition.id, titulo, artista, miniatura,
                        plataformaPrincipal, urlPrincipal,
                        urlYoutube, urlYtmusic, urlSpotify, huella
                    )
                );
            }

            // Ejecutar en bloques seguros de 50 sentencias
            const CHUNK_SIZE = 50;
            for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
                await db.batch(statements.slice(i, i + CHUNK_SIZE));
            }

            return jsonResponse({
                success: true,
                inserted: statements.length,
                skippedDuplicates,
                errors
            }, 201);
        }

        return jsonResponse({ success: false, error: 'Accion no reconocida.' }, 400);
    } catch (error) {
        console.error('[RANKING POST ERROR]', error.message);
        return jsonResponse({ success: false, error: error.message || 'Error procesando la solicitud.' }, 400);
    }
}

// ============================================================================
// PUT /api/ranking (update_song | update_edition - Solo Admin)
// ============================================================================
export async function onRequestPut(context) {
    try {
        const { request, env, data } = context;
        if (!data.user || !data.user.isAdmin) {
            return jsonResponse({ success: false, error: 'Acceso denegado.' }, 403);
        }

        const db = getDB(env);
        const body = await request.json();
        const action = body?.action;

        if (action === 'update_edition') {
            const edition = await getEdition(db, body.slug);
            if (!edition) {
                return jsonResponse({ success: false, error: 'Edicion no encontrada.' }, 404);
            }

            const titulo = String(body.titulo || edition.titulo).trim();
            const fechaCierreUtc = String(body.fecha_cierre_utc || '').trim();
            const maxVotos = Number(body.max_votos ?? edition.max_votos);

            if (!fechaCierreUtc || Number.isNaN(Date.parse(fechaCierreUtc))) {
                return jsonResponse({ success: false, error: 'Fecha de cierre UTC invalida.' }, 400);
            }
            if (!Number.isInteger(maxVotos) || maxVotos < 1 || maxVotos > 10) {
                return jsonResponse({ success: false, error: 'El maximo de votos debe estar entre 1 y 10.' }, 400);
            }

            const playlistSpotifyUrl = validatePlaylistUrl(body.playlist_spotify_url, 'spotify');
            const playlistYtmusicUrl = validatePlaylistUrl(body.playlist_ytmusic_url, 'ytmusic');

            const isoUtc = new Date(fechaCierreUtc).toISOString();
            await db.prepare(`
                UPDATE ranking_ediciones
                SET titulo = ?, fecha_cierre_utc = ?, max_votos = ?,
                    playlist_spotify_url = ?, playlist_ytmusic_url = ?
                WHERE id = ?
            `).bind(titulo, isoUtc, maxVotos, playlistSpotifyUrl, playlistYtmusicUrl, edition.id).run();

            return jsonResponse({
                success: true,
                fecha_cierre_utc: isoUtc,
                playlist_spotify_url: playlistSpotifyUrl,
                playlist_ytmusic_url: playlistYtmusicUrl
            });
        }

        if (action === 'update_song') {
            const id = Number(body.id);
            if (!Number.isInteger(id) || id <= 0) {
                return jsonResponse({ success: false, error: 'ID de cancion invalido.' }, 400);
            }

            const titulo = String(body.titulo || '').trim();
            const artista = String(body.artista || 'Desconocido').trim() || 'Desconocido';
            if (!titulo) {
                return jsonResponse({ success: false, error: 'El titulo es obligatorio.' }, 400);
            }

            const urlPrincipal = validateTrackUrl(body.url_principal);
            const plataformaPrincipal = detectPlatformFromUrl(urlPrincipal);
            let urlYoutube = validateTrackUrl(body.url_youtube, 'youtube');
            let urlYtmusic = validateTrackUrl(body.url_ytmusic, 'ytmusic');
            let urlSpotify = validateTrackUrl(body.url_spotify, 'spotify');

            if (plataformaPrincipal === 'youtube' && !urlYoutube) urlYoutube = urlPrincipal;
            if (plataformaPrincipal === 'ytmusic' && !urlYtmusic) urlYtmusic = urlPrincipal;
            if (plataformaPrincipal === 'spotify' && !urlSpotify) urlSpotify = urlPrincipal;

            const miniatura = body.miniatura ? String(body.miniatura).trim() : null;
            const huella = generarHuella(titulo, artista);

            try {
                await db.prepare(`
                    UPDATE ranking_canciones
                    SET titulo = ?, artista = ?, miniatura = ?,
                        plataforma_principal = ?, url_principal = ?,
                        url_youtube = ?, url_ytmusic = ?, url_spotify = ?,
                        huella_unica = ?
                    WHERE id = ?
                `).bind(
                    titulo, artista, miniatura,
                    plataformaPrincipal, urlPrincipal,
                    urlYoutube, urlYtmusic, urlSpotify,
                    huella, id
                ).run();

                return jsonResponse({ success: true });
            } catch (err) {
                if (String(err.message).toLowerCase().includes('unique')) {
                    return jsonResponse({ success: false, error: 'Ya existe otra cancion igual en esta edicion.' }, 409);
                }
                throw err;
            }
        }

        return jsonResponse({ success: false, error: 'Accion no reconocida.' }, 400);
    } catch (error) {
        console.error('[RANKING PUT ERROR]', error.message);
        return jsonResponse({ success: false, error: error.message || 'Error actualizando.' }, 400);
    }
}

// ============================================================================
// DELETE /api/ranking (Solo Admin)
// ============================================================================
export async function onRequestDelete(context) {
    try {
        const { request, env, data } = context;
        if (!data.user || !data.user.isAdmin) {
            return jsonResponse({ success: false, error: 'Acceso denegado.' }, 403);
        }

        const db = getDB(env);
        const body = await request.json();
        const id = Number(body?.id);

        if (!Number.isInteger(id) || id <= 0) {
            return jsonResponse({ success: false, error: 'ID de cancion invalido.' }, 400);
        }

        await db.prepare(`DELETE FROM ranking_canciones WHERE id = ?`).bind(id).run();
        return jsonResponse({ success: true });
    } catch (error) {
        console.error('[RANKING DELETE ERROR]', error.message);
        return jsonResponse({ success: false, error: 'Error eliminando la cancion.' }, 500);
    }
}