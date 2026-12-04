/**
 * • Ruta: src/js/rankingApp.js
 * • Que es: Controlador Frontend del sistema de votación y resultados Top 100.
 * • Responsabilidades:
 *   1. Cargar el catálogo de canciones respetando privacidad de conteos antes del cierre UTC-4.
 *   2. Permitir escuchar cada canción desde su enlace original, gestionar boleta de 1 a 10 temas y proponer canciones faltantes.
 *   3. Validar identidad Google + Cloudflare Turnstile al votar y mostrar el pantallazo único de resultados parciales.
 */

import { ICONS } from './config/assets.js';
import { getTurnstileSiteKey } from './config/env.js';
import { generateShareCardBlob } from './components/ShareCard.js';

const FALLBACK_COVER = '/img/saoko_latino.png';

const GOOGLE_CLIENT_ID = '274539249936-hi50mbgmp0a20ldrp0thfvj96o8ulm93.apps.googleusercontent.com';
const RANKING_SLUG = 'top-100-2026';
const DRAFT_KEY = `djtimbao_draft_${RANKING_SLUG}`;

class RankingApp {
    constructor() {
        this.token = sessionStorage.getItem('djtimbao_jwt') || null;
        this.edition = null;
        this.userState = {
            authenticated: false,
            nombre: null,
            hasVoted: false,
            votedSongIds: [],
            proposalsUsed: 0,
            maxProposals: 3
        };
        this.songs = [];
        this.displaySongs = [];
        this.selectedIds = new Set();
        this.sortMode = 'alpha'; // 'alpha' | 'shuffle'
        this.onlyMyVotes = false;

        // Sincronización de reloj contra el servidor
        this.serverOffsetMs = 0;
        this.countdownInterval = null;

        // Turnstile y Google Sign-In
        this.gsiInitialized = false;
        this.turnstileWidgetId = null;
        this.turnstileToken = null;
        this.isSubmitting = false;

        // DOM principal
        this.editionTitle = document.getElementById('edition-title');
        this.editionSubtitle = document.getElementById('edition-subtitle');
        this.sessionBar = document.getElementById('session-bar');
        this.statusIcon = document.getElementById('status-icon');
        this.statusLabel = document.getElementById('status-label');
        this.statusDetail = document.getElementById('status-detail');
        this.countdownBox = document.getElementById('countdown-box');
        this.countdownText = document.getElementById('countdown-text');
        this.playlistsBar = document.getElementById('playlists-bar');
        this.linkPlaylistSpotify = document.getElementById('link-playlist-spotify');
        this.linkPlaylistYtmusic = document.getElementById('link-playlist-ytmusic');
        this.userNotice = document.getElementById('user-notice');
        this.votingRulesBox = document.getElementById('voting-rules-box');

        // Controles y listado
        this.searchInput = document.getElementById('search-input');
        this.songsCounter = document.getElementById('songs-counter');
        this.btnSortAlpha = document.getElementById('btn-sort-alpha');
        this.btnSortShuffle = document.getElementById('btn-sort-shuffle');
        this.btnFilterMyVotes = document.getElementById('btn-filter-my-votes');
        this.songsList = document.getElementById('songs-list');

        // Barra flotante de boleta
        this.ballotBar = document.getElementById('ballot-bar');
        this.ballotCount = document.getElementById('ballot-count');
        this.ballotCountText = document.getElementById('ballot-count-text');
        this.ballotMaxText = document.getElementById('ballot-max-text');
        this.btnClearSelection = document.getElementById('btn-clear-selection');
        this.btnOpenReview = document.getElementById('btn-open-review');

        // Modal de confirmación
        this.reviewModal = document.getElementById('review-modal');
        this.btnCloseReview = document.getElementById('btn-close-review');
        this.reviewSongsList = document.getElementById('review-songs-list');
        this.reviewAuthBox = document.getElementById('review-auth-box');
        this.modalGoogleBtn = document.getElementById('modal-google-btn');
        this.reviewTurnstileBox = document.getElementById('review-turnstile-box');
        this.turnstileContainer = document.getElementById('turnstile-container');
        this.reviewError = document.getElementById('review-error');
        this.btnSubmitVote = document.getElementById('btn-submit-vote');

        // Modal de login rápido
        this.loginModal = document.getElementById('login-modal');
        this.btnCloseLogin = document.getElementById('btn-close-login');
        this.quickGoogleBtn = document.getElementById('quick-google-btn');

        // Modal de pantallazo único
        this.snapshotModal = document.getElementById('snapshot-modal');
        this.snapshotMeta = document.getElementById('snapshot-meta');
        this.snapshotList = document.getElementById('snapshot-list');
        this.btnCloseSnapshot = document.getElementById('btn-close-snapshot');
        this.btnCloseSnapshotX = document.getElementById('btn-close-snapshot-x');

        // Modal y acceso de propuestas
        this.proposeCtaBar = document.getElementById('propose-cta-bar');
        this.btnOpenPropose = document.getElementById('btn-open-propose');
        this.proposeModal = document.getElementById('propose-modal');
        this.btnClosePropose = document.getElementById('btn-close-propose');
        this.proposeQuotaText = document.getElementById('propose-quota-text');
        this.proposeAuthBox = document.getElementById('propose-auth-box');
        this.proposeGoogleBtn = document.getElementById('propose-google-btn');
        this.proposeForm = document.getElementById('propose-form');
        this.tabProposeLink = document.getElementById('tab-propose-link');
        this.tabProposeManual = document.getElementById('tab-propose-manual');
        this.proposeModeLink = document.getElementById('propose-mode-link');
        this.proposeModeManual = document.getElementById('propose-mode-manual');
        this.proposeUrlInput = document.getElementById('propose-url');
        this.proposeTitleInput = document.getElementById('propose-title');
        this.proposeArtistInput = document.getElementById('propose-artist');
        this.btnSubmitPropose = document.getElementById('btn-submit-propose');
        this.proposeFeedback = document.getElementById('propose-feedback');
        this.proposeMode = 'link';
        this.isProposing = false;

        // Modal de compartir plantilla (1080x1440)
        this.shareModal = document.getElementById('share-modal');
        this.btnCloseShare = document.getElementById('btn-close-share');
        this.shareLoading = document.getElementById('share-loading');
        this.sharePreviewImg = document.getElementById('share-preview-img');
        this.shareError = document.getElementById('share-error');
        this.btnDownloadShare = document.getElementById('btn-download-share');
        this.btnNativeShare = document.getElementById('btn-native-share');
        this.shareBlob = null;
        this.shareBlobUrl = null;

        this.init();
    }

    init() {
        this.injectStaticIcons();
        this.loadDraft();
        this.bindEvents();
        this.waitForGoogleScript();
        this.fetchRanking();
    }

