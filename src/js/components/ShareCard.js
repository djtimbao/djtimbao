/**
 * • Ruta: src/js/components/ShareCard.js
 * • Que es: Generador nativo en Canvas 2D de plantillas PNG para votantes (1080x1920) y flyers de resultados oficiales para admin (1080x1920 y 1080x1350).
 * • Responsabilidades:
 *   1. Renderizar el fondo amarillo corporativo con trama vectorial de isotipos cortos (LOGO_SHORT_PATH).
 *   2. Dibujar la plantilla personal del votante (Top 10) y los 6 flyers oficiales de resultados (Top 10 + puestos 11 al 100) sin exponer votos por tema.
 *   3. Exportar cada diseño como Blob PNG listo para descargar o compartir.
 */

import { ASSETS } from '../config/assets.js';

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1920;
const SPONSOR_LOGO_URL = '/img/saoko_latino.png';
const coverImageCache = new Map();

export const RESULTS_FLYER_FORMATS = {
    story: { id: 'story', width: 1080, height: 1920, label: 'Historias (1080 × 1920)' },
    feed: { id: 'feed', width: 1080, height: 1350, label: 'Feed 4:5 (1080 × 1350)' }
};

export const RESULTS_FLYER_PRESETS = [
    { id: 'top10', label: 'Flyer 1 · Top 10', shortLabel: 'Top 10', startRank: 1, endRank: 10, showTotalVoters: true, filePrefix: '01_top10_2026' },
    { id: 'p11_30', label: 'Flyer 2 · 11–30', shortLabel: '11–30', startRank: 11, endRank: 30, showTotalVoters: false, filePrefix: '02_puestos_11_30_2026' },
    { id: 'p31_50', label: 'Flyer 3 · 31–50', shortLabel: '31–50', startRank: 31, endRank: 50, showTotalVoters: false, filePrefix: '03_puestos_31_50_2026' },
    { id: 'p51_70', label: 'Flyer 4 · 51–70', shortLabel: '51–70', startRank: 51, endRank: 70, showTotalVoters: false, filePrefix: '04_puestos_51_70_2026' },
    { id: 'p71_90', label: 'Flyer 5 · 71–90', shortLabel: '71–90', startRank: 71, endRank: 90, showTotalVoters: false, filePrefix: '05_puestos_71_90_2026' },
    { id: 'p91_100', label: 'Flyer 6 · 91–100', shortLabel: '91–100', startRank: 91, endRank: 100, showTotalVoters: false, filePrefix: '06_puestos_91_100_2026' }
];

