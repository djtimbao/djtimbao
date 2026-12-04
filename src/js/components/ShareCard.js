/**
 * • Ruta: src/js/components/ShareCard.js
 * • Que es: Generador nativo en Canvas 2D de la plantilla compartible (1080x1920) para Historias y redes sociales.
 * • Responsabilidades:
 *   1. Renderizar el fondo amarillo corporativo con trama vectorial de isotipos cortos (LOGO_SHORT_PATH).
 *   2. Dibujar la cabecera del patrocinador (saoko_latino.png), título y las canciones votadas (1 a 10) en orden de elección.
 *   3. Exportar la imagen resultante como Blob PNG listo para guardar en galería o compartir.
 */

import { ASSETS } from '../config/assets.js';

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1920;
const SPONSOR_LOGO_URL = '/img/saoko_latino.png';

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

function drawBackgroundPattern(ctx) {
    // Base amarilla corporativa
    ctx.fillStyle = '#e3bb3e';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Iluminación radial sutil en el centro
    const grad = ctx.createRadialGradient(
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT * 0.45,
        100,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT * 0.45,
        1050
    );
    grad.addColorStop(0, 'rgba(255, 250, 224, 0.24)');
    grad.addColorStop(1, 'rgba(227, 187, 62, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Tramado vectorial con LOGO_SHORT_PATH en distintos tamaños y rotaciones
    const shortPath = new Path2D(ASSETS.LOGO_SHORT_PATH);
    ctx.save();
    ctx.translate(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    ctx.rotate((-12 * Math.PI) / 180);
    ctx.translate(-CANVAS_WIDTH / 2, -CANVAS_HEIGHT / 2);

    const tileSize = 240;
    const motifs = [
        { dx: 18, dy: 24, scale: 0.062, rotDeg: 0, alpha: 0.085 },
        { dx: 140, dy: 135, scale: 0.048, rotDeg: 8, alpha: 0.075 },
        { dx: 45, dy: 168, scale: 0.036, rotDeg: -7, alpha: 0.065 }
    ];

    for (let gx = -260; gx < CANVAS_WIDTH + 260; gx += tileSize) {
        for (let gy = -260; gy < CANVAS_HEIGHT + 260; gy += tileSize) {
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
    ctx.fillText('ESTE ES MI TOP 100', CANVAS_WIDTH / 2, cursorY);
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