    injectStaticIcons() {
        const searchIcon = document.getElementById('search-icon');
        if (searchIcon) searchIcon.innerHTML = ICONS.search;

        if (this.btnCloseReview) this.btnCloseReview.innerHTML = ICONS.close;
        if (this.btnCloseLogin) this.btnCloseLogin.innerHTML = ICONS.close;
        if (this.btnCloseSnapshotX) this.btnCloseSnapshotX.innerHTML = ICONS.close;
        if (this.btnClosePropose) this.btnClosePropose.innerHTML = ICONS.close;
        if (this.btnCloseShare) this.btnCloseShare.innerHTML = ICONS.close;

        const plusIcon = document.getElementById('propose-plus-icon');
        if (plusIcon) plusIcon.innerHTML = ICONS.plus;

        const trophy = document.getElementById('snapshot-trophy-icon');
        if (trophy) trophy.innerHTML = ICONS.trophy;

        const dlIcon = document.getElementById('icon-download-share');
        if (dlIcon) dlIcon.innerHTML = ICONS.download;

        const shIcon = document.getElementById('icon-native-share');
        if (shIcon) shIcon.innerHTML = ICONS.share;

        const plSpotifyIcon = document.getElementById('icon-playlist-spotify');
        if (plSpotifyIcon) plSpotifyIcon.innerHTML = ICONS.spotify;

        const plYtMusicIcon = document.getElementById('icon-playlist-ytmusic');
        if (plYtMusicIcon) plYtMusicIcon.innerHTML = ICONS.ytMusic;
    }

