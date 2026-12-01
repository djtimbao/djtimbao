/**
 * • Ruta: src/js/config/assets.js
 * • Que es: Archivo de configuración para centralizar recursos estáticos y variables globales.
 * • Responsabilidades:
 * 1. Almacenar cadenas de texto inmutables (como paths de SVG) para evitar código hardcodeado (DRY).
 * 2. Exportar estos recursos para ser consumidos por cualquier módulo del proyecto.
 */

import { getBucketUrl } from './env.js';

// Obtenemos la URL del bucket dinámicamente según el entorno
const BUCKET = getBucketUrl();

export const ASSETS = {
    // Rutas dinámicas para la multimedia
    HERO_VIDEO: `${BUCKET}/assets/hero-djtimbao.mp4`,
    YT_MUSIC_VIDEO: `${BUCKET}/assets/card-yt-music.mp4`,
    SPOTIFY_VIDEO: `${BUCKET}/assets/card-spotify.mp4`,
    YT_VIDEO: `${BUCKET}/assets/card-youtube.mp4`,
    
    // Stickers dinámicos de Caricaturas
    STICKER_MENTIONS: `${BUCKET}/assets/sticker-menciones.webp`,
    STICKER_RADIO: `${BUCKET}/assets/sticker-radio.webp`,
    STICKER_REQUESTS: `${BUCKET}/assets/sticker-pedidos.webp`,

    // Fondo de Doodle para la sección Trayectoria y Stickers
    BG_DOODLE: `${BUCKET}/assets/bg-doodle.webp`,

    // Portada del Presskit | Disco de vinil
    PRESSKIT_COVER: `${BUCKET}/assets/djtimbao-album-cover.webp`,

    // Ruta dinámica para el PDF descargable
    PRESSKIT_PDF: `${BUCKET}/assets/presskit.pdf`,

    // Mapa vectorial SVG para la textura interactiva principal
    GLOBE_SVG_MAP: '/img/dj-timbao-world-map.svg',

    // Fondo para la sección de Eventos, Festivales y Congresos
    BG_WORLD_MAP: `${BUCKET}/assets/bgWorldMap.webp`,

    // Trazado vectorial del logo principal de DJ Timbao
    LOGO_PATH: "M1807.06,369.95c-.09-.08-.19-.15-.28-.23l-41.69,94.41-20.87,47.3v.04c-7,21.93-34.45,44.14-71.08,54.98-47.49,14.05-92.45,3.63-100.41-23.27-7.95-26.91,24.1-60.09,71.61-74.14,25.85-7.65,50.95-8.04,69.73-2.49l53.32-119.68c-26.8-10.58-57.64-14.54-89.39-11.35-89.23,9.03-185.56,75.27-211.77,171.71l-40.09-144.57-105.88,10.76-121.61,248.87c.99-26.7-9.78-47.86-31.19-61.23l-5.02-3.14,4.59-3.75c21.06-17.2,33.76-38.67,36.74-62.08,3.54-27.51-2.25-50.76-16.74-67.24-16.78-19.08-44.78-29.17-80.96-29.17-7.02,0-14.42.39-21.98,1.15l-188.88,19.09-41.56,296.38-18.25-287.8-108.52,11.01-99.41,277.26-12.06-265.97-111.32,11.29-112.36,302.72-129.85,16.39-13.11,78.36,210.51-26.94,93.7-248.5,11.15,237.32,105.89-12.23,92.87-247.71,14.79,235.3,65.74-7.55-7.23,51.61,101.47-54.91,41.57-299.14,92.64-9.67c1.1-.11,2.22-.17,3.31-.17,8.18,0,15.45,3.16,20.46,8.9,5.18,5.93,7.36,14.12,6.15,23.03-2.78,20.78-21.64,35.06-38.27,36.86l-62.68,6.6,20.97,69.13,42.28-4.69c1.29-.14,2.58-.21,3.83-.21,8.61,0,16.44,3.31,21.5,9.07,5.13,5.86,7.21,13.74,6.01,22.79-2.8,21.02-21.73,35.57-38.43,37.49l-59.98,6.66-11.43,79.65,62.47-8.02c43.07-5.47,78.55-20.92,105.46-45.93v-.03s.33-.3.33-.3l-18.56,37.97,100.36-11.6,125.99-281.61,44.39,189.94-79.77,8.74-33.48,75.05,228.93-25.17-11.44-41.27c33.6,26.06,80.27,37.28,128.96,31.63,99.3-11.4,203.55-92.45,214.75-203.64,5.49-54.99-13.93-96.99-46.91-124.06ZM311.71,478.42l-41.71,242.98,85.29-9.38,93.5-247.86-137.08,14.26ZM1137.83,267.49c-3.36,8.83-7.46,17.56-12.21,26.03l-1.02,1.79-.31.47c-9.23,16.22-20.81,31.48-34.52,45.5l769.85-80.59,16.56-65.13-738.36,71.93ZM14.17,375.01L0,454.45l171.17-16.55-62.53,353.18,89.96,65.15,74.14-428.4,192.19-19.84,27.33-78.93L14.17,375.01ZM1032.3,7.55l-33.19,222.53c-3.94,27.96-30.2,52.86-58.5,55.51l-10.74,1.14c-4.88,9.26-10.21,18.16-15.84,26.47-13.59,20.3-29.46,38.58-47.19,54.4l12.91-1.35,47.47-4.82c11.18-1.15,22.47-3.36,33.52-6.56,49.45-14.35,92.56-47.29,115.31-88.12,0,0,.44-.74.53-.88,8.34-14.86,13.66-30.5,15.81-46.49L1122.31,0l-90.01,7.55ZM881.93,68.31c-22.1-25.46-54.07-39.48-90.04-39.48-3.88,0-7.87.16-11.85.48l-198.25,15.19-31.17,171.44,44.52-3.63-70.74,189.32,209.7-19.62c9.37-1.4,18.03-3.43,26.51-6.23,43.52-13.85,84.97-46.38,113.7-89.24.05-.07.09-.14.14-.21l.04-.11.32-.47c19.64-29.45,32.55-62.61,37.36-95.87,6.83-48.07-3.9-91.24-30.23-121.58ZM818.36,199.93l-.05.32c-7.35,49.79-42.24,94.24-83,105.71-.58.16-1.14.3-1.7.43-.48.12-.95.23-1.52.39-1.69.43-9.97,1.23-38.39,3.94-9.75.93-21.39,2.04-34.96,3.36l-6.73.64,38.02-101.76-30.38,1.92,19.31-106.19,71.15-4.27c1.92-.16,3.85-.24,5.73-.24,17.79,0,33.28,7.03,44.78,20.34,15.63,18.08,22.1,45.57,17.74,75.42Z",

    // Trazado vectorial del isotipo corto de DJ Timbao (Para tramado y patrones)
    LOGO_SHORT_PATH: "M123.86,633.52l-77.94,6.35,54.57-300.16,347.11-26.59c6.98-.56,13.95-.84,20.75-.84,62.97,0,118.96,24.55,157.65,69.14,46.09,53.1,64.88,128.7,52.91,212.86-8.41,58.23-31.03,116.28-65.41,167.84l-.55.82-.07.2c-.09.12-.17.24-.25.36-50.31,75.04-122.88,132-199.08,156.26-14.85,4.9-30.02,8.46-46.42,10.91L0,965l123.86-331.48ZM223.44,812.83l11.78-1.14c23.76-2.3,44.15-4.24,61.21-5.87,49.76-4.75,64.24-6.16,67.21-6.91,1-.27,1.83-.47,2.66-.67.98-.23,1.96-.47,2.99-.75,71.35-20.08,132.45-97.91,145.32-185.09l.08-.55c7.62-52.26-3.7-100.41-31.07-132.06-20.14-23.29-47.25-35.6-78.4-35.6-3.29,0-6.67.14-10.03.42l-124.58,7.47-33.8,185.93,53.2-3.36-66.58,178.18ZM622.18,903.05l83.13-8.45c19.58-2.01,39.33-5.87,58.69-11.47,86.58-25.11,162.06-82.79,201.89-154.29,0,0,.77-1.31.92-1.55,14.6-26.01,23.92-53.4,27.68-81.4l52.4-384.09-157.61,13.23-58.12,389.62c-6.89,48.95-52.87,92.55-102.41,97.19l-18.81,1.99c-8.55,16.21-17.89,31.79-27.75,46.34-23.8,35.54-51.57,67.55-82.61,95.24l22.6-2.36ZM141.17,116.74l-25.32,139.13,1023.87-82.39-72.38,566.22,157.52,114.08,92.71-697.92,238.87-17.68L1604.29,0,141.17,116.74Z"
};