function loadImage(src) {
    return new Promise((resolve) => {
        if (!src) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function roundRectPath(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
}

function decodeHtmlEntities(str) {
    let text = String(str || '');
    const parser = document.createElement('textarea');
    for (let i = 0; i < 3; i += 1) {
        parser.innerHTML = text;
        const decoded = parser.value;
        if (decoded === text) break;
        text = decoded;
    }
    return text;
}

function truncateText(ctx, text, maxWidth) {
    const str = decodeHtmlEntities(text).trim();
    if (ctx.measureText(str).width <= maxWidth) return str;
    let truncated = str;
    while (truncated.length > 0 && ctx.measureText(`${truncated}...`).width > maxWidth) {
        truncated = truncated.slice(0, -1);
    }
    return `${truncated.trim()}...`;
}

function drawImageCover(ctx, img, x, y, w, h, radius) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();

    const iw = img ? (img.naturalWidth || img.width) : 0;
    const ih = img ? (img.naturalHeight || img.height) : 0;
    if (iw > 0 && ih > 0) {
        const scale = Math.max(w / iw, h / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = x + (w - dw) / 2;
        const dy = y + (h - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
    } else {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
}

function drawBackgroundPattern(ctx, width = CANVAS_WIDTH, height = CANVAS_HEIGHT) {
    // Base amarilla corporativa
    ctx.fillStyle = '#e3bb3e';
    ctx.fillRect(0, 0, width, height);

    // Iluminación radial sutil en el centro
    const grad = ctx.createRadialGradient(
        width / 2,
        height * 0.45,
        100,
        width / 2,
        height * 0.45,
        Math.round(height * 0.55)
    );
    grad.addColorStop(0, 'rgba(255, 250, 224, 0.24)');
    grad.addColorStop(1, 'rgba(227, 187, 62, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Tramado vectorial con LOGO_SHORT_PATH en distintos tamaños y rotaciones
    const shortPath = new Path2D(ASSETS.LOGO_SHORT_PATH);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-12 * Math.PI) / 180);
    ctx.translate(-width / 2, -height / 2);

    const tileSize = 240;
    const motifs = [
        { dx: 18, dy: 24, scale: 0.062, rotDeg: 0, alpha: 0.085 },
        { dx: 140, dy: 135, scale: 0.048, rotDeg: 8, alpha: 0.075 },
        { dx: 45, dy: 168, scale: 0.036, rotDeg: -7, alpha: 0.065 }
    ];

    for (let gx = -260; gx < width + 260; gx += tileSize) {
        for (let gy = -260; gy < height + 260; gy += tileSize) {
            for (const m of motifs) {
                ctx.save();
                ctx.translate(gx + m.dx, gy + m.dy);
                if (m.rotDeg !== 0) {
                    ctx.rotate((m.rotDeg * Math.PI) / 180);
                }
                ctx.scale(m.scale, m.scale);
                ctx.fillStyle = `rgba(9, 9, 11, ${m.alpha})`;
                ctx.fill(shortPath);
                ctx.restore();
            }
        }
    }
    ctx.restore();
}

async function loadCachedImage(src) {
    if (!src) return null;
    if (coverImageCache.has(src)) return coverImageCache.get(src);
    const img = await loadImage(src);
    if (img) coverImageCache.set(src, img);
    return img;
}

async function loadSongCovers(songs, sponsorLogo) {
    const coverPromises = songs.map(async (song) => {
        const rawUrl = decodeHtmlEntities(song.miniatura || '').trim();
        if (!rawUrl) return sponsorLogo;

        if (rawUrl.startsWith('/')) {
            return (await loadCachedImage(rawUrl)) || sponsorLogo;
        }

        const normalizedUrl = rawUrl.replace(/^http:\/\//i, 'https://');
        const proxyUrl = `/api/ranking?mode=cover&url=${encodeURIComponent(normalizedUrl)}`;

        const viaProxy = await loadCachedImage(proxyUrl);
        if (viaProxy) return viaProxy;

        const direct = await loadCachedImage(normalizedUrl);
        return direct || sponsorLogo;
    });
    return Promise.all(coverPromises);
}

function drawFooterBrand(ctx, width, footerY) {
    const fullLogoPath = new Path2D(ASSETS.LOGO_PATH);
    const logoScale = 0.042; // ~79px ancho x 36px alto
    const logoW = 1876.19 * logoScale;
    const logoH = 856.22 * logoScale;

    ctx.font = '900 24px Montserrat, sans-serif';
    const urlText = 'djtimbao.com/top100';
    const urlWidth = ctx.measureText(urlText).width;
    const totalFooterW = logoW + 18 + urlWidth;
    const footerStartX = (width - totalFooterW) / 2;

    ctx.save();
    ctx.translate(footerStartX, footerY - logoH / 2);
    ctx.scale(logoScale, logoScale);
    ctx.fillStyle = '#09090b';
    ctx.fill(fullLogoPath);
    ctx.restore();

    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(urlText, footerStartX + logoW + 18, footerY);
}

function drawResultSongCard(ctx, {
    x,
    y,
    width,
    height,
    rank,
    song,
    coverImg,
    radius,
    rankOffsetX,
    rankFontSize,
    thumbOffsetX,
    thumbSize,
    thumbRadius,
    textGap,
    titleFontSize,
    artistFontSize
}) {
    const rankStr = String(rank).padStart(2, '0');

    // Sombra y tarjeta negra
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#09090b';
    roundRectPath(ctx, x, y, width, height, radius);
    ctx.fill();
    ctx.restore();

    // Borde sutil interno
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, x, y, width, height, radius);
    ctx.stroke();

    // Puesto en el ranking (sin conteo de votos)
    const adjustedRankSize = rank >= 100 ? Math.max(17, rankFontSize - 4) : rankFontSize;
    ctx.fillStyle = '#e3bb3e';
    ctx.font = `900 ${adjustedRankSize}px Montserrat, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rankStr, x + rankOffsetX, y + height / 2 + 1);

    // Carátula redondeada
    const thumbX = x + thumbOffsetX;
    const thumbY = y + Math.round((height - thumbSize) / 2);
    drawImageCover(ctx, coverImg, thumbX, thumbY, thumbSize, thumbSize, thumbRadius);

    // Título y artista
    const textX = thumbX + thumbSize + textGap;
    const textMaxW = x + width - textX - 16;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${titleFontSize}px Montserrat, sans-serif`;
    ctx.fillText(truncateText(ctx, song.titulo, textMaxW), textX, y + height * 0.36);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = `600 ${artistFontSize}px Montserrat, sans-serif`;
    ctx.fillText(truncateText(ctx, song.artista || 'Desconocido', textMaxW), textX, y + height * 0.69);
}

export async function generateShareCardBlob(songs) {
    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }

    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');

    // 1. Fondo amarillo con tramado vectorial
    drawBackgroundPattern(ctx);

    // 2. Precarga de logo patrocinador y carátulas (proxy mismo origen + fallback directo CORS)
    const sponsorLogo = await loadImage(SPONSOR_LOGO_URL);
    const coverPromises = songs.map(async (song) => {
        const rawUrl = decodeHtmlEntities(song.miniatura || '').trim();
        if (!rawUrl) return sponsorLogo;

        if (rawUrl.startsWith('/')) {
            return (await loadImage(rawUrl)) || sponsorLogo;
        }

        const normalizedUrl = rawUrl.replace(/^http:\/\//i, 'https://');
        const proxyUrl = `/api/ranking?mode=cover&url=${encodeURIComponent(normalizedUrl)}`;

        const viaProxy = await loadImage(proxyUrl);
        if (viaProxy) return viaProxy;

        const direct = await loadImage(normalizedUrl);
        return direct || sponsorLogo;
    });
    const coverImages = await Promise.all(coverPromises);

    // 3. Cabecera: Logo grande del patrocinador Saoko Latino (con margen superior seguro para Historias)
    let cursorY = 105;
    if (sponsorLogo && sponsorLogo.naturalWidth > 0 && sponsorLogo.naturalHeight > 0) {
        const maxLogoW = 440;
        const maxLogoH = 165;
        const ratio = Math.min(maxLogoW / sponsorLogo.naturalWidth, maxLogoH / sponsorLogo.naturalHeight);
        const drawW = Math.round(sponsorLogo.naturalWidth * ratio);
        const drawH = Math.round(sponsorLogo.naturalHeight * ratio);
        const drawX = Math.round((CANVAS_WIDTH - drawW) / 2);
        ctx.drawImage(sponsorLogo, drawX, cursorY, drawW, drawH);
        cursorY += drawH + 28;
    } else {
        cursorY = 180;
    }

    // Título genérico en alto contraste
    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '900 40px Montserrat, sans-serif';
    ctx.fillText('ESTE ES MI TOP 10', CANVAS_WIDTH / 2, cursorY);
    cursorY += 46;
    ctx.fillText('DE MÚSICA CUBANA 2026', CANVAS_WIDTH / 2, cursorY);
    cursorY += 58;

    // Línea divisoria minimalista
    ctx.fillStyle = '#09090b';
    roundRectPath(ctx, (CANVAS_WIDTH - 140) / 2, cursorY, 140, 5, 3);
    ctx.fill();
    cursorY += 32;

    // 4. Lista de canciones elegidas (1 a 10 en orden exacto de clic)
    const listTop = cursorY;
    const listBottom = 1755;
    const availableHeight = Math.max(240, listBottom - listTop);
    const count = songs.length;

    const baseGap = count <= 6 ? 20 : 14;
    const rawCardHeight = Math.floor((availableHeight - (count - 1) * baseGap) / Math.max(1, count));
    const cardHeight = Math.min(132, Math.max(96, rawCardHeight));
    const gap = count > 1 ? Math.min(24, Math.floor((availableHeight - count * cardHeight) / (count - 1))) : 0;
    const totalBlockHeight = count * cardHeight + Math.max(0, count - 1) * gap;
    let currentCardY = listTop + Math.max(0, Math.floor((availableHeight - totalBlockHeight) / 2));

    const cardX = 64;
    const cardWidth = CANVAS_WIDTH - cardX * 2; // 952px
    const thumbSize = Math.min(82, cardHeight - 22);

    songs.forEach((song, idx) => {
        const rankStr = String(idx + 1).padStart(2, '0');
        const coverImg = coverImages[idx] || sponsorLogo;

        // Sombra y tarjeta negra
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#09090b';
        roundRectPath(ctx, cardX, currentCardY, cardWidth, cardHeight, 18);
        ctx.fill();
        ctx.restore();

        // Borde sutil interno
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, cardX, currentCardY, cardWidth, cardHeight, 18);
        ctx.stroke();

        // Número de orden (#01 al #10)
        ctx.fillStyle = '#e3bb3e';
        ctx.font = '900 30px Montserrat, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rankStr, cardX + 46, currentCardY + cardHeight / 2 + 1);

        // Carátula redondeada
        const thumbX = cardX + 90;
        const thumbY = currentCardY + Math.round((cardHeight - thumbSize) / 2);
        drawImageCover(ctx, coverImg, thumbX, thumbY, thumbSize, thumbSize, 12);

        // Título y artista
        const textX = thumbX + thumbSize + 22;
        const textMaxW = cardX + cardWidth - textX - 24;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 24px Montserrat, sans-serif';
        const safeTitle = truncateText(ctx, song.titulo, textMaxW);
        ctx.fillText(safeTitle, textX, currentCardY + cardHeight * 0.37);

        ctx.fillStyle = '#a1a1aa';
        ctx.font = '600 18px Montserrat, sans-serif';
        const safeArtist = truncateText(ctx, song.artista || 'Desconocido', textMaxW);
        ctx.fillText(safeArtist, textX, currentCardY + cardHeight * 0.68);

        currentCardY += cardHeight + gap;
    });

    // 5. Pie de marca (Logo vectorial DJ Timbao + URL, con margen inferior seguro para Historias)
    const footerY = 1815;
    const fullLogoPath = new Path2D(ASSETS.LOGO_PATH);
    const logoScale = 0.042; // ~79px ancho x 36px alto
    const logoW = 1876.19 * logoScale;
    const logoH = 856.22 * logoScale;

    ctx.font = '900 24px Montserrat, sans-serif';
    const urlText = 'djtimbao.com/top100';
    const urlWidth = ctx.measureText(urlText).width;
    const totalFooterW = logoW + 18 + urlWidth;
    const footerStartX = (CANVAS_WIDTH - totalFooterW) / 2;

    ctx.save();
    ctx.translate(footerStartX, footerY - logoH / 2);
    ctx.scale(logoScale, logoScale);
    ctx.fillStyle = '#09090b';
    ctx.fill(fullLogoPath);
    ctx.restore();

    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(urlText, footerStartX + logoW + 18, footerY);

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
            } else {
                reject(new Error('No se pudo exportar la imagen PNG.'));
            }
        }, 'image/png');
    });
}

