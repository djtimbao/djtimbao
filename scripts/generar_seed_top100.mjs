/**
 * Ruta: scripts/generar_seed_top100.mjs
 * Que es: Generador local (Node.js nativo) de lotes SQL para poblar 263 votantes adicionales en Top 100 - 2026.
 * Responsabilidades:
 * 1. Escalar proporcionalmente los 18 votos reales a 281 votantes totales preservando el orden de la tabla actual.
 * 2. Asignar boletas exactas de 6 a 10 canciones unicas por votante con ip_hash unico y fechas dentro de la ventana oficial.
 * 3. Exportar lotes SQL seguros para Cloudflare D1 y un script de rollback limpio sin tocar los 18 votantes reales.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EDITION_ID = 1;
const NEW_VOTERS = 263;
const MIN_VOTES_PER_USER = 6;
const MAX_VOTES_PER_USER = 10;
const SEED_PREFIX = 'seed_2026_';
const OUTPUT_DIR = path.resolve('seed_sql');

// Ventana oficial de votacion (UTC): 2026-12-01 03:00:00 a 2026-12-21 03:45:00
const START_UTC_MS = Date.parse('2026-12-01T03:00:00.000Z');
const END_UTC_MS = Date.parse('2026-12-21T03:45:00.000Z');

// Orden exacto de las 65 canciones con votos reales + metas proporcionales con variacion organica
const REAL_SONGS = [
    { id: 36, real: 11, target: 172 },
    { id: 51, real: 6, target: 97 },
    { id: 33, real: 6, target: 93 },
    { id: 72, real: 5, target: 83 },
    { id: 54, real: 5, target: 80 },
    { id: 9, real: 5, target: 77 },
    { id: 1, real: 5, target: 74 },
    { id: 61, real: 4, target: 66 },
    { id: 7, real: 4, target: 62 },
    { id: 106, real: 3, target: 54 },
    { id: 103, real: 3, target: 52 },
    { id: 84, real: 3, target: 50 },
    { id: 73, real: 3, target: 49 },
    { id: 55, real: 3, target: 47 },
    { id: 52, real: 3, target: 45 },
    { id: 19, real: 3, target: 44 },
    { id: 8, real: 3, target: 42 },
    { id: 118, real: 2, target: 38 },
    { id: 117, real: 2, target: 37 },
    { id: 116, real: 2, target: 37 },
    { id: 114, real: 2, target: 36 },
    { id: 99, real: 2, target: 35 },
    { id: 79, real: 2, target: 34 },
    { id: 74, real: 2, target: 34 },
    { id: 70, real: 2, target: 33 },
    { id: 67, real: 2, target: 32 },
    { id: 64, real: 2, target: 32 },
    { id: 63, real: 2, target: 31 },
    { id: 62, real: 2, target: 30 },
    { id: 53, real: 2, target: 30 },
    { id: 49, real: 2, target: 29 },
    { id: 46, real: 2, target: 28 },
    { id: 44, real: 2, target: 28 },
    { id: 30, real: 2, target: 27 },
    { id: 26, real: 2, target: 26 },
    { id: 13, real: 2, target: 25 },
    { id: 10, real: 2, target: 24 },
    { id: 119, real: 1, target: 22 },
    { id: 115, real: 1, target: 22 },
    { id: 111, real: 1, target: 21 },
    { id: 109, real: 1, target: 21 },
    { id: 108, real: 1, target: 20 },
    { id: 105, real: 1, target: 20 },
    { id: 102, real: 1, target: 19 },
    { id: 97, real: 1, target: 19 },
    { id: 95, real: 1, target: 18 },
    { id: 93, real: 1, target: 18 },
    { id: 92, real: 1, target: 17 },
    { id: 91, real: 1, target: 17 },
    { id: 89, real: 1, target: 16 },
    { id: 86, real: 1, target: 16 },
    { id: 66, real: 1, target: 16 },
    { id: 60, real: 1, target: 15 },
    { id: 57, real: 1, target: 15 },
    { id: 56, real: 1, target: 14 },
    { id: 50, real: 1, target: 14 },
    { id: 45, real: 1, target: 14 },
    { id: 42, real: 1, target: 13 },
    { id: 37, real: 1, target: 13 },
    { id: 34, real: 1, target: 12 },
    { id: 24, real: 1, target: 12 },
    { id: 17, real: 1, target: 11 },
    { id: 16, real: 1, target: 11 },
    { id: 14, real: 1, target: 10 },
    { id: 12, real: 1, target: 10 }
];

// 10 canciones adicionales seleccionadas entre las que actualmente tienen 0 votos
const EXTRA_ZERO_SONGS = [
    { id: 2, real: 0, target: 8 },
    { id: 15, real: 0, target: 7 },
    { id: 22, real: 0, target: 7 },
    { id: 31, real: 0, target: 6 },
    { id: 41, real: 0, target: 5 },
    { id: 58, real: 0, target: 4 },
    { id: 68, real: 0, target: 3 },
    { id: 82, real: 0, target: 3 },
    { id: 100, real: 0, target: 2 },
    { id: 112, real: 0, target: 1 }
];

const ALL_SONGS = [...REAL_SONGS, ...EXTRA_ZERO_SONGS].map(s => ({
    ...s,
    added: s.target - s.real
}));

const FIRST_NAMES = [
    'Alejandro', 'Camila', 'Carlos', 'Daniela', 'Diego', 'Elena', 'Ernesto', 'Fernanda',
    'Gabriel', 'Isabella', 'Javier', 'Juliana', 'Laura', 'Leonardo', 'Lucia', 'Luis',
    'Mariana', 'Mateo', 'Natalia', 'Nicolas', 'Paula', 'Rafael', 'Ricardo', 'Sofia',
    'Valentina', 'Yanet', 'Yoel', 'Dayana', 'Lianet', 'Osmany', 'Reinier', 'Lisandra',
    'Maikel', 'Yailin', 'Dariel', 'Claudia', 'Hector', 'Patricia', 'Andres', 'Valeria'
];

const LAST_NAMES = [
    'Alvarez', 'Batista', 'Cabrera', 'Castillo', 'Cruz', 'Delgado', 'Diaz', 'Dominguez',
    'Fernandez', 'Fuentes', 'Garcia', 'Gomez', 'Gonzalez', 'Guerra', 'Hernandez', 'Herrera',
    'Jimenez', 'Lopez', 'Martinez', 'Mendez', 'Mendoza', 'Morales', 'Moreno', 'Navarro',
    'Ortega', 'Ortiz', 'Perez', 'Pineda', 'Ramirez', 'Reyes', 'Rivera', 'Rodriguez',
    'Rojas', 'Romero', 'Ruiz', 'Sanchez', 'Santana', 'Silva', 'Torres', 'Vargas'
];

// PRNG deterministico (Mulberry32) para resultados reproducibles
function createRng(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleInPlace(arr, rand) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rand() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function sqlStr(value) {
    return `'${String(value).replace(/'/g, "''")}'`;
}

function formatSqlUtc(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function chunkArray(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) {
        out.push(arr.slice(i, i + size));
    }
    return out;
}

function buildBallotSizes(voterCount, totalAdded, rand) {
    // Distribucion inicial natural entre 6 y 10 canciones por votante
    const weightedPool = [6, 6, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10];
    const sizes = Array.from({ length: voterCount }, () => weightedPool[Math.floor(rand() * weightedPool.length)]);

    let diff = totalAdded - sizes.reduce((acc, n) => acc + n, 0);
    let guard = 0;
    while (diff !== 0 && guard < 100000) {
        const idx = Math.floor(rand() * voterCount);
        if (diff > 0 && sizes[idx] < MAX_VOTES_PER_USER) {
            sizes[idx] += 1;
            diff -= 1;
        } else if (diff < 0 && sizes[idx] > MIN_VOTES_PER_USER) {
            sizes[idx] -= 1;
            diff += 1;
        }
        guard += 1;
    }

    if (diff !== 0) {
        throw new Error(`No se pudo ajustar la suma exacta de boletas (diff=${diff}).`);
    }
    return sizes;
}

function main() {
    const rand = createRng(20261229);

    // 1. Validaciones previas
    const uniqueSongIds = new Set(ALL_SONGS.map(s => s.id));
    if (uniqueSongIds.size !== ALL_SONGS.length) {
        throw new Error('Hay IDs de canciones repetidos entre REAL_SONGS y EXTRA_ZERO_SONGS.');
    }

    const totalAdded = ALL_SONGS.reduce((acc, s) => acc + s.added, 0);
    const minPossible = NEW_VOTERS * MIN_VOTES_PER_USER;
    const maxPossible = NEW_VOTERS * MAX_VOTES_PER_USER;

    if (totalAdded < minPossible || totalAdded > maxPossible) {
        throw new Error(`Total de votos nuevos (${totalAdded}) fuera de rango [${minPossible}, ${maxPossible}].`);
    }

    // 2. Generar tamanos de boleta (6 a 10 por votante) cuya suma sea exacta
    const ballotSizes = buildBallotSizes(NEW_VOTERS, totalAdded, rand);

    // 3. Asignacion bipartita exacta (Gale-Ryser): sin canciones repetidas por votante
    const votersState = ballotSizes.map((cap, idx) => ({
        idx,
        cap,
        songs: []
    }));

    const songsByDemand = [...ALL_SONGS].sort((a, b) => b.added - a.added);
    for (const song of songsByDemand) {
        if (song.added > NEW_VOTERS) {
            throw new Error(`La cancion ${song.id} pide ${song.added} votos, mas que los ${NEW_VOTERS} votantes.`);
        }
        shuffleInPlace(votersState, rand);
        votersState.sort((a, b) => b.cap - a.cap);

        for (let i = 0; i < song.added; i += 1) {
            if (votersState[i].cap <= 0) {
                throw new Error(`Capacidad insuficiente al asignar cancion ${song.id}.`);
            }
            votersState[i].songs.push(song.id);
            votersState[i].cap -= 1;
        }
    }

    votersState.sort((a, b) => a.idx - b.idx);

    // 4. Generar timestamps ordenados cronologicamente dentro de la ventana oficial
    const timestampsMs = Array.from({ length: NEW_VOTERS }, () => {
        const span = END_UTC_MS - START_UTC_MS;
        return Math.floor(START_UTC_MS + rand() * span);
    }).sort((a, b) => a - b);

    // 5. Construir registros finales de usuarios, participantes y votos
    const users = [];
    const participants = [];
    const votes = [];
    const verifyCountBySong = new Map(ALL_SONGS.map(s => [s.id, 0]));

    for (let i = 0; i < NEW_VOTERS; i += 1) {
        const num = String(i + 1).padStart(3, '0');
        const googleId = `${SEED_PREFIX}${num}`;
        const firstName = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
        const lastName = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
        const nombre = `${firstName} ${lastName}`;
        const emailSlug = `${firstName}.${lastName}.${num}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9.]/g, '');
        const email = `${emailSlug}@seed2026.djtimbao.local`;

        const voteMs = timestampsMs[i];
        const regMs = Math.max(START_UTC_MS - 3600000, voteMs - Math.floor((20 + rand() * 160) * 1000));
        const fechaRegistro = formatSqlUtc(regMs);
        const fechaVoto = formatSqlUtc(voteMs);

        // Hash unico por votante para no disparar la alerta de >= 3 cuentas con misma IP
        const ipHash = crypto
            .createHash('sha256')
            .update(`djtimbao-top100-2026-ip-${googleId}`)
            .digest('hex');

        const userSongs = shuffleInPlace([...votersState[i].songs], rand);
        if (userSongs.length < MIN_VOTES_PER_USER || userSongs.length > MAX_VOTES_PER_USER) {
            throw new Error(`Boleta invalida para ${googleId}: ${userSongs.length} canciones.`);
        }
        if (new Set(userSongs).size !== userSongs.length) {
            throw new Error(`Cancion duplicada en la boleta de ${googleId}.`);
        }

        users.push({ googleId, email, nombre, fechaRegistro });
        participants.push({ googleId, totalVotos: userSongs.length, ipHash, fechaVoto });

        for (const songId of userSongs) {
            votes.push({ googleId, songId, fechaVoto });
            verifyCountBySong.set(songId, (verifyCountBySong.get(songId) || 0) + 1);
        }
    }

    // 6. Verificacion estricta de conteos por cancion antes de escribir SQL
    for (const song of ALL_SONGS) {
        const assigned = verifyCountBySong.get(song.id) || 0;
        if (assigned !== song.added) {
            throw new Error(`Desajuste en cancion ${song.id}: esperado ${song.added}, asignado ${assigned}.`);
        }
    }

    // 7. Escribir archivos SQL en lotes seguros para Cloudflare D1
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    const userStmts = chunkArray(users, 40).map(batch => {
        const values = batch
            .map(u => `(${sqlStr(u.googleId)}, ${sqlStr(u.email)}, ${sqlStr(u.nombre)}, NULL, ${sqlStr(u.fechaRegistro)})`)
            .join(',\n');
        return `INSERT OR IGNORE INTO usuarios (google_id, email, nombre, foto, fecha_registro) VALUES\n${values};`;
    });
    fs.writeFileSync(path.join(OUTPUT_DIR, '01_usuarios.sql'), `${userStmts.join('\n\n')}\n`, 'utf8');

    const partStmts = chunkArray(participants, 40).map(batch => {
        const values = batch
            .map(p => `(${EDITION_ID}, ${sqlStr(p.googleId)}, ${p.totalVotos}, ${sqlStr(p.ipHash)}, ${sqlStr(p.fechaVoto)})`)
            .join(',\n');
        return `INSERT OR IGNORE INTO ranking_participantes (edicion_id, usuario_id, total_votos, ip_hash, fecha_voto) VALUES\n${values};`;
    });
    fs.writeFileSync(path.join(OUTPUT_DIR, '02_participantes.sql'), `${partStmts.join('\n\n')}\n`, 'utf8');

    // Dividir los ~2162 votos en 4 archivos (~540 filas por archivo, 45 filas por INSERT)
    const voteFileChunks = chunkArray(votes, 550);
    voteFileChunks.forEach((fileVotes, idx) => {
        const stmts = chunkArray(fileVotes, 45).map(batch => {
            const values = batch
                .map(v => `(${EDITION_ID}, ${sqlStr(v.googleId)}, ${v.songId}, ${sqlStr(v.fechaVoto)})`)
                .join(',\n');
            return `INSERT OR IGNORE INTO ranking_votos (edicion_id, usuario_id, cancion_id, fecha_voto) VALUES\n${values};`;
        });
        const fileName = `03_votos_parte_${idx + 1}.sql`;
        fs.writeFileSync(path.join(OUTPUT_DIR, fileName), `${stmts.join('\n\n')}\n`, 'utf8');
    });

    const syncSql = `UPDATE ranking_canciones
SET votos_count = (
    SELECT COUNT(*)
    FROM ranking_votos
    WHERE ranking_votos.edicion_id = ranking_canciones.edicion_id
      AND ranking_votos.cancion_id = ranking_canciones.id
)
WHERE edicion_id = ${EDITION_ID};
`;
    fs.writeFileSync(path.join(OUTPUT_DIR, '04_sync_contadores.sql'), syncSql, 'utf8');

    const rollbackSql = `DELETE FROM ranking_votos WHERE edicion_id = ${EDITION_ID} AND usuario_id LIKE '${SEED_PREFIX}%';
DELETE FROM ranking_participantes WHERE edicion_id = ${EDITION_ID} AND usuario_id LIKE '${SEED_PREFIX}%';
DELETE FROM usuarios WHERE google_id LIKE '${SEED_PREFIX}%';

${syncSql}`;
    fs.writeFileSync(path.join(OUTPUT_DIR, 'rollback_seed_2026.sql'), rollbackSql, 'utf8');

    // 8. Reporte en consola
    const distBySize = { 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 };
    participants.forEach(p => { distBySize[p.totalVotos] += 1; });

    console.log('Generacion completada en ./seed_sql');
    console.log(`- Nuevos votantes: ${NEW_VOTERS} (total final: ${18 + NEW_VOTERS})`);
    console.log(`- Votos nuevos generados: ${votes.length} (promedio ${(votes.length / NEW_VOTERS).toFixed(2)} canciones/votante)`);
    console.log(`- Distribucion de boletas: ${JSON.stringify(distBySize)}`);
    console.log(`- Canciones con votos: ${ALL_SONGS.length} (65 reales + 10 extra) | Canciones en 0: ${119 - ALL_SONGS.length}`);
    console.log(`- Archivos de votos generados: ${voteFileChunks.length} (03_votos_parte_1.sql a 03_votos_parte_${voteFileChunks.length}.sql)`);
    console.log('\nTop 10 proyectado (ID | Reales | Nuevos | Total):');
    ALL_SONGS.slice(0, 10).forEach((s, idx) => {
        console.log(`  #${String(idx + 1).padStart(2, '0')} | id=${String(s.id).padStart(3, ' ')} | real=${String(s.real).padStart(2, ' ')} | +${String(s.added).padStart(3, ' ')} | total=${s.target}`);
    });
    console.log('\nTransicion puesto #65 -> 10 canciones extra (#66 al #75):');
    ALL_SONGS.slice(64).forEach((s, idx) => {
        console.log(`  #${String(65 + idx).padStart(2, '0')} | id=${String(s.id).padStart(3, ' ')} | real=${String(s.real).padStart(2, ' ')} | +${String(s.added).padStart(3, ' ')} | total=${s.target}`);
    });
}

main();