    // ==========================================
    // UTILIDADES
    // ==========================================
    decodeHtmlEntities(str) {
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

    escapeHtml(str) {
        return this.decodeHtmlEntities(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    formatUtc4Date(isoUtc) {
        const ms = Date.parse(isoUtc);
        if (Number.isNaN(ms)) return '';
        const d = new Date(ms - 4 * 60 * 60 * 1000);
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} (UTC-4)`;
    }

    getPlatformIcon(platform) {
        if (platform === 'youtube') return ICONS.youtube;
        if (platform === 'ytmusic') return ICONS.ytMusic;
        if (platform === 'spotify') return ICONS.spotify;
        return ICONS.play;
    }

    getPlatformLabel(platform, url = '') {
        if (url && url.includes('/results?search_query=')) return 'Buscar en YouTube';
        if (platform === 'youtube') return 'YouTube';
        if (platform === 'ytmusic') return 'YT Music';
        if (platform === 'spotify') return 'Spotify';
        return 'Escuchar';
    }

    loadDraft() {
        try {
            const raw = localStorage.getItem(DRAFT_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                parsed.forEach(id => {
                    const num = Number(id);
                    if (Number.isInteger(num) && num > 0) this.selectedIds.add(num);
                });
            }
        } catch {
            this.selectedIds.clear();
        }
    }

    saveDraft() {
        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify([...this.selectedIds]));
        } catch {
            // Ignorar si el almacenamiento local está restringido
        }
    }

    clearDraft() {
        this.selectedIds.clear();
        try {
            localStorage.removeItem(DRAFT_KEY);
        } catch {
            // Ignorar
        }
    }

    canVoteNow() {
        return Boolean(this.edition && !this.edition.closed && !this.userState.hasVoted);
    }

    // ==========================================
    // GOOGLE IDENTITY SERVICES
    // ==========================================
    waitForGoogleScript() {
        let attempts = 0;
        const timer = setInterval(() => {
            attempts += 1;
            if (window.google?.accounts?.id) {
                clearInterval(timer);
                this.initGoogleAuth();
            } else if (attempts > 60) {
                clearInterval(timer);
            }
        }, 150);
    }

    saveAuthRedirectContext(modalName = '') {
        const returnPath = `${window.location.pathname}${window.location.search}`;
        try {
            sessionStorage.setItem('djtimbao_auth_return', returnPath);
            sessionStorage.setItem('djtimbao_auth_storage_key', 'djtimbao_jwt');
            if (modalName) {
                sessionStorage.setItem('djtimbao_auth_modal', modalName);
            } else {
                sessionStorage.removeItem('djtimbao_auth_modal');
            }
        } catch {
            // Ignorar si sessionStorage esta restringido
        }
        try {
            localStorage.setItem('djtimbao_auth_return', returnPath);
            localStorage.setItem('djtimbao_auth_storage_key', 'djtimbao_jwt');
            if (modalName) {
                localStorage.setItem('djtimbao_auth_modal', modalName);
            } else {
                localStorage.removeItem('djtimbao_auth_modal');
            }
        } catch {
            // Ignorar si localStorage esta restringido
        }
    }

    clearPendingAuthModal() {
        try { sessionStorage.removeItem('djtimbao_auth_modal'); } catch {}
        try { localStorage.removeItem('djtimbao_auth_modal'); } catch {}
    }

    consumePendingAuthModal() {
        let pending = '';
        try {
            pending = sessionStorage.getItem('djtimbao_auth_modal') || '';
            sessionStorage.removeItem('djtimbao_auth_modal');
        } catch {}
        try {
            if (!pending) pending = localStorage.getItem('djtimbao_auth_modal') || '';
            localStorage.removeItem('djtimbao_auth_modal');
        } catch {}
        return pending;
    }

    restorePendingAuthModal() {
        const pendingModal = this.consumePendingAuthModal();
        if (!pendingModal || !this.userState.authenticated) return;

        if (pendingModal === 'review' && this.canVoteNow() && this.selectedIds.size > 0) {
            this.openReviewModal();
        } else if (pendingModal === 'propose' && !this.edition?.closed) {
            this.openProposeModal();
        }
    }

    initGoogleAuth() {
        if (this.gsiInitialized || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            ux_mode: 'redirect',
            login_uri: `${window.location.origin}/api/auth/google-callback`,
            auto_select: false
        });
        this.gsiInitialized = true;
        this.renderGoogleButtons();
    }

    renderGoogleButtons() {
        if (!this.gsiInitialized || !window.google?.accounts?.id) return;
        const config = {
            type: 'standard',
            theme: 'filled_black',
            size: 'large',
            shape: 'pill',
            text: 'signin_with',
            width: 260
        };

        if (this.modalGoogleBtn && !this.modalGoogleBtn.hasChildNodes()) {
            window.google.accounts.id.renderButton(this.modalGoogleBtn, config);
        }
        if (this.quickGoogleBtn && !this.quickGoogleBtn.hasChildNodes()) {
            window.google.accounts.id.renderButton(this.quickGoogleBtn, config);
        }
        if (this.proposeGoogleBtn && !this.proposeGoogleBtn.hasChildNodes()) {
            window.google.accounts.id.renderButton(this.proposeGoogleBtn, config);
        }
    }

    logout() {
        this.token = null;
        sessionStorage.removeItem('djtimbao_jwt');
        this.onlyMyVotes = false;
        this.resetTurnstile();
        this.fetchRanking();
    }

    // ==========================================
    // TURNSTILE (RENDERIZADO EXPLICITO)
    // ==========================================
    mountTurnstile() {
        this.turnstileToken = null;
        this.updateSubmitButtonState();

        const renderNow = () => {
            if (!window.turnstile) return false;
            if (this.turnstileWidgetId !== null) {
                window.turnstile.reset(this.turnstileWidgetId);
                return true;
            }
            this.turnstileContainer.innerHTML = '';
            this.turnstileWidgetId = window.turnstile.render(this.turnstileContainer, {
                sitekey: getTurnstileSiteKey(),
                theme: 'dark',
                callback: (token) => {
                    this.turnstileToken = token;
                    this.hideReviewError();
                    this.updateSubmitButtonState();
                },
                'expired-callback': () => {
                    this.turnstileToken = null;
                    this.updateSubmitButtonState();
                },
                'error-callback': () => {
                    this.turnstileToken = null;
                    this.updateSubmitButtonState();
                    this.showReviewError('No se pudo cargar la verificación de seguridad. Intenta nuevamente.');
                }
            });
            return true;
        };

        if (renderNow()) return;

        let tries = 0;
        const waitTimer = setInterval(() => {
            tries += 1;
            if (renderNow() || tries > 40) {
                clearInterval(waitTimer);
            }
        }, 150);
    }

    resetTurnstile() {
        this.turnstileToken = null;
        if (window.turnstile && this.turnstileWidgetId !== null) {
            try {
                window.turnstile.reset(this.turnstileWidgetId);
            } catch {
                // Ignorar
            }
        }
        this.updateSubmitButtonState();
    }

    // ==========================================
    // EVENTOS DE INTERFAZ
    // ==========================================
    bindEvents() {
        this.searchInput.addEventListener('input', () => this.renderSongs());

        this.btnSortAlpha.addEventListener('click', () => {
            this.sortMode = 'alpha';
            this.onlyMyVotes = false;
            this.prepareDisplayOrder();
            this.updateViewButtons();
            this.renderSongs();
        });

        this.btnSortShuffle.addEventListener('click', () => {
            this.sortMode = 'shuffle';
            this.onlyMyVotes = false;
            this.prepareDisplayOrder();
            this.updateViewButtons();
            this.renderSongs();
        });

        this.btnFilterMyVotes.addEventListener('click', () => {
            this.onlyMyVotes = !this.onlyMyVotes;
            this.updateViewButtons();
            this.renderSongs();
        });

        this.btnClearSelection.addEventListener('click', () => {
            this.clearDraft();
            this.updateBallotBar();
            this.renderSongs();
        });

        this.btnOpenReview.addEventListener('click', () => this.openReviewModal());
        this.btnCloseReview.addEventListener('click', () => this.closeReviewModal());
        this.reviewModal.addEventListener('click', (e) => {
            if (e.target === this.reviewModal) this.closeReviewModal();
        });

        this.btnCloseLogin.addEventListener('click', () => this.closeLoginModal());
        this.loginModal.addEventListener('click', (e) => {
            if (e.target === this.loginModal) this.closeLoginModal();
        });

        this.btnSubmitVote.addEventListener('click', () => this.submitVote());

        this.btnCloseSnapshot.addEventListener('click', () => this.closeSnapshotModal());
        this.btnCloseSnapshotX.addEventListener('click', () => this.closeSnapshotModal());

        this.btnOpenPropose.addEventListener('click', () => this.openProposeModal());
        this.btnClosePropose.addEventListener('click', () => this.closeProposeModal());
        this.proposeModal.addEventListener('click', (e) => {
            if (e.target === this.proposeModal) this.closeProposeModal();
        });
        this.tabProposeLink.addEventListener('click', () => this.setProposeMode('link'));
        this.tabProposeManual.addEventListener('click', () => this.setProposeMode('manual'));

        this.proposeForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.submitProposal();
        });

        this.btnCloseShare.addEventListener('click', () => this.closeShareModal());
        this.shareModal.addEventListener('click', (e) => {
            if (e.target === this.shareModal) this.closeShareModal();
        });
        this.btnDownloadShare.addEventListener('click', () => this.downloadShareImage());
        this.btnNativeShare.addEventListener('click', () => this.nativeShareImage());
    }

    // ==========================================
    // API: CARGA DE DATOS
    // ==========================================
    async fetchRanking() {
        try {
            this.songsList.innerHTML = '<p class="text-xs text-[#e3bb3e] animate-pulse text-center py-8">Cargando canciones del Top 100...</p>';

            const headers = {};
            if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

            const res = await fetch(`/api/ranking?slug=${encodeURIComponent(RANKING_SLUG)}`, { headers });

            // Si el token guardado expiró, limpiamos sesión y reintentamos en modo público
            if (res.status === 401 && this.token) {
                this.token = null;
                sessionStorage.removeItem('djtimbao_jwt');
                return this.fetchRanking();
            }

            const data = await res.json();
            if (!res.ok || !data.success) {
                this.songsList.innerHTML = `<p class="text-xs text-red-400 text-center py-8">${this.escapeHtml(data.error || 'No se pudo cargar el ranking.')}</p>`;
                return;
            }

            this.edition = data.edition;
            this.userState = {
                authenticated: false,
                nombre: null,
                hasVoted: false,
                votedSongIds: [],
                proposalsUsed: 0,
                maxProposals: 3,
                ...(data.userState || {})
            };
            this.totalParticipantes = data.totalParticipantes;
            this.songs = data.songs || [];

            if (data.serverNowUtc) {
                this.serverOffsetMs = Date.parse(data.serverNowUtc) - Date.now();
            }

            // Limpiar del borrador cualquier ID que ya no exista o si ya votó / cerró
            const validIds = new Set(this.songs.map(s => s.id));
            for (const id of [...this.selectedIds]) {
                if (!validIds.has(id)) this.selectedIds.delete(id);
            }
            if (this.userState.hasVoted || this.edition.closed) {
                this.clearDraft();
            } else {
                const maxVotos = this.edition.max_votos || 10;
                if (this.selectedIds.size > maxVotos) {
                    this.selectedIds = new Set([...this.selectedIds].slice(0, maxVotos));
                }
                this.saveDraft();
            }

            this.renderHeaderAndStatus();
            this.prepareDisplayOrder();
            this.updateViewButtons();
            this.renderSongs();
            this.updateBallotBar();
            this.startCountdown();
            this.restorePendingAuthModal();
        } catch (error) {
            console.error('Error cargando ranking:', error);
            this.songsList.innerHTML = '<p class="text-xs text-red-400 text-center py-8">Error de conexión. Intenta recargar la página.</p>';
        }
    }

    // ==========================================
    // CABECERA, RELOJ UTC-4 Y ESTADOS
    // ==========================================
    renderHeaderAndStatus() {
        const maxVotos = this.edition.max_votos || 10;
        this.editionTitle.textContent = this.edition.titulo || 'Top 100 - 2026';
        this.ballotMaxText.textContent = String(maxVotos);

        // Barra de sesión
        if (this.userState.authenticated) {
            this.sessionBar.innerHTML = `
                <span class="text-zinc-400">Sesión: <strong class="text-zinc-200">${this.escapeHtml(this.userState.nombre || 'Usuario')}</strong></span>
                <span class="text-zinc-700">|</span>
                <button type="button" id="btn-logout-inline" class="text-zinc-400 hover:text-red-400 font-semibold transition-colors">Salir</button>
            `;
            document.getElementById('btn-logout-inline')?.addEventListener('click', () => this.logout());
        } else {
            this.sessionBar.innerHTML = `
                <button type="button" id="btn-open-login-inline" class="text-zinc-400 hover:text-[#e3bb3e] underline underline-offset-4 transition-colors">
                    ¿Ya votaste? Inicia sesión para ver tus elecciones
                </button>
            `;
            document.getElementById('btn-open-login-inline')?.addEventListener('click', () => this.openLoginModal());
        }

        // Banner principal según estado cerrado vs abierto
        if (this.edition.closed) {
            this.editionSubtitle.textContent = 'Votación finalizada. Resultados oficiales ordenados por votos.';
            this.statusIcon.innerHTML = ICONS.trophy;
            this.statusLabel.textContent = 'Resultados oficiales';
            this.statusDetail.textContent = `Cierre: ${this.formatUtc4Date(this.edition.fecha_cierre_utc)} · ${this.totalParticipantes ?? 0} votantes`;
            this.countdownBox.classList.add('hidden');
            this.proposeCtaBar.classList.add('hidden');
            this.votingRulesBox.classList.add('hidden');
        } else {
            this.editionSubtitle.textContent = `Elige entre 1 y ${maxVotos} canciones favoritas. Toca cualquier tema para escucharlo antes de votar.`;
            this.statusIcon.innerHTML = ICONS.clock;
            this.statusLabel.textContent = 'Votación abierta';
            this.statusDetail.textContent = `Cierra el ${this.formatUtc4Date(this.edition.fecha_cierre_utc)}`;
            this.countdownBox.classList.remove('hidden');
            this.proposeCtaBar.classList.remove('hidden');
            this.votingRulesBox.classList.remove('hidden');
        }

        // Enlaces configurables a playlists completas (Spotify / YouTube Music)
        const spotifyPlaylist = this.edition.playlist_spotify_url || '';
        const ytmusicPlaylist = this.edition.playlist_ytmusic_url || '';

        if (spotifyPlaylist) {
            this.linkPlaylistSpotify.href = spotifyPlaylist;
            this.linkPlaylistSpotify.classList.remove('hidden');
        } else {
            this.linkPlaylistSpotify.href = '#';
            this.linkPlaylistSpotify.classList.add('hidden');
        }

        if (ytmusicPlaylist) {
            this.linkPlaylistYtmusic.href = ytmusicPlaylist;
            this.linkPlaylistYtmusic.classList.remove('hidden');
        } else {
            this.linkPlaylistYtmusic.href = '#';
            this.linkPlaylistYtmusic.classList.add('hidden');
        }

        if (spotifyPlaylist || ytmusicPlaylist) {
            this.playlistsBar.classList.remove('hidden');
        } else {
            this.playlistsBar.classList.add('hidden');
        }

        // Aviso si el usuario ya votó (incluye acceso directo a Compartir)
        if (this.userState.hasVoted) {
            this.userNotice.classList.remove('hidden');
            this.userNotice.className = 'mt-4 rounded-xl border border-[#e3bb3e]/40 bg-[#e3bb3e]/10 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-zinc-200';
            this.userNotice.innerHTML = `
                <div class="flex items-start gap-3">
                    <span class="w-4 h-4 text-[#e3bb3e] shrink-0 mt-0.5">${ICONS.lock}</span>
                    <div>
                        <p class="font-bold text-[#e3bb3e] uppercase tracking-wider text-[10px]">Voto registrado</p>
                        <p class="mt-0.5 text-zinc-300">${this.edition.closed
                            ? 'Tus elecciones están resaltadas en el ranking oficial.'
                            : 'Tu voto definitivo ya fue guardado. Los resultados oficiales se revelarán automáticamente al cerrar la votación.'
                        }</p>
                    </div>
                </div>
                <button type="button" id="btn-share-notice" class="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e3bb3e] hover:bg-yellow-400 text-black font-black uppercase text-[10px] tracking-wider active:scale-95 transition-all">
                    <span class="w-3.5 h-3.5 inline-block">${ICONS.share}</span>
                    <span>Compartir</span>
                </button>
            `;
            document.getElementById('btn-share-notice')?.addEventListener('click', () => this.openShareModal());
        } else {
            this.userNotice.classList.add('hidden');
        }
    }

    startCountdown() {
        if (this.countdownInterval) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
        }
        if (!this.edition || this.edition.closed) return;

        const targetMs = Date.parse(this.edition.fecha_cierre_utc);
        if (Number.isNaN(targetMs)) return;

        const tick = () => {
            const nowServerMs = Date.now() + this.serverOffsetMs;
            const diff = targetMs - nowServerMs;

            if (diff <= 0) {
                this.countdownText.textContent = '00d 00h 00m 00s';
                clearInterval(this.countdownInterval);
                this.countdownInterval = null;
                this.closeReviewModal();
                this.fetchRanking();
                return;
            }

            const days = Math.floor(diff / 86400000);
            const hours = Math.floor((diff % 86400000) / 3600000);
            const mins = Math.floor((diff % 3600000) / 60000);
            const secs = Math.floor((diff % 60000) / 1000);
            const pad = (n) => String(n).padStart(2, '0');

            this.countdownText.textContent = `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
        };

        tick();
        this.countdownInterval = setInterval(tick, 1000);
    }

    // ==========================================
    // ORDENAMIENTO Y RENDERIZADO DE CANCIONES
    // ==========================================
    prepareDisplayOrder() {
        if (this.edition?.closed) {
            // En resultados oficiales siempre manda el orden por votos del servidor
            this.displaySongs = [...this.songs];
            return;
        }

        if (this.sortMode === 'shuffle') {
            const copy = [...this.songs];
            for (let i = copy.length - 1; i > 0; i -= 1) {
                const j = Math.floor(Math.random() * (i + 1));
                [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            this.displaySongs = copy;
        } else {
            this.displaySongs = [...this.songs].sort((a, b) =>
                (a.titulo || '').localeCompare(b.titulo || '', 'es', { sensitivity: 'base' })
            );
        }
    }

    updateViewButtons() {
        const isClosed = Boolean(this.edition?.closed);

        // Ocultar A-Z / Aleatorio cuando el ranking ya cerró (orden oficial por votos)
        this.btnSortAlpha.classList.toggle('hidden', isClosed);
        this.btnSortShuffle.classList.toggle('hidden', isClosed);

        if (!isClosed) {
            const activeClass = 'px-2.5 py-1.5 rounded-lg font-bold uppercase tracking-wider text-[10px] bg-zinc-800 text-white transition-colors';
            const inactiveClass = 'px-2.5 py-1.5 rounded-lg font-bold uppercase tracking-wider text-[10px] bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-200 transition-colors';
            this.btnSortAlpha.className = (!this.onlyMyVotes && this.sortMode === 'alpha') ? activeClass : inactiveClass;
            this.btnSortShuffle.className = (!this.onlyMyVotes && this.sortMode === 'shuffle') ? activeClass : inactiveClass;
        }

        if (this.userState.hasVoted) {
            this.btnFilterMyVotes.classList.remove('hidden');
            this.btnFilterMyVotes.className = this.onlyMyVotes
                ? 'px-2.5 py-1.5 rounded-lg font-bold uppercase tracking-wider text-[10px] bg-[#e3bb3e] text-black transition-colors'
                : 'px-2.5 py-1.5 rounded-lg font-bold uppercase tracking-wider text-[10px] bg-zinc-900 text-[#e3bb3e] border border-[#e3bb3e]/40 hover:bg-[#e3bb3e]/10 transition-colors';
        } else {
            this.btnFilterMyVotes.classList.add('hidden');
        }
    }

    renderSecondaryPlatformLinks(song) {
        const items = [];
        if (song.url_youtube && song.url_youtube !== song.url_principal) {
            items.push({ url: song.url_youtube, icon: ICONS.youtube, label: 'Escuchar en YouTube' });
        }
        if (song.url_ytmusic && song.url_ytmusic !== song.url_principal) {
            items.push({ url: song.url_ytmusic, icon: ICONS.ytMusic, label: 'Escuchar en YouTube Music' });
        }
        if (song.url_spotify && song.url_spotify !== song.url_principal) {
            items.push({ url: song.url_spotify, icon: ICONS.spotify, label: 'Escuchar en Spotify' });
        }

        if (items.length === 0) return '';

        return `
            <div class="flex items-center gap-1.5 mt-1">
                ${items.map(item => `
                    <a href="${this.escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${item.label}" title="${item.label}" class="w-4 h-4 text-zinc-500 hover:text-[#e3bb3e] transition-colors inline-block [&>svg]:w-full [&>svg]:h-full">
                        ${item.icon}
                    </a>
                `).join('')}
            </div>
        `;
    }

    getOrderedVotedSongs() {
        const songMap = new Map(this.songs.map(s => [s.id, s]));
        return (this.userState.votedSongIds || [])
            .map(id => songMap.get(id))
            .filter(Boolean);
    }

    renderSongs() {
        const query = (this.searchInput.value || '').trim().toLowerCase();
        const votedIds = this.userState.votedSongIds || [];
        const votedSet = new Set(votedIds);
        const selectionOrder = [...this.selectedIds];
        const maxVotos = this.edition?.max_votos || 10;
        const limitReached = this.selectedIds.size >= maxVotos;
        const votingOpen = this.canVoteNow();
        const isClosed = Boolean(this.edition?.closed);

        // En "Mis votos" respetamos el orden exacto de clic (#1 al #10)
        let list = this.onlyMyVotes ? this.getOrderedVotedSongs() : this.displaySongs;
        if (query) {
            list = list.filter(s =>
                (s.titulo || '').toLowerCase().includes(query) ||
                (s.artista || '').toLowerCase().includes(query)
            );
        }

        this.songsCounter.textContent = this.onlyMyVotes
            ? `Tus ${list.length} canciones votadas (orden de elección)`
            : list.length === this.songs.length
                ? `${this.songs.length} canciones`
                : `Mostrando ${list.length} de ${this.songs.length}`;

        this.songsList.innerHTML = '';

        // Cabecera con botón Compartir dentro de la pestaña "Mis votos"
        if (this.onlyMyVotes && this.userState.hasVoted) {
            const shareHeader = document.createElement('li');
            shareHeader.className = 'flex items-center justify-between gap-3 bg-zinc-900 border border-[#e3bb3e]/40 rounded-xl p-3 mb-1';
            shareHeader.innerHTML = `
                <div class="min-w-0">
                    <p class="text-xs font-black text-white uppercase tracking-wider">Tu selección (#1 al #${votedIds.length})</p>
                    <p class="text-[10px] text-zinc-400 mt-0.5">Descarga tu plantilla para Instagram o WhatsApp</p>
                </div>
                <button type="button" id="btn-share-my-votes" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#e3bb3e] hover:bg-yellow-400 text-black font-black uppercase text-[10px] tracking-wider active:scale-95 transition-all">
                    <span class="w-3.5 h-3.5 inline-block">${ICONS.share}</span>
                    <span>Compartir</span>
                </button>
            `;
            shareHeader.querySelector('#btn-share-my-votes')?.addEventListener('click', () => this.openShareModal());
            this.songsList.appendChild(shareHeader);
        }

        if (this.songs.length === 0) {
            this.songsList.innerHTML = '<p class="text-xs text-zinc-500 text-center py-10">Aún no hay canciones cargadas en esta edición.</p>';
            return;
        }

        if (list.length === 0) {
            if (!isClosed && !this.onlyMyVotes) {
                this.songsList.innerHTML = `
                    <li class="flex flex-col items-center gap-3 py-10 text-center">
                        <p class="text-xs text-zinc-400">No encontramos esa canción en la lista actual.</p>
                        <button type="button" id="btn-propose-empty" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#e3bb3e] hover:bg-yellow-400 text-black text-xs font-black uppercase tracking-wider transition-all active:scale-95">
                            <span class="w-4 h-4 inline-block">${ICONS.plus}</span>
                            <span>Proponer esta canción</span>
                        </button>
                    </li>
                `;
                document.getElementById('btn-propose-empty')?.addEventListener('click', () => this.openProposeModal());
            } else {
                const emptyMsg = document.createElement('p');
                emptyMsg.className = 'text-xs text-zinc-500 text-center py-10';
                emptyMsg.textContent = 'No se encontraron canciones con ese filtro.';
                this.songsList.appendChild(emptyMsg);
            }
            return;
        }

        const topVotes = isClosed && this.songs.length > 0 ? Math.max(1, this.songs[0].votos_count || 1) : 1;
        const fragment = document.createDocumentFragment();

        list.forEach((song) => {
            const isSelected = this.selectedIds.has(song.id);
            const isUserVoted = votedSet.has(song.id);
            const selectedRank = isSelected ? selectionOrder.indexOf(song.id) + 1 : 0;
            const votedRank = isUserVoted ? votedIds.indexOf(song.id) + 1 : 0;

            const li = document.createElement('li');
            li.className = `relative flex items-center gap-3 p-2.5 sm:p-3 rounded-xl border transition-all ${
                isSelected || isUserVoted
                    ? 'bg-zinc-900 border-[#e3bb3e]/70 shadow-[0_0_20px_rgba(227,187,62,0.08)]'
                    : 'bg-zinc-900/60 border-zinc-800/80 hover:border-zinc-700'
            }`;

            // Columna de posición (en "Mis votos" muestra el orden de elección; al cierre muestra el puesto oficial)
            let rankHtml = '';
            if (this.onlyMyVotes && votedRank > 0) {
                rankHtml = `<span class="w-7 text-center font-black shrink-0 tabular-nums text-[#e3bb3e] text-xs">#${votedRank}</span>`;
            } else if (isClosed) {
                const posColor = song.posicion === 1
                    ? 'text-[#e3bb3e] text-base'
                    : song.posicion <= 3
                        ? 'text-white text-sm'
                        : 'text-zinc-500 text-xs';
                rankHtml = `<span class="w-7 text-center font-black shrink-0 tabular-nums ${posColor}">#${song.posicion}</span>`;
            }

            // Bloque derecho: botón votar con número de orden / insignia votada / conteo final
            let rightActionHtml = '';
            if (isClosed) {
                const pct = Math.round(((song.votos_count || 0) / topVotes) * 100);
                rightActionHtml = `
                    <div class="shrink-0 text-right min-w-[72px]">
                        <p class="text-xs sm:text-sm font-black text-[#e3bb3e] tabular-nums">${song.votos_count || 0}</p>
                        <p class="text-[9px] font-bold uppercase tracking-wider text-zinc-500">votos</p>
                        <div class="w-16 h-1 bg-zinc-800 rounded-full overflow-hidden mt-1 ml-auto">
                            <div class="h-full bg-[#e3bb3e]" style="width: ${pct}%"></div>
                        </div>
                    </div>
                `;
            } else if (votingOpen) {
                const btnDisabled = !isSelected && limitReached;
                rightActionHtml = `
                    <button type="button" data-song-id="${song.id}" ${btnDisabled ? 'disabled' : ''} class="btn-toggle-vote shrink-0 h-10 px-3 sm:px-3.5 rounded-xl font-black uppercase text-[10px] tracking-wider flex items-center gap-1.5 transition-all active:scale-95 ${
                        isSelected
                            ? 'bg-[#e3bb3e] text-black'
                            : btnDisabled
                                ? 'bg-zinc-950 text-zinc-700 border border-zinc-800/70'
                                : 'bg-zinc-950 text-zinc-200 border border-zinc-700 hover:border-[#e3bb3e] hover:text-[#e3bb3e]'
                    }">
                        ${isSelected
                            ? `<span class="w-3.5 h-3.5 inline-block">${ICONS.check}</span><span>#${selectedRank}</span>`
                            : '<span>Votar</span>'
                        }
                    </button>
                `;
            } else if (isUserVoted) {
                rightActionHtml = `
                    <span class="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#e3bb3e]/15 border border-[#e3bb3e]/40 text-[#e3bb3e] text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <span class="w-3 h-3 inline-block">${ICONS.check}</span>
                        <span>#${votedRank}</span>
                    </span>
                `;
            }

            const votedPillClosed = isClosed && isUserVoted
                ? `<span class="px-1.5 py-0.5 rounded bg-[#e3bb3e]/15 text-[#e3bb3e] text-[9px] font-black uppercase tracking-wider">Tu #${votedRank}</span>`
                : '';

            const platformLabel = this.getPlatformLabel(song.plataforma_principal, song.url_principal);

            // Clic en carátula o título/artista abre el enlace original desde donde se tomó la metadata
            li.innerHTML = `
                ${rankHtml}
                <a href="${this.escapeHtml(song.url_principal)}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-3 flex-1 min-w-0 group" title="${platformLabel}">
                    <div class="relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden bg-black shrink-0 border border-zinc-800">
                        <img src="${this.escapeHtml(song.miniatura || FALLBACK_COVER)}" alt="${this.escapeHtml(song.titulo)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                        <div class="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <span class="w-5 h-5 text-[#e3bb3e]">${ICONS.play}</span>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0">
                        <h3 class="text-xs sm:text-sm font-bold text-white group-hover:text-[#e3bb3e] transition-colors truncate">${this.escapeHtml(song.titulo)}</h3>
                        <p class="text-[11px] text-zinc-400 truncate mt-0.5">${this.escapeHtml(song.artista)}</p>
                        <div class="flex items-center gap-2 mt-1">
                            <span class="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-zinc-500 group-hover:text-zinc-300 transition-colors">
                                <span class="w-3 h-3 inline-block [&>svg]:w-full [&>svg]:h-full">${this.getPlatformIcon(song.plataforma_principal)}</span>
                                <span>${platformLabel}</span>
                            </span>
                            ${votedPillClosed}
                        </div>
                    </div>
                </a>
                <div class="flex flex-col items-end gap-1 shrink-0">
                    ${rightActionHtml}
                    ${this.renderSecondaryPlatformLinks(song)}
                </div>
            `;

            const voteBtn = li.querySelector('.btn-toggle-vote');
            if (voteBtn) {
                voteBtn.addEventListener('click', () => this.toggleSongSelection(song.id));
            }

            fragment.appendChild(li);
        });

        this.songsList.appendChild(fragment);
    }

    // ==========================================
    // SELECCION DE BOLETA (1 A 10)
    // ==========================================
    toggleSongSelection(songId) {
        if (!this.canVoteNow()) return;
        const maxVotos = this.edition?.max_votos || 10;

        if (this.selectedIds.has(songId)) {
            this.selectedIds.delete(songId);
        } else {
            if (this.selectedIds.size >= maxVotos) return;
            this.selectedIds.add(songId);
        }

        this.saveDraft();
        this.updateBallotBar();
        this.renderSongs();
    }

    updateBallotBar() {
        const count = this.selectedIds.size;
        this.ballotCount.textContent = String(count);
        this.ballotCountText.textContent = String(count);

        const shouldShow = this.canVoteNow() && count > 0;
        if (shouldShow) {
            this.ballotBar.classList.remove('translate-y-full', 'opacity-0', 'pointer-events-none');
            this.ballotBar.classList.add('translate-y-0', 'opacity-100', 'pointer-events-auto');
        } else {
            this.ballotBar.classList.add('translate-y-full', 'opacity-0', 'pointer-events-none');
            this.ballotBar.classList.remove('translate-y-0', 'opacity-100', 'pointer-events-auto');
        }
    }

    // ==========================================
    // MODAL DE CONFIRMACION Y ENVIO DE VOTO
    // ==========================================
    openReviewModal() {
        if (!this.canVoteNow() || this.selectedIds.size === 0) return;

        this.hideReviewError();
        this.renderReviewList();
        this.reviewModal.classList.remove('hidden');
        this.reviewModal.classList.add('flex');
        document.body.classList.add('overflow-hidden');

        this.updateReviewModalAuthState();
    }

    closeReviewModal() {
        this.reviewModal.classList.add('hidden');
        this.reviewModal.classList.remove('flex');
        document.body.classList.remove('overflow-hidden');
        this.hideReviewError();
        this.clearPendingAuthModal();
    }

    openLoginModal() {
        this.saveAuthRedirectContext('login');
        this.loginModal.classList.remove('hidden');
        this.loginModal.classList.add('flex');
        this.renderGoogleButtons();
    }

    closeLoginModal() {
        this.loginModal.classList.add('hidden');
        this.loginModal.classList.remove('flex');
        this.clearPendingAuthModal();
    }

    renderReviewList() {
        const songMap = new Map(this.songs.map(s => [s.id, s]));
        this.reviewSongsList.innerHTML = '';

        [...this.selectedIds].forEach((id, idx) => {
            const song = songMap.get(id);
            if (!song) return;

            const li = document.createElement('li');
            li.className = 'flex items-center gap-3 bg-zinc-950 border border-zinc-800 p-2.5 rounded-xl';
            li.innerHTML = `
                <span class="text-[11px] font-black text-[#e3bb3e] w-5 text-center shrink-0">${idx + 1}.</span>
                <img src="${this.escapeHtml(song.miniatura || FALLBACK_COVER)}" alt="Cover" class="w-10 h-10 rounded object-cover bg-black shrink-0">
                <div class="flex-1 min-w-0">
                    <p class="text-xs font-bold text-white truncate">${this.escapeHtml(song.titulo)}</p>
                    <p class="text-[10px] text-zinc-400 truncate">${this.escapeHtml(song.artista)}</p>
                </div>
                <button type="button" data-remove-id="${song.id}" class="btn-remove-review w-7 h-7 rounded-lg bg-zinc-900 text-zinc-500 hover:text-red-400 flex items-center justify-center p-1.5 shrink-0 transition-colors" aria-label="Quitar canción">
                    ${ICONS.close}
                </button>
            `;

            li.querySelector('.btn-remove-review').addEventListener('click', () => {
                this.selectedIds.delete(song.id);
                this.saveDraft();
                this.updateBallotBar();
                this.renderSongs();
                if (this.selectedIds.size === 0) {
                    this.closeReviewModal();
                } else {
                    this.renderReviewList();
                    this.updateSubmitButtonState();
                }
            });

            this.reviewSongsList.appendChild(li);
        });
    }

    updateReviewModalAuthState() {
        if (this.token && this.userState.authenticated) {
            this.reviewAuthBox.classList.add('hidden');
            this.reviewTurnstileBox.classList.remove('hidden');
            this.mountTurnstile();
        } else {
            this.saveAuthRedirectContext('review');
            this.reviewAuthBox.classList.remove('hidden');
            this.reviewTurnstileBox.classList.add('hidden');
            this.renderGoogleButtons();
        }
        this.updateSubmitButtonState();
    }

    updateSubmitButtonState() {
        const ready = !this.isSubmitting
            && Boolean(this.token && this.userState.authenticated)
            && Boolean(this.turnstileToken)
            && this.selectedIds.size >= 1;

        this.btnSubmitVote.disabled = !ready;
        this.btnSubmitVote.textContent = this.isSubmitting
            ? 'Registrando voto...'
            : `Enviar voto final (${this.selectedIds.size})`;
    }

    showReviewError(msg) {
        this.reviewError.textContent = msg;
        this.reviewError.classList.remove('hidden');
    }

    hideReviewError() {
        this.reviewError.textContent = '';
        this.reviewError.classList.add('hidden');
    }

    async submitVote() {
        if (this.isSubmitting || !this.token || !this.turnstileToken || this.selectedIds.size < 1) return;

        this.isSubmitting = true;
        this.hideReviewError();
        this.updateSubmitButtonState();

        try {
            const res = await fetch('/api/ranking', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({
                    action: 'vote',
                    slug: RANKING_SLUG,
                    songIds: [...this.selectedIds],
                    turnstileToken: this.turnstileToken
                })
            });

            const data = await res.json();

            if (res.status === 401) {
                this.token = null;
                sessionStorage.removeItem('djtimbao_jwt');
                this.userState.authenticated = false;
                this.showReviewError('Tu sesión expiró. Inicia sesión nuevamente con Google.');
                this.updateReviewModalAuthState();
                return;
            }

            if (!res.ok || !data.success) {
                this.showReviewError(data.error || 'No se pudo registrar tu voto.');
                this.resetTurnstile();
                if (res.status === 409 || res.status === 403) {
                    await this.fetchRanking();
                }
                return;
            }

            // Voto confirmado: limpiar borrador, actualizar estado y abrir pantallazo único
            this.clearDraft();
            this.userState.hasVoted = true;
            this.userState.votedSongIds = data.votedSongIds || [];

            this.closeReviewModal();
            this.renderHeaderAndStatus();
            this.updateViewButtons();
            this.renderSongs();
            this.updateBallotBar();

            this.openSnapshotModal(data.snapshot || [], data.totalParticipantes || 1);
        } catch (error) {
            console.error('Error enviando voto:', error);
            this.showReviewError('Error de conexión al enviar tu voto. Intenta nuevamente.');
            this.resetTurnstile();
        } finally {
            this.isSubmitting = false;
            this.updateSubmitButtonState();
        }
    }

    // ==========================================
    // MODAL DE PANTALLAZO UNICO (POST-VOTO)
    // ==========================================
    openSnapshotModal(snapshot, totalParticipantes) {
        this.snapshotMeta.textContent = `Resultados parciales al instante · ${totalParticipantes} votantes`;
        this.snapshotList.innerHTML = '';

        const maxVotes = snapshot.length > 0 ? Math.max(1, snapshot[0].votos_count || 1) : 1;
        const fragment = document.createDocumentFragment();

        snapshot.forEach(song => {
            const pct = Math.round(((song.votos_count || 0) / maxVotes) * 100);
            const li = document.createElement('li');
            li.className = `flex items-center gap-3 p-2.5 rounded-xl border ${
                song.votadaPorTi
                    ? 'bg-[#e3bb3e]/10 border-[#e3bb3e]/50'
                    : 'bg-zinc-950/80 border-zinc-800/80'
            }`;

            li.innerHTML = `
                <span class="w-7 text-center text-xs font-black shrink-0 tabular-nums ${song.posicion <= 3 ? 'text-[#e3bb3e]' : 'text-zinc-500'}">#${song.posicion}</span>
                <a href="${this.escapeHtml(song.url_principal)}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-2.5 flex-1 min-w-0 group">
                    <img src="${this.escapeHtml(song.miniatura || FALLBACK_COVER)}" alt="Cover" loading="lazy" class="w-10 h-10 rounded object-cover bg-black shrink-0">
                    <div class="flex-1 min-w-0">
                        <p class="text-xs font-bold text-white group-hover:text-[#e3bb3e] truncate transition-colors">${this.escapeHtml(song.titulo)}</p>
                        <p class="text-[10px] text-zinc-400 truncate">${this.escapeHtml(song.artista)}</p>
                    </div>
                </a>
                <div class="shrink-0 text-right min-w-[68px]">
                    <div class="flex items-center justify-end gap-1.5">
                        ${song.votadaPorTi ? '<span class="text-[9px] font-black uppercase text-[#e3bb3e]">Tu voto</span>' : ''}
                        <span class="text-xs font-black text-white tabular-nums">${song.votos_count || 0}</span>
                    </div>
                    <div class="w-16 h-1 bg-zinc-800 rounded-full overflow-hidden mt-1 ml-auto">
                        <div class="h-full bg-[#e3bb3e]" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;

            fragment.appendChild(li);
        });

        this.snapshotList.appendChild(fragment);
        this.snapshotModal.classList.remove('hidden');
        this.snapshotModal.classList.add('flex');
        document.body.classList.add('overflow-hidden');
    }

    closeSnapshotModal() {
        this.snapshotModal.classList.add('hidden');
        this.snapshotModal.classList.remove('flex');
        document.body.classList.remove('overflow-hidden');
        // Borramos el DOM del snapshot para que no quede rastro en memoria visual
        this.snapshotList.innerHTML = '';
    }

    // ==========================================
    // MODAL DE PROPUESTA DE CANCIONES
    // ==========================================
    openProposeModal() {
        if (!this.edition || this.edition.closed) return;
        this.hideProposeFeedback();
        this.proposeModal.classList.remove('hidden');
        this.proposeModal.classList.add('flex');
        document.body.classList.add('overflow-hidden');
        this.updateProposeModalState();
    }

    closeProposeModal() {
        this.proposeModal.classList.add('hidden');
        this.proposeModal.classList.remove('flex');
        document.body.classList.remove('overflow-hidden');
        this.hideProposeFeedback();
        this.clearPendingAuthModal();
    }

    setProposeMode(mode) {
        this.proposeMode = mode === 'manual' ? 'manual' : 'link';
        this.hideProposeFeedback();

        const activeTab = 'flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg bg-zinc-800 text-white transition-all';
        const inactiveTab = 'flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg text-zinc-500 hover:text-zinc-300 transition-all';

        if (this.proposeMode === 'manual') {
            this.tabProposeManual.className = activeTab;
            this.tabProposeLink.className = inactiveTab;
            this.proposeModeManual.classList.remove('hidden');
            this.proposeModeManual.classList.add('flex');
            this.proposeModeLink.classList.add('hidden');
            this.proposeModeLink.classList.remove('flex');
        } else {
            this.tabProposeLink.className = activeTab;
            this.tabProposeManual.className = inactiveTab;
            this.proposeModeLink.classList.remove('hidden');
            this.proposeModeLink.classList.add('flex');
            this.proposeModeManual.classList.add('hidden');
            this.proposeModeManual.classList.remove('flex');
        }
    }

    updateProposeModalState() {
        const used = this.userState.proposalsUsed || 0;
        const max = this.userState.maxProposals || 3;
        const remaining = Math.max(0, max - used);

        if (this.token && this.userState.authenticated) {
            this.proposeQuotaText.textContent = remaining > 0
                ? `Te quedan ${remaining} de ${max} propuestas disponibles`
                : `Ya usaste tus ${max} propuestas de esta edición`;

            this.proposeAuthBox.classList.add('hidden');
            this.proposeForm.classList.remove('hidden');
            this.proposeForm.classList.add('flex');

            const locked = remaining === 0 || this.isProposing;
            this.proposeUrlInput.disabled = locked;
            this.proposeTitleInput.disabled = locked;
            this.proposeArtistInput.disabled = locked;
            this.btnSubmitPropose.disabled = locked;
            this.btnSubmitPropose.textContent = this.isProposing
                ? (this.proposeMode === 'manual' ? 'Enviando propuesta...' : 'Procesando enlace...')
                : remaining === 0
                    ? 'Cupo de propuestas completo'
                    : 'Enviar propuesta';
        } else {
            this.saveAuthRedirectContext('propose');
            this.proposeQuotaText.textContent = `Máximo ${max} propuestas por usuario`;
            this.proposeAuthBox.classList.remove('hidden');
            this.proposeForm.classList.add('hidden');
            this.proposeForm.classList.remove('flex');
            this.renderGoogleButtons();
        }
    }

    showProposeFeedback(msg, type = 'error') {
        this.proposeFeedback.textContent = msg;
        this.proposeFeedback.className = 'text-xs text-center font-medium rounded-lg p-2.5 border block';
        if (type === 'success') {
            this.proposeFeedback.classList.add('text-green-400', 'bg-green-950/30', 'border-green-900/50');
        } else {
            this.proposeFeedback.classList.add('text-red-400', 'bg-red-950/40', 'border-red-900/50');
        }
    }

    hideProposeFeedback() {
        this.proposeFeedback.textContent = '';
        this.proposeFeedback.classList.add('hidden');
    }

    async submitProposal() {
        if (this.isProposing || !this.token || !this.userState.authenticated) return;

        let payload = { action: 'propose_song', slug: RANKING_SLUG };

        if (this.proposeMode === 'manual') {
            const titulo = this.proposeTitleInput.value.trim();
            const artista = this.proposeArtistInput.value.trim();

            if (!titulo || !artista) {
                this.showProposeFeedback('Escribe el nombre de la canción y el artista.', 'error');
                return;
            }

            payload = { ...payload, mode: 'manual', titulo, artista };
        } else {
            const url = this.proposeUrlInput.value.trim();
            if (!url) {
                this.showProposeFeedback('Pega un enlace válido de Spotify, YouTube o YouTube Music.', 'error');
                return;
            }

            const lower = url.toLowerCase();
            const isSpotify = lower.includes('spotify.com');
            const isYoutube = lower.includes('youtube.com') || lower.includes('youtu.be');

            if (!isSpotify && !isYoutube) {
                this.showProposeFeedback('Solo se admiten enlaces de Spotify, YouTube o YouTube Music.', 'error');
                return;
            }
            if (isSpotify && !lower.includes('/track/')) {
                this.showProposeFeedback('El enlace de Spotify debe ser de una sola canción (/track/).', 'error');
                return;
            }
            if (isYoutube && (lower.includes('list=') || lower.includes('/playlist'))) {
                this.showProposeFeedback('Envía el enlace de una canción individual, no de una playlist.', 'error');
                return;
            }

            payload = { ...payload, mode: 'link', url };
        }

        this.isProposing = true;
        this.hideProposeFeedback();
        this.updateProposeModalState();

        try {
            const res = await fetch('/api/ranking', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify(payload)
            });

            const data = await res.json();

            if (res.status === 401) {
                this.token = null;
                sessionStorage.removeItem('djtimbao_jwt');
                this.userState.authenticated = false;
                this.showProposeFeedback('Tu sesión expiró. Inicia sesión nuevamente con Google.', 'error');
                this.updateProposeModalState();
                return;
            }

            if (!res.ok || !data.success) {
                this.showProposeFeedback(data.error || 'No se pudo procesar tu propuesta.', 'error');
                return;
            }

            this.userState.proposalsUsed = data.proposalsUsed ?? ((this.userState.proposalsUsed || 0) + 1);
            this.proposeUrlInput.value = '';
            this.proposeTitleInput.value = '';
            this.proposeArtistInput.value = '';
            const label = data.proposal ? `"${data.proposal.titulo}" (${data.proposal.artista})` : 'Tu canción';
            this.showProposeFeedback(`Propuesta enviada: ${label}. Quedó pendiente de aprobación del DJ.`, 'success');
        } catch (error) {
            console.error('Error enviando propuesta:', error);
            this.showProposeFeedback('Error de conexión. Intenta nuevamente.', 'error');
        } finally {
            this.isProposing = false;
            this.updateProposeModalState();
        }
    }

    // ==========================================
    // MODAL DE COMPARTIR PLANTILLA (1080x1440)
    // ==========================================
    async openShareModal() {
        const votedSongs = this.getOrderedVotedSongs();
        if (!this.userState.hasVoted || votedSongs.length === 0) return;

        if (this.shareBlobUrl) {
            URL.revokeObjectURL(this.shareBlobUrl);
            this.shareBlobUrl = null;
        }
        this.shareBlob = null;

        this.shareLoading.classList.remove('hidden');
        this.shareLoading.classList.add('flex');
        this.sharePreviewImg.classList.add('hidden');
        this.shareError.classList.add('hidden');
        this.btnDownloadShare.disabled = true;
        this.btnNativeShare.disabled = true;
        this.btnNativeShare.classList.add('hidden');
        this.btnNativeShare.classList.remove('flex');

        this.shareModal.classList.remove('hidden');
        this.shareModal.classList.add('flex');
        document.body.classList.add('overflow-hidden');

        try {
            const blob = await generateShareCardBlob(votedSongs);
            this.shareBlob = blob;
            this.shareBlobUrl = URL.createObjectURL(blob);

            this.sharePreviewImg.src = this.shareBlobUrl;
            this.shareLoading.classList.add('hidden');
            this.shareLoading.classList.remove('flex');
            this.sharePreviewImg.classList.remove('hidden');

            this.btnDownloadShare.disabled = false;

            // Mostrar botón nativo de compartir solo si el dispositivo soporta envío de archivos (móvil)
            const testFile = new File([blob], 'mi-top100-2026.png', { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [testFile] })) {
                this.btnNativeShare.disabled = false;
                this.btnNativeShare.classList.remove('hidden');
                this.btnNativeShare.classList.add('flex');
            }
        } catch (error) {
            console.error('Error generando plantilla para compartir:', error);
            this.shareLoading.classList.add('hidden');
            this.shareLoading.classList.remove('flex');
            this.shareError.textContent = 'No se pudo generar la imagen. Intenta nuevamente.';
            this.shareError.classList.remove('hidden');
        }
    }

    closeShareModal() {
        this.shareModal.classList.add('hidden');
        this.shareModal.classList.remove('flex');
        document.body.classList.remove('overflow-hidden');
        this.sharePreviewImg.src = '';
        if (this.shareBlobUrl) {
            URL.revokeObjectURL(this.shareBlobUrl);
            this.shareBlobUrl = null;
        }
        this.shareBlob = null;
    }

    downloadShareImage() {
        if (!this.shareBlobUrl) return;
        const link = document.createElement('a');
        link.href = this.shareBlobUrl;
        link.download = 'mi-top100-2026-djtimbao.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    async nativeShareImage() {
        if (!this.shareBlob) return;
        try {
            const file = new File([this.shareBlob], 'mi-top100-2026-djtimbao.png', { type: 'image/png' });
            await navigator.share({
                title: 'Mi Top 100 - 2026 | DJ Timbao',
                text: 'Este es mi Top 100 de música cubana 2026. Vota tú también en djtimbao.com/top100',
                files: [file]
            });
        } catch (err) {
            if (err && err.name !== 'AbortError') {
                console.error('Error al compartir imagen:', err);
            }
        }
    }
}

document.addEventListener('DOMContentLoaded', () => new RankingApp());