export async function generateResultsFlyerBlob({ songs = [], preset, format = 'story', totalVoters = 0 }) {
    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }

    const fmt = RESULTS_FLYER_FORMATS[format] || RESULTS_FLYER_FORMATS.story;
    const width = fmt.width;
    const height = fmt.height;
    const isFeed = fmt.id === 'feed';

    const startIdx = Math.max(0, (preset?.startRank || 1) - 1);
    const endIdx = Math.max(startIdx + 1, preset?.endRank || 10);
    const slice = songs.slice(startIdx, endIdx);

    if (slice.length === 0) {
        throw new Error('No hay canciones disponibles en este tramo del ranking.');
    }

    const isLargeList = slice.length > 10;
    const useTwoColumns = isFeed && isLargeList;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Fondo amarillo con tramado vectorial adaptado al formato
    drawBackgroundPattern(ctx, width, height);

    // 2. Precarga con caché de logo y carátulas
    const sponsorLogo = await loadCachedImage(SPONSOR_LOGO_URL);
    const coverImages = await loadSongCovers(slice, sponsorLogo);

    // 3. Cabecera según formato y tipo de flyer
    let cursorY = isFeed ? (isLargeList ? 32 : 34) : (isLargeList ? 72 : 88);
    if (sponsorLogo && sponsorLogo.naturalWidth > 0 && sponsorLogo.naturalHeight > 0) {
        const maxLogoH = isFeed ? (isLargeList ? 100 : 104) : (isLargeList ? 106 : 148);
        const maxLogoW = maxLogoH * 2.6;
        const ratio = Math.min(maxLogoW / sponsorLogo.naturalWidth, maxLogoH / sponsorLogo.naturalHeight);
        const drawW = Math.round(sponsorLogo.naturalWidth * ratio);
        const drawH = Math.round(sponsorLogo.naturalHeight * ratio);
        const drawX = Math.round((width - drawW) / 2);
        ctx.drawImage(sponsorLogo, drawX, cursorY, drawW, drawH);
        cursorY += drawH + (isFeed ? 12 : 18);
    } else {
        cursorY += isFeed ? 60 : 90;
    }

    ctx.fillStyle = '#09090b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    if (preset.showTotalVoters) {
        // Flyer 1: Top 10 oficial + total de votantes
        const titleSize = isFeed ? 36 : 42;
        const subSize = isFeed ? 34 : 40;
        ctx.font = `900 ${titleSize}px Montserrat, sans-serif`;
        ctx.fillText('TOP 10 OFICIAL', width / 2, cursorY);
        cursorY += titleSize + 6;

        ctx.font = `900 ${subSize}px Montserrat, sans-serif`;
        ctx.fillText('MÚSICA CUBANA 2026', width / 2, cursorY);
        cursorY += subSize + 12;

        // Pastilla con total de votantes
        const votersNum = Math.max(0, Number(totalVoters) || 0);
        const votersLabel = `${votersNum} ${votersNum === 1 ? 'VOTANTE' : 'VOTANTES'}`;
        const pillFontSize = isFeed ? 18 : 20;
        const pillHeight = isFeed ? 34 : 40;
        ctx.font = `900 ${pillFontSize}px Montserrat, sans-serif`;
        const pillTextW = ctx.measureText(votersLabel).width;
        const pillW = Math.ceil(pillTextW + 44);
        const pillX = Math.round((width - pillW) / 2);

        ctx.fillStyle = '#09090b';
        roundRectPath(ctx, pillX, cursorY, pillW, pillHeight, pillHeight / 2);
        ctx.fill();

        ctx.fillStyle = '#e3bb3e';
        ctx.textBaseline = 'middle';
        ctx.fillText(votersLabel, width / 2, cursorY + pillHeight / 2 + 1);
        ctx.textBaseline = 'top';
        cursorY += pillHeight + (isFeed ? 18 : 24);
    } else {
        // Flyers 2 al 6: Rango exacto del ranking
        const titleSize = isFeed ? 30 : 34;
        const rangeSize = isFeed ? 25 : 28;
        const rangeEnd = Math.min(preset.endRank, startIdx + slice.length);

        ctx.font = `900 ${titleSize}px Montserrat, sans-serif`;
        ctx.fillText('TOP 100 MÚSICA CUBANA 2026', width / 2, cursorY);
        cursorY += titleSize + 6;

        ctx.font = `900 ${rangeSize}px Montserrat, sans-serif`;
        ctx.fillText(`PUESTOS #${preset.startRank} AL #${rangeEnd}`, width / 2, cursorY);
        cursorY += rangeSize + 10;

        ctx.fillStyle = '#09090b';
        roundRectPath(ctx, (width - 120) / 2, cursorY, 120, 4, 2);
        ctx.fill();
        cursorY += isFeed ? 18 : 20;
    }

    // 4. Listado de canciones (2 columnas para 20 temas en 1080x1350; 1 columna en el resto)
    const listTop = cursorY;
    const listBottom = isFeed ? (isLargeList ? 1266 : 1262) : (isLargeList ? 1796 : 1775);
    const availableHeight = Math.max(240, listBottom - listTop);

    if (useTwoColumns) {
        const rowsPerCol = Math.ceil(slice.length / 2);
        const marginX = 36;
        const colGap = 18;
        const colWidth = Math.floor((width - marginX * 2 - colGap) / 2); // 495px

        const baseGap = 10;
        const rawH = Math.floor((availableHeight - (rowsPerCol - 1) * baseGap) / Math.max(1, rowsPerCol));
        const cardHeight = Math.min(92, Math.max(72, rawH));
        const rowGap = rowsPerCol > 1
            ? Math.min(14, Math.floor((availableHeight - rowsPerCol * cardHeight) / (rowsPerCol - 1)))
            : 0;
        const totalBlockH = rowsPerCol * cardHeight + Math.max(0, rowsPerCol - 1) * rowGap;
        const startY = listTop + Math.max(0, Math.floor((availableHeight - totalBlockH) / 2));
        const thumbSize = Math.min(58, cardHeight - 20);

        slice.forEach((song, idx) => {
            const col = idx < rowsPerCol ? 0 : 1;
            const row = col === 0 ? idx : idx - rowsPerCol;
            const cardX = marginX + col * (colWidth + colGap);
            const cardY = startY + row * (cardHeight + rowGap);
            const rank = song.posicion || (preset.startRank + idx);

            drawResultSongCard(ctx, {
                x: cardX,
                y: cardY,
                width: colWidth,
                height: cardHeight,
                rank,
                song,
                coverImg: coverImages[idx] || sponsorLogo,
                radius: 14,
                rankOffsetX: 30,
                rankFontSize: 22,
                thumbOffsetX: 58,
                thumbSize,
                thumbRadius: 9,
                textGap: 14,
                titleFontSize: 17,
                artistFontSize: 13
            });
        });
    } else {
        const count = slice.length;
        const baseGap = isLargeList ? 8 : (isFeed ? 10 : 14);
        const rawH = Math.floor((availableHeight - (count - 1) * baseGap) / Math.max(1, count));
        const cardHeight = isLargeList
            ? Math.min(72, Math.max(58, rawH))
            : isFeed
                ? Math.min(92, Math.max(72, rawH))
                : Math.min(122, Math.max(92, rawH));
        const gap = count > 1
            ? Math.min(isLargeList ? 12 : 20, Math.floor((availableHeight - count * cardHeight) / (count - 1)))
            : 0;
        const totalBlockH = count * cardHeight + Math.max(0, count - 1) * gap;
        let currentY = listTop + Math.max(0, Math.floor((availableHeight - totalBlockH) / 2));

        const cardX = isLargeList ? 52 : (isFeed ? 56 : 64);
        const cardWidth = width - cardX * 2;
        const thumbSize = isLargeList
            ? Math.min(50, cardHeight - 14)
            : isFeed
                ? Math.min(64, cardHeight - 18)
                : Math.min(80, cardHeight - 22);

        slice.forEach((song, idx) => {
            const rank = song.posicion || (preset.startRank + idx);
            drawResultSongCard(ctx, {
                x: cardX,
                y: currentY,
                width: cardWidth,
                height: cardHeight,
                rank,
                song,
                coverImg: coverImages[idx] || sponsorLogo,
                radius: isLargeList ? 13 : (isFeed ? 16 : 18),
                rankOffsetX: isLargeList ? 38 : (isFeed ? 44 : 48),
                rankFontSize: isLargeList ? 23 : (isFeed ? 26 : 30),
                thumbOffsetX: isLargeList ? 74 : (isFeed ? 86 : 94),
                thumbSize,
                thumbRadius: isLargeList ? 8 : (isFeed ? 10 : 12),
                textGap: isLargeList ? 16 : (isFeed ? 18 : 22),
                titleFontSize: isLargeList ? 19 : (isFeed ? 21 : 24),
                artistFontSize: isLargeList ? 14 : (isFeed ? 16 : 18)
            });

            currentY += cardHeight + gap;
        });
    }

    // 5. Pie de marca
    const footerY = isFeed ? 1306 : (isLargeList ? 1848 : 1835);
    drawFooterBrand(ctx, width, footerY);

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
            } else {
                reject(new Error('No se pudo exportar el flyer PNG.'));
            }
        }, 'image/png');
    });
}