// ========================
// Iconos SVG 
// ========================

export const ICONS = {
    instagram: `<svg viewBox="0 0 24 24" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 1.76-6.98 6.979-.058 1.28-.072 1.688-.072 4.948s.014 3.666.072 4.947c.2 5.222 2.623 6.78 6.98 6.98 1.28.058 1.689.072 4.947.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-1.762 6.979-6.98.059-1.28.073-1.687.073-4.947s-.014-3.667-.072-4.948c-.197-5.218-2.617-6.78-6.979-6.979-1.28-.058-1.689-.072-4.948-.072zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>`,
    facebook: `<svg viewBox="0 0 24 24" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M22.675 0h-21.35c-.732 0-1.325.593-1.325 1.325v21.351c0 .731.593 1.324 1.325 1.324h11.495v-9.294h-3.128v-3.622h3.128v-2.671c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.312h3.587l-.467 3.622h-3.12v9.293h6.116c.73 0 1.323-.593 1.323-1.325v-21.35c0-.732-.593-1.325-1.325-1.325z"/></svg>`,
    youtube: `<svg viewBox="0 0 24 24" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/></svg>`,
    telegram: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M11.944 0a12 12 0 0 0-12 12 12 12 0 0 0 12 12 12 12 0 0 0 12-12 12 12 0 0 0-12-12zm6.541 7.234-2.096 9.878c-.161.705-.58.88-1.182.525l-3.265-2.404-1.576 1.516c-.174.175-.322.323-.66.323l.235-3.327 6.06-5.474c.264-.234-.057-.365-.411-.128l-7.493 4.717-3.225-1.008c-.702-.218-.716-.702.146-1.042l12.597-4.851c.582-.218 1.09.13 1.27.275z"/></svg>`,
    whatsapp: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M12.031 0C5.385 0 0 5.385 0 12.031c0 2.128.552 4.195 1.6 6.035L.302 24l6.082-1.597C8.223 23.36 10.103 24 12.031 24 18.676 24 24 18.614 24 12.031S18.676 0 12.031 0zm6.155 17.273c-.266.75-1.536 1.458-2.128 1.52-.591.062-1.378.188-4.484-1.041-3.734-1.479-6.154-5.302-6.34-5.562-.187-.26-1.516-2.01-1.516-3.844 0-1.833.953-2.739 1.292-3.104.339-.364.735-.458.98-.458.244 0 .489 0 .697.01.218.01.51-.083.797.604.286.688.979 2.385 1.062 2.563.084.177.136.385.011.604-.125.219-.188.354-.375.573-.187.219-.395.458-.562.625-.188.187-.385.396-.167.771.219.375.979 1.614 1.833 2.375 1.104.98 2.313 1.281 2.688 1.458.375.177.594.156.813-.094.218-.25 1.083-1.26 1.364-1.698.281-.437.562-.364.906-.26 3.489.968 2.208 1.052 2.583 1.104.375.052 1.448.594 1.625 1.239.177.646.177 1.208.01 1.458z"/></svg>`,
    ytMusic: `<svg viewBox="0 0 24 24" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 19.166c-3.958 0-7.166-3.208-7.166-7.166S8.042 4.834 12 4.834s7.166 3.208 7.166 7.166-3.208 7.166-7.166 7.166zm-2.166-10.5v6.667L15.166 12l-5.332-3.334z"/></svg>`,
    spotify: `<svg viewBox="0 0 24 24" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.239.54-.959.72-1.56.3z"/></svg>`,
    audioCom: `<svg viewBox="0 0 1200 1200" class="w-6 h-6 md:w-7 md:h-7 fill-current"><path d="M892,88H308c-121.5,0-220,98.5-220,220v584c0,121.5,98.5,220,220,220h584c121.5,0,220-98.5,220-220V308c0-121.5-98.5-220-220-220ZM487.94,943.8c-114.84,0-207.94-93.1-207.94-207.94s93.1-207.94,207.94-207.94,207.94,93.1,207.94,207.94-93.1,207.94-207.94,207.94ZM917.82,943.8L471.95,256.01h255.93l191.94,687.79h-2Z"/></svg>`,
    djTimbaoLogo: `<svg viewBox="0 0 1876.19 856.22" class="w-full h-full fill-current"><path d="${ASSETS.LOGO_PATH}"/></svg>`,
    // Iconos de interfaz para Top 100 y Admin
    search: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M10 2a8 8 0 1 0 4.9 14.32l4.39 4.39 1.41-1.41-4.39-4.39A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/></svg>`,
    clock: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>`,
    check: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`,
    close: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`,
    lock: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 2-2 2 2 0 0 1-2 2zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0z"/></svg>`,
    play: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M8 5v14l11-7z"/></svg>`,
    trophy: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1a5 5 0 0 0 4.39 4.96A5.01 5.01 0 0 0 11 15.9V19H8v2h8v-2h-3v-3.1a5.01 5.01 0 0 0 3.61-2.94A5 5 0 0 0 21 8V7a2 2 0 0 0-2-2zM5 8V7h2v3.82A3 3 0 0 1 5 8zm14 0a3 3 0 0 1-2 2.82V7h2z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M3 6v18h18V6H3zm5 14c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm5 0c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm5 0c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm4-18v2H2V2h5.711c.9 0 1.631-1.099 1.631-2h5.315c0 .901.73 2 1.631 2H22z"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>`,
    spark: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M12 2 9.8 8.2 3.5 10.5l6.3 2.3L12 19l2.2-6.2 6.3-2.3-6.3-2.3z"/></svg>`,
    alert: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`,
    externalLink: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7zm-2 16H5V7h7V5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7h-2v7h-5z"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>`,
    share: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>`,
    download: `<svg viewBox="0 0 24 24" class="w-full h-full fill-current"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>`
};

// ========================
// WEB Dividers SVG
// ========================

export const DIVIDERS = {
    divDoodleDj: `
        <div class="absolute inset-0 w-full h-full opacity-[0.06] md:opacity-5 pointer-events-none mix-blend-screen bg-repeat bg-center bg-[length:1000px_auto] md:bg-[length:1920px_auto]" 
             style="background-image: url('${ASSETS.BG_DOODLE}'); -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 25%, black 75%, transparent 100%); mask-image: linear-gradient(to bottom, transparent 0%, black 25%, black 75%, transparent 100%);">
        </div>`,
    divEventosBg: `
        <div class="absolute inset-0 w-full h-full opacity-5 pointer-events-none mix-blend-screen bg-repeat bg-center bg-[length:1000px_auto] md:bg-[length:1920px_auto]" 
             style="background-image: url('${ASSETS.BG_WORLD_MAP}'); mask-image: linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%); -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%);">
        </div>
    `,
    divEventos: `
        <svg class="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
                <!-- Degradado que simula el reflejo metálico/barnizado sobre fondo negro -->
                <linearGradient id="uv-gloss" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#52525b" /> <!-- Brillo alto (zinc-600) -->
                    <stop offset="30%" stop-color="#18181b" /> <!-- Sombra oscura (zinc-900) -->
                    <stop offset="70%" stop-color="#27272a" /> <!-- Brillo medio (zinc-800) -->
                    <stop offset="100%" stop-color="#09090b" /> <!-- Base negra (zinc-950) -->
                </linearGradient>

                <!-- Patrón expansivo de 400x400px con múltiples logos rotados y escalados -->
                <pattern id="uv-pattern" width="400" height="400" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)">
                    <path d="${ASSETS.LOGO_SHORT_PATH}" transform="translate(20, 40) scale(0.08)" fill="url(#uv-gloss)"></path>
                    <path d="${ASSETS.LOGO_SHORT_PATH}" transform="translate(220, 120) scale(0.05) rotate(25)" fill="url(#uv-gloss)"></path>
                    <path d="${ASSETS.LOGO_SHORT_PATH}" transform="translate(80, 260) scale(0.06) rotate(-15)" fill="url(#uv-gloss)"></path>
                    <path d="${ASSETS.LOGO_SHORT_PATH}" transform="translate(280, 300) scale(0.07) rotate(10)" fill="url(#uv-gloss)"></path>
                </pattern>
            </defs>
            <!-- Lienzo que pinta toda la pantalla con el patrón -->
            <rect width="100%" height="100%" fill="url(#uv-pattern)"></rect>
        </svg>`,
    divEdiciones: `
        <svg viewBox="0 0 1876.19 856.22" class="w-[400vw] md:w-[180vw] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-zinc-600 opacity-10 fill-current pointer-events-none">
            <path d="${ASSETS.LOGO_PATH}"></path>
        </svg>`
};