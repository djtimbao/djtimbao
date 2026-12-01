/**
 * • La ruta: src/js/adminApp.js
 * • Que es: Controlador Frontend del Panel de Administración (DJ Panel).
 * • Responsabilidades:
 * 1. Validar autenticación de Google y verificar acceso de nivel Admin.
 * 2. Interfaz de Pedidos Live: Swappear entre eventos, marcar como reproducida, limpiar base.
 * 3. Interfaz de Eventos (CRUD): Crear, listar, editar y eliminar próximos eventos.
 * 4. Interfaz de Top 100: Configurar cierre UTC-4, autocompletar y gestionar canciones y auditar votos.
 */

import { ICONS } from './config/assets.js';

class AdminApp {
    constructor() {
        this.token = sessionStorage.getItem('djtimbao_admin_jwt') || null;
        
        // Estado Multi-Evento
        this.activeEventId = null;

        // Nodos del DOM
        this.authSection = document.getElementById('auth-section');
        this.appSection = document.getElementById('app-section');
        this.authError = document.getElementById('auth-error');
        this.logoutBtn = document.getElementById('logout-btn');

        // Tabs y Vistas
        this.tabPedidos = document.getElementById('tab-pedidos');
        this.tabEventos = document.getElementById('tab-eventos');
        this.tabTop100 = document.getElementById('tab-top100');
        this.viewPedidos = document.getElementById('view-pedidos');
        this.viewEventos = document.getElementById('view-eventos');
        this.viewTop100 = document.getElementById('view-top100');

        // Listas Pedidos y Controles
        this.adminEventSelect = document.getElementById('admin-event-select');
        this.queueList = document.getElementById('admin-queue-list');
        this.historyList = document.getElementById('admin-history-list');
        this.refreshPedidosBtn = document.getElementById('refresh-pedidos');
        this.clearPedidosBtn = document.getElementById('clear-pedidos');

        // Formulario y Lista de Eventos
        this.eventosList = document.getElementById('admin-eventos-list');
        this.eventoForm = document.getElementById('evento-form');
        this.evIdInput = document.getElementById('ev-id');
        this.btnCancelEv = document.getElementById('btn-cancel-ev');
        this.btnSubmitEv = document.getElementById('btn-submit-ev');

        // Módulo Top 100
        this.topSlug = 'top-100-2026';
        this.topSongsCache = [];
        this.topStatSongs = document.getElementById('top-stat-songs');
        this.topStatVoters = document.getElementById('top-stat-voters');
        this.topStatStatus = document.getElementById('top-stat-status');
        this.topEditionForm = document.getElementById('top-edition-form');
        this.topEditionTitle = document.getElementById('top-edition-title');
        this.topCloseDatetime = document.getElementById('top-close-datetime');
        this.topMaxVotos = document.getElementById('top-max-votos');
        this.topEditionMsg = document.getElementById('top-edition-msg');

        this.topSongForm = document.getElementById('top-song-form');
        this.topSongFormTitle = document.getElementById('top-song-form-title');
        this.topSongIdInput = document.getElementById('top-song-id');
        this.topProposalIdInput = document.getElementById('top-proposal-id');
        this.topUrlPrincipal = document.getElementById('top-url-principal');
        this.btnExtractMeta = document.getElementById('btn-extract-meta');
        this.topMetaStatus = document.getElementById('top-meta-status');
        this.topThumbPreview = document.getElementById('top-thumb-preview');
        this.topTitulo = document.getElementById('top-titulo');
        this.topArtista = document.getElementById('top-artista');
        this.topMiniatura = document.getElementById('top-miniatura');
        this.topUrlYoutube = document.getElementById('top-url-youtube');
        this.topUrlYtmusic = document.getElementById('top-url-ytmusic');
        this.topUrlSpotify = document.getElementById('top-url-spotify');
        this.btnCancelTopSong = document.getElementById('btn-cancel-top-song');
        this.btnSubmitTopSong = document.getElementById('btn-submit-top-song');
        this.topSongMsg = document.getElementById('top-song-msg');

        this.topProposalsBox = document.getElementById('top-proposals-box');
        this.topProposalsCount = document.getElementById('top-proposals-count');
        this.topProposalsList = document.getElementById('top-proposals-list');

        this.topAnomaliesBox = document.getElementById('top-anomalies-box');
        this.topAnomaliesList = document.getElementById('top-anomalies-list');
        this.topAdminSearch = document.getElementById('top-admin-search');
        this.refreshTop100Btn = document.getElementById('refresh-top100');
        this.topSongsList = document.getElementById('admin-top100-list');

        this.init();
    }

    init() {
        const iconExtract = document.getElementById('icon-extract-meta');
        if (iconExtract) iconExtract.innerHTML = ICONS.spark;
        const iconAnomalies = document.getElementById('icon-anomalies');
        if (iconAnomalies) iconAnomalies.innerHTML = ICONS.alert;

        window.adminHandleGoogleLogin = this.handleAuthResponse.bind(this);
        this.bindEvents();

        // Auto-login si hay token
        if (this.token) {
            this.showApp();
            this.loadInitialData();
        }
    }

    // ==========================================
    // AUTENTICACIÓN Y ARRANQUE
    // ==========================================
    handleAuthResponse(response) {
        if (response.credential) {
            this.token = response.credential;
            sessionStorage.setItem('djtimbao_admin_jwt', this.token);
            
            this.showApp();
            this.loadInitialData(); 
        }
    }

    // Método maestro de arranque: Carga las fiestas primero, luego los pedidos
    async loadInitialData() {
        await this.fetchEventos(); // Poblamos la vista de Gestión y el Select
        
        if (this.adminEventSelect.options.length > 0) {
            this.activeEventId = this.adminEventSelect.value;
            this.fetchPedidos();
        } else {
            this.queueList.innerHTML = '<p class="text-xs text-zinc-500 py-2 text-center">Debes crear al menos una fiesta en la pestaña "Eventos" para recibir pedidos.</p>';
        }
    }

    logout() {
        this.token = null;
        sessionStorage.removeItem('djtimbao_admin_jwt');
        this.appSection.classList.add('hidden');
        this.appSection.classList.remove('flex');
        this.authSection.classList.remove('hidden');
        this.authError.classList.add('hidden');
    }

    showApp() {
        this.authSection.classList.add('hidden');
        this.appSection.classList.remove('hidden');
        this.appSection.classList.add('flex');
    }

    handleApiError(res, defaultMsg) {
        if (res.status === 401 || res.status === 403) {
            this.logout();
            this.authError.textContent = 'Acceso Denegado. Tu cuenta no es de Administrador.';
            this.authError.classList.remove('hidden');
            return true;
        }
        return false;
    }

    // ==========================================
    // UI Y EVENTOS GENERALES
    // ==========================================
    bindEvents() {
        this.logoutBtn.addEventListener('click', () => this.logout());
        this.refreshPedidosBtn.addEventListener('click', () => this.fetchPedidos());
        this.clearPedidosBtn.addEventListener('click', () => this.clearPedidos());

        // Control de Swapping del Evento Activo (DJ Selecciona la fiesta en curso)
        this.adminEventSelect.addEventListener('change', (e) => {
            this.activeEventId = e.target.value;
            this.fetchPedidos(); // Refrescamos las canciones al cambiar de fiesta
        });

        // Control de Tabs
        this.tabPedidos.addEventListener('click', () => {
            this.switchSection(this.tabPedidos, this.viewPedidos);
            this.fetchPedidos();
        });

        this.tabEventos.addEventListener('click', () => {
            this.switchSection(this.tabEventos, this.viewEventos);
            this.fetchEventos();
        });

        this.tabTop100.addEventListener('click', () => {
            this.switchSection(this.tabTop100, this.viewTop100);
            this.fetchTop100();
        });

        // Formulario de Eventos - Enrutador Inteligente (POST o PUT)
        this.eventoForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveEvento();
        });

        // Botón Cancelar Edición
        this.btnCancelEv.addEventListener('click', () => this.resetFormularioEventos());

        // Eventos del Módulo Top 100
        this.topEditionForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveTopEdition();
        });

        this.btnExtractMeta.addEventListener('click', () => this.extractTopMetadata());

        this.topMiniatura.addEventListener('input', () => {
            const val = this.topMiniatura.value.trim();
            this.topThumbPreview.src = val || '/img/djt-logo.jpg';
        });

        this.topSongForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveTopSong();
        });

        this.btnCancelTopSong.addEventListener('click', () => this.resetTopSongForm());
        this.refreshTop100Btn.addEventListener('click', () => this.fetchTop100());
        this.topAdminSearch.addEventListener('input', () => this.filterTopSongs());
    }

    switchSection(activeTab, activeView) {
        const tabs = [this.tabPedidos, this.tabEventos, this.tabTop100];
        const views = [this.viewPedidos, this.viewEventos, this.viewTop100];

        tabs.forEach(tab => {
            tab.className = tab === activeTab
                ? 'flex-1 py-3 text-xs font-black uppercase tracking-wider rounded-lg bg-[#e3bb3e] text-black transition-all'
                : 'flex-1 py-3 text-xs font-black uppercase tracking-wider rounded-lg bg-zinc-900 text-zinc-500 border border-zinc-800 transition-all';
        });

        views.forEach(view => {
            if (view === activeView) {
                view.classList.remove('hidden');
                view.classList.add('flex');
            } else {
                view.classList.add('hidden');
                view.classList.remove('flex');
            }
        });
    }

    // ==========================================
    // MÓDULO: PEDIDOS LIVE
    // ==========================================
    async fetchPedidos() {
        if (!this.activeEventId) return; // Blindaje: Si no hay evento, no hay peticiones

        try {
            this.queueList.innerHTML = '<p class="text-xs text-[#e3bb3e] animate-pulse py-2 text-center">Cargando...</p>';
            
            // Inyectamos el ID de la fiesta seleccionada
            const res = await fetch(`/api/requests?evento_id=${this.activeEventId}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();
            
            if (data.success && data.isAdmin) {
                // Filtros estructurados para separar la cola del historial
                const pendientes = data.data.filter(s => s.estado === 'pendiente');
                const reproducidas = data.data.filter(s => s.estado === 'reproducida');
                
                this.renderPedidos(pendientes, this.queueList, true);
                this.renderPedidos(reproducidas, this.historyList, false);
            } else {
                this.handleApiError({ status: 403 }); // Forzar logout si llega aquí sin isAdmin
            }
        } catch (error) {
            console.error('Error:', error);
            this.queueList.innerHTML = '<p class="text-xs text-red-400 py-2 text-center">Error al conectar con la base de datos.</p>';
        }
    }

    renderPedidos(songs, container, isPending) {
        container.innerHTML = '';
        if (songs.length === 0) {
            container.innerHTML = `<p class="text-xs text-zinc-500 py-2 text-center">${isPending ? 'Pista limpia. Nadie ha pedido nada aún.' : 'Aún no has reproducido ninguna canción.'}</p>`;
            return;
        }

        songs.forEach(song => {
            const li = document.createElement('li');
            li.className = `flex flex-col gap-3 bg-zinc-900 border border-zinc-800 p-3 rounded-xl ${!isPending ? 'opacity-50 grayscale' : ''}`;
            
            li.innerHTML = `
                <div class="flex items-center gap-3">
                    <img src="${song.miniatura || '/img/djt-logo.jpg'}" class="w-12 h-12 rounded object-cover bg-black">
                    <div class="flex-1 min-w-0">
                        <h3 class="text-sm font-bold text-white truncate">${song.titulo}</h3>
                        <p class="text-[10px] text-zinc-400 truncate">${song.artista || 'Desconocido'}</p>
                        <p class="text-[9px] text-[#e3bb3e] mt-0.5">Pedido por: ${song.solicitante_nombre || 'Anónimo'}</p>
                    </div>
                </div>
                ${isPending ? `
                <div class="flex gap-2">
                    <a href="${song.url_original}" target="_blank" class="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-bold uppercase tracking-wider text-center rounded transition-colors">Pre-escucha</a>
                    <button data-id="${song.id}" class="btn-play flex-1 py-2 bg-[#e3bb3e] text-black text-[10px] font-black uppercase tracking-wider rounded active:scale-95 transition-transform">Ya Sonó</button>
                </div>` : ''}
            `;
            
            if(isPending) {
                li.querySelector('.btn-play').addEventListener('click', (e) => {
                    this.updatePedidoEstado(e.target.dataset.id, 'reproducida');
                });
            }

            container.appendChild(li);
        });
    }

    async updatePedidoEstado(id, estado) {
        try {
            const res = await fetch('/api/requests', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.token}` },
                body: JSON.stringify({ id, estado })
            });

            if (!this.handleApiError(res)) {
                this.fetchPedidos(); // Refrescar listas tras cambiar estado
            }
        } catch (error) {
            console.error('Error actualizando pedido:', error);
        }
    }

    async clearPedidos() {
        if (!this.activeEventId) return; // Prevención: no hacer nada si no hay evento activo

        if(!confirm('¿Estás seguro de que deseas eliminar TODAS las canciones de ESTA fiesta? Esto vaciará la cola y el historial del evento seleccionado.')) return;

        try {
            // Modificamos la URL para incluir el evento_id
            const res = await fetch(`/api/requests?evento_id=${this.activeEventId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (!this.handleApiError(res)) {
                this.queueList.innerHTML = '';
                this.historyList.innerHTML = '';
                this.fetchPedidos();
            }
        } catch (error) {
            console.error('Error limpiando pedidos:', error);
        }
    }

    // ==========================================
    // MÓDULO: GESTIÓN DE EVENTOS (GIGS)
    // ==========================================
    async fetchEventos() {
        try {
            const res = await fetch('/api/gigs'); // GET es público
            const data = await res.json();
            
            if (data.success) {
                // Poblamos la lista de edición (VISTA 2)
                this.renderEventos(data.data);
                
                // POBLADO DINÁMICO DEL SELECTOR (VISTA 1)
                const currentSelection = this.adminEventSelect.value;
                this.adminEventSelect.innerHTML = ''; // Limpiamos opciones
                
                if (data.data.length === 0) {
                    this.adminEventSelect.innerHTML = '<option value="" disabled selected>No hay fiestas creadas</option>';
                    this.activeEventId = null;
                } else {
                    data.data.forEach(gig => {
                        const opt = document.createElement('option');
                        opt.value = gig.id;
                        opt.textContent = `${gig.date} - ${gig.title}`;
                        opt.className = "bg-zinc-900 text-white"; // Estilo Tailwind para los items del dropdown
                        this.adminEventSelect.appendChild(opt);
                    });
                    
                    // Restauramos la selección si el evento sigue existiendo, si no, tomamos el primero
                    if (currentSelection && data.data.some(g => g.id.toString() === currentSelection.toString())) {
                        this.adminEventSelect.value = currentSelection;
                    } else {
                        this.adminEventSelect.value = data.data[0].id;
                        this.activeEventId = data.data[0].id; // Si se carga por primera vez, el ID activo es el primero de la lista
                    }
                }

            }
        } catch (error) {
            console.error('Error fetching eventos:', error);
        }
    }

    renderEventos(eventos) {
        this.eventosList.innerHTML = '';
        if (eventos.length === 0) {
            this.eventosList.innerHTML = '<p class="text-xs text-zinc-500 text-center py-4">No hay eventos próximos.</p>';
            return;
        }

        eventos.forEach(ev => {
            const li = document.createElement('li');
            li.className = 'flex items-center justify-between bg-zinc-900 border border-zinc-800 p-3 rounded-lg hover:border-zinc-700 transition-colors cursor-pointer group';
            
            // Inyectamos el objeto JSON seguro escapando comillas simples
            const evString = JSON.stringify(ev).replace(/'/g, "&#39;");

            li.innerHTML = `
                <div class="flex-1 min-w-0 pr-3 btn-edit-ev" data-event='${evString}'>
                    <h3 class="text-xs font-bold text-white truncate group-hover:text-[#e3bb3e] transition-colors">${ev.title}</h3>
                    <p class="text-[10px] text-zinc-400 mt-0.5">${ev.date} | ${ev.location}</p>
                </div>
                <button data-id="${ev.id}" class="btn-delete-ev shrink-0 w-8 h-8 flex items-center justify-center bg-zinc-950 text-red-400 rounded hover:bg-red-500 hover:text-white transition-colors border border-zinc-800 relative z-10">
                    <svg class="w-3 h-3 fill-current" viewBox="0 0 24 24"><path d="M3 6v18h18V6H3zm5 14c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm5 0c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm5 0c0 .552-.448 1-1 1s-1-.448-1-1V10c0-.552.448-1 1-1s1 .448 1 1v10zm4-18v2H2V2h5.711c.9 0 1.631-1.099 1.631-2h5.315c0 .901.73 2 1.631 2H22z"/></svg>
                </button>
            `;

            // Modo Edición: Cargar datos en el form al hacer clic
            li.querySelector('.btn-edit-ev').addEventListener('click', (e) => {
                const eventData = JSON.parse(e.currentTarget.dataset.event);
                this.loadEventoIntoForm(eventData);
            });

            // Borrado del evento
            li.querySelector('.btn-delete-ev').addEventListener('click', (e) => {
                e.stopPropagation(); // Evitar que dispare la edición accidentalmente
                if(confirm('¿Seguro que deseas eliminar esta fecha y destruir su imagen en R2?')) {
                    this.deleteEvento(e.currentTarget.dataset.id);
                }
            });

            this.eventosList.appendChild(li);
        });
    }

    loadEventoIntoForm(ev) {
        this.evIdInput.value = ev.id;
        document.getElementById('ev-title').value = ev.title;
        document.getElementById('ev-date').value = ev.date;
        document.getElementById('ev-time').value = ev.time;
        document.getElementById('ev-location').value = ev.location;
        document.getElementById('ev-action').value = ev.actionUrl;
        
        // Cambios Visuales UI
        this.btnSubmitEv.textContent = 'Actualizar Evento';
        this.btnSubmitEv.className = 'flex-[2] bg-[#e3bb3e] text-black font-black uppercase text-xs tracking-wider p-3 rounded active:scale-95 transition-transform';
        this.btnCancelEv.classList.remove('hidden');
        
        // El flyer ya existe, no obligamos a subir uno nuevo
        document.getElementById('ev-flyer').removeAttribute('required');
        
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    resetFormularioEventos() {
        this.eventoForm.reset();
        this.evIdInput.value = '';
        
        // Restaurar estado visual inicial (Modo Creación)
        this.btnSubmitEv.textContent = 'Publicar Evento';
        this.btnSubmitEv.className = 'flex-[2] bg-white text-black font-black uppercase text-xs tracking-wider p-3 rounded active:scale-95 transition-transform';
        this.btnCancelEv.classList.add('hidden');
        document.getElementById('ev-flyer').setAttribute('required', 'true');
    }

    async saveEvento() {
        const fileInput = document.getElementById('ev-flyer');
        const file = fileInput.files[0];
        const isEditing = this.evIdInput.value !== '';

        // Usamos FormData para el soporte binario nativo (Files)
        const formData = new FormData();
        if (isEditing) formData.append('id', this.evIdInput.value);
        
        formData.append('title', document.getElementById('ev-title').value);
        formData.append('date', document.getElementById('ev-date').value);
        formData.append('time', document.getElementById('ev-time').value);
        formData.append('location', document.getElementById('ev-location').value);
        formData.append('actionUrl', document.getElementById('ev-action').value);
        formData.append('actionText', '+ Info');
        
        if (file) formData.append('flyerImage', file);

        try {
            const res = await fetch('/api/gigs', {
                method: isEditing ? 'PUT' : 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` },
                body: formData 
            });

            if (!this.handleApiError(res)) {
                this.resetFormularioEventos();
                this.fetchEventos(); 
                alert(isEditing ? 'Fecha actualizada con éxito.' : 'Fecha publicada con éxito.');
            }
        } catch (error) {
            console.error('Error guardando evento:', error);
            alert('Hubo un error de conexión al procesar el evento.');
        }
    }

    async deleteEvento(id) {
        try {
            const res = await fetch('/api/gigs', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.token}` },
                body: JSON.stringify({ id })
            });

            if (!this.handleApiError(res)) {
                // Si el evento eliminado estaba siendo editado, limpiamos el formulario por seguridad
                if(this.evIdInput.value === id) this.resetFormularioEventos();
                this.fetchEventos(); 
            }
        } catch (error) {
            console.error('Error eliminando evento:', error);
        }
    }

    // ==========================================
    // MÓDULO: GESTIÓN TOP 100
    // ==========================================
    utcToUtc4Input(isoUtc) {
        const ms = Date.parse(isoUtc);
        if (Number.isNaN(ms)) return '';
        const d = new Date(ms - 4 * 60 * 60 * 1000);
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    }

    utc4InputToIsoUtc(localVal) {
        if (!localVal) return '';
        const normalized = localVal.length === 16 ? `${localVal}:00-04:00` : `${localVal}-04:00`;
        const ms = Date.parse(normalized);
        if (Number.isNaN(ms)) return '';
        return new Date(ms).toISOString();
    }

    showInlineMsg(node, text, type = 'success') {
        node.textContent = text;
        node.className = 'text-xs mt-1 font-medium block text-center';
        if (type === 'error') node.classList.add('text-red-400');
        if (type === 'success') node.classList.add('text-green-400');
        if (type === 'info') node.classList.add('text-[#e3bb3e]');
        setTimeout(() => node.classList.add('hidden'), 5000);
    }

    escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    async fetchTop100() {
        try {
            this.topSongsList.innerHTML = '<p class="text-xs text-[#e3bb3e] animate-pulse py-3 text-center">Cargando Top 100...</p>';
            const res = await fetch(`/api/ranking?slug=${encodeURIComponent(this.topSlug)}&mode=admin`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (!data.success) {
                this.topSongsList.innerHTML = `<p class="text-xs text-red-400 py-3 text-center">${this.escapeHtml(data.error || 'Error cargando ranking.')}</p>`;
                return;
            }

            // Estadísticas y configuración de edición
            this.topStatSongs.textContent = String(data.stats.totalCanciones);
            this.topStatVoters.textContent = String(data.stats.totalParticipantes);
            this.topStatStatus.textContent = data.edition.closed ? 'Cerrado' : 'Abierto';
            this.topStatStatus.className = data.edition.closed
                ? 'text-xs font-black uppercase tracking-wider text-red-400 mt-2'
                : 'text-xs font-black uppercase tracking-wider text-green-400 mt-2';

            this.topEditionTitle.value = data.edition.titulo || '';
            this.topCloseDatetime.value = this.utcToUtc4Input(data.edition.fecha_cierre_utc);
            this.topMaxVotos.value = data.edition.max_votos || 10;

            // Auditoría de IPs repetidas (>= 3 cuentas)
            if (data.anomalies && data.anomalies.length > 0) {
                this.topAnomaliesBox.classList.remove('hidden');
                this.topAnomaliesList.innerHTML = data.anomalies.map(a => `
                    <li class="flex justify-between items-center bg-zinc-950/70 px-3 py-2 rounded border border-red-900/40">
                        <span class="font-mono text-zinc-400 truncate max-w-[160px]">${this.escapeHtml(a.ip_hash.slice(0, 14))}...</span>
                        <span class="font-bold text-red-400">${a.cuentas_misma_ip} cuentas</span>
                    </li>
                `).join('');
            } else {
                this.topAnomaliesBox.classList.add('hidden');
                this.topAnomaliesList.innerHTML = '';
            }

            this.renderTopProposals(data.proposals || []);
            this.topSongsCache = data.songs || [];
            this.filterTopSongs();
        } catch (error) {
            console.error('Error cargando Top 100:', error);
            this.topSongsList.innerHTML = '<p class="text-xs text-red-400 py-3 text-center">Error de conexión al cargar el Top 100.</p>';
        }
    }

    async saveTopEdition() {
        const fechaCierreUtc = this.utc4InputToIsoUtc(this.topCloseDatetime.value);
        if (!fechaCierreUtc) {
            this.showInlineMsg(this.topEditionMsg, 'Selecciona una fecha y hora válidas en UTC-4.', 'error');
            return;
        }

        try {
            const res = await fetch('/api/ranking', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({
                    action: 'update_edition',
                    slug: this.topSlug,
                    titulo: this.topEditionTitle.value.trim(),
                    fecha_cierre_utc: fechaCierreUtc,
                    max_votos: Number(this.topMaxVotos.value)
                })
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (res.ok && data.success) {
                this.showInlineMsg(this.topEditionMsg, 'Configuración guardada (cierre actualizado en UTC-4).', 'success');
                this.fetchTop100();
            } else {
                this.showInlineMsg(this.topEditionMsg, data.error || 'No se pudo actualizar la configuración.', 'error');
            }
        } catch (error) {
            console.error('Error guardando edición:', error);
            this.showInlineMsg(this.topEditionMsg, 'Error de conexión al guardar.', 'error');
        }
    }

    async extractTopMetadata() {
        const url = this.topUrlPrincipal.value.trim();
        if (!url) {
            this.showInlineMsg(this.topMetaStatus, 'Pega primero un enlace de YouTube, YT Music o Spotify.', 'error');
            return;
        }

        this.btnExtractMeta.disabled = true;
        this.btnExtractMeta.classList.add('opacity-60');
        this.showInlineMsg(this.topMetaStatus, 'Extrayendo carátula, título y artista...', 'info');

        try {
            const res = await fetch('/api/ranking', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ action: 'extract', url })
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (!res.ok || !data.success) {
                this.showInlineMsg(this.topMetaStatus, data.error || 'No se pudo extraer metadata del enlace.', 'error');
                return;
            }

            const meta = data.metadata;
            this.topTitulo.value = meta.titulo || '';
            this.topArtista.value = meta.artista || '';
            this.topMiniatura.value = meta.miniatura || '';
            this.topThumbPreview.src = meta.miniatura || '/img/djt-logo.jpg';

            // Asignamos automáticamente el enlace a su plataforma correspondiente
            if (meta.plataforma_principal === 'youtube') this.topUrlYoutube.value = meta.url_principal;
            if (meta.plataforma_principal === 'ytmusic') this.topUrlYtmusic.value = meta.url_principal;
            if (meta.plataforma_principal === 'spotify') this.topUrlSpotify.value = meta.url_principal;

            this.showInlineMsg(this.topMetaStatus, `Datos cargados desde ${meta.plataforma_principal.toUpperCase()}. Revisa y guarda.`, 'success');
        } catch (error) {
            console.error('Error extrayendo metadata:', error);
            this.showInlineMsg(this.topMetaStatus, 'Error de conexión al extraer metadata.', 'error');
        } finally {
            this.btnExtractMeta.disabled = false;
            this.btnExtractMeta.classList.remove('opacity-60');
        }
    }

    async saveTopSong() {
        const isEditing = this.topSongIdInput.value !== '';
        const proposalId = this.topProposalIdInput.value !== '' ? Number(this.topProposalIdInput.value) : undefined;
        const payload = {
            action: isEditing ? 'update_song' : 'create_song',
            slug: this.topSlug,
            id: isEditing ? Number(this.topSongIdInput.value) : undefined,
            proposal_id: !isEditing ? proposalId : undefined,
            titulo: this.topTitulo.value.trim(),
            artista: this.topArtista.value.trim(),
            miniatura: this.topMiniatura.value.trim() || null,
            url_principal: this.topUrlPrincipal.value.trim(),
            url_youtube: this.topUrlYoutube.value.trim() || null,
            url_ytmusic: this.topUrlYtmusic.value.trim() || null,
            url_spotify: this.topUrlSpotify.value.trim() || null
        };

        try {
            const res = await fetch('/api/ranking', {
                method: isEditing ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify(payload)
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (res.ok && data.success) {
                const msg = isEditing
                    ? 'Canción actualizada.'
                    : proposalId
                        ? 'Propuesta aprobada y agregada al Top 100.'
                        : 'Canción agregada al Top 100.';
                this.resetTopSongForm();
                this.showInlineMsg(this.topSongMsg, msg, 'success');
                this.fetchTop100();
            } else {
                this.showInlineMsg(this.topSongMsg, data.error || 'Error guardando la canción.', 'error');
            }
        } catch (error) {
            console.error('Error guardando canción Top 100:', error);
            this.showInlineMsg(this.topSongMsg, 'Error de conexión al guardar.', 'error');
        }
    }

    loadTopSongIntoForm(song) {
        this.topProposalIdInput.value = '';
        this.topSongIdInput.value = song.id;
        this.topUrlPrincipal.value = song.url_principal || '';
        this.topTitulo.value = song.titulo || '';
        this.topArtista.value = song.artista || '';
        this.topMiniatura.value = song.miniatura || '';
        this.topThumbPreview.src = song.miniatura || '/img/djt-logo.jpg';
        this.topUrlYoutube.value = song.url_youtube || '';
        this.topUrlYtmusic.value = song.url_ytmusic || '';
        this.topUrlSpotify.value = song.url_spotify || '';

        this.topSongFormTitle.textContent = 'Editar Canción del Top 100';
        this.btnSubmitTopSong.textContent = 'Actualizar Canción';
        this.btnSubmitTopSong.className = 'flex-[2] bg-[#e3bb3e] text-black font-black uppercase text-xs tracking-wider p-3 rounded active:scale-95 transition-transform';
        this.btnCancelTopSong.classList.remove('hidden');

        this.topSongForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    resetTopSongForm() {
        this.topSongForm.reset();
        this.topSongIdInput.value = '';
        this.topProposalIdInput.value = '';
        this.topThumbPreview.src = '/img/djt-logo.jpg';
        this.topSongFormTitle.textContent = 'Agregar Canción al Top 100';
        this.btnSubmitTopSong.textContent = 'Agregar al Top 100';
        this.btnSubmitTopSong.className = 'flex-[2] bg-white text-black font-black uppercase text-xs tracking-wider p-3 rounded active:scale-95 transition-transform';
        this.btnCancelTopSong.classList.add('hidden');
    }

    async deleteTopSong(id) {
        try {
            const res = await fetch('/api/ranking', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ id: Number(id) })
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (res.ok && data.success) {
                if (this.topSongIdInput.value === String(id)) this.resetTopSongForm();
                this.fetchTop100();
            }
        } catch (error) {
            console.error('Error eliminando canción Top 100:', error);
        }
    }

    renderTopProposals(proposals) {
        if (!proposals || proposals.length === 0) {
            this.topProposalsBox.classList.add('hidden');
            this.topProposalsList.innerHTML = '';
            return;
        }

        this.topProposalsBox.classList.remove('hidden');
        this.topProposalsCount.textContent = String(proposals.length);
        this.topProposalsList.innerHTML = '';

        proposals.forEach(prop => {
            const li = document.createElement('li');
            li.className = 'flex flex-col gap-2.5 bg-zinc-950 border border-zinc-800 p-3 rounded-xl';
            li.innerHTML = `
                <div class="flex items-center gap-3">
                    <a href="${this.escapeHtml(prop.url_principal)}" target="_blank" rel="noopener noreferrer" class="shrink-0" title="Escuchar propuesta">
                        <img src="${this.escapeHtml(prop.miniatura || '/img/djt-logo.jpg')}" alt="Cover" loading="lazy" class="w-12 h-12 rounded object-cover bg-black border border-zinc-800">
                    </a>
                    <div class="flex-1 min-w-0">
                        <a href="${this.escapeHtml(prop.url_principal)}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-white hover:text-[#e3bb3e] transition-colors truncate block">${this.escapeHtml(prop.titulo)}</a>
                        <p class="text-[10px] text-zinc-400 truncate">${this.escapeHtml(prop.artista)}</p>
                        <p class="text-[9px] text-[#e3bb3e] mt-0.5 truncate">Propuesta por: ${this.escapeHtml(prop.proponente_nombre || prop.proponente_email || 'Usuario')} · ${this.escapeHtml(prop.plataforma_principal).toUpperCase()}</p>
                    </div>
                </div>
                <div class="flex gap-2">
                    <button type="button" class="btn-approve-prop flex-1 py-2 bg-[#e3bb3e] text-black text-[10px] font-black uppercase tracking-wider rounded active:scale-95 transition-transform">Aprobar</button>
                    <button type="button" class="btn-edit-prop flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-bold uppercase tracking-wider rounded transition-colors">Editar</button>
                    <button type="button" class="btn-reject-prop px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-[10px] font-bold uppercase tracking-wider rounded border border-red-900/40 transition-colors">Rechazar</button>
                </div>
            `;

            li.querySelector('.btn-approve-prop').addEventListener('click', () => this.approveProposal(prop.id));
            li.querySelector('.btn-edit-prop').addEventListener('click', () => this.loadProposalIntoForm(prop));
            li.querySelector('.btn-reject-prop').addEventListener('click', () => {
                if (confirm(`¿Rechazar la propuesta "${prop.titulo}"?`)) {
                    this.rejectProposal(prop.id);
                }
            });

            this.topProposalsList.appendChild(li);
        });
    }

    loadProposalIntoForm(prop) {
        this.resetTopSongForm();
        this.topProposalIdInput.value = prop.id;
        this.topUrlPrincipal.value = prop.url_principal || '';
        this.topTitulo.value = prop.titulo || '';
        this.topArtista.value = prop.artista || '';
        this.topMiniatura.value = prop.miniatura || '';
        this.topThumbPreview.src = prop.miniatura || '/img/djt-logo.jpg';

        if (prop.plataforma_principal === 'youtube') this.topUrlYoutube.value = prop.url_principal;
        if (prop.plataforma_principal === 'ytmusic') this.topUrlYtmusic.value = prop.url_principal;
        if (prop.plataforma_principal === 'spotify') this.topUrlSpotify.value = prop.url_principal;

        this.topSongFormTitle.textContent = 'Revisar y Aprobar Propuesta';
        this.btnSubmitTopSong.textContent = 'Guardar y Aprobar';
        this.btnSubmitTopSong.className = 'flex-[2] bg-[#e3bb3e] text-black font-black uppercase text-xs tracking-wider p-3 rounded active:scale-95 transition-transform';
        this.btnCancelTopSong.classList.remove('hidden');

        this.topSongForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async approveProposal(proposalId) {
        try {
            const res = await fetch('/api/ranking', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ action: 'approve_proposal', proposal_id: proposalId })
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (res.ok && data.success) {
                this.showInlineMsg(this.topSongMsg, 'Propuesta aprobada y publicada en el Top 100.', 'success');
                this.fetchTop100();
            } else {
                alert(data.error || 'No se pudo aprobar la propuesta.');
            }
        } catch (error) {
            console.error('Error aprobando propuesta:', error);
            alert('Error de conexión al aprobar la propuesta.');
        }
    }

    async rejectProposal(proposalId) {
        try {
            const res = await fetch('/api/ranking', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ action: 'reject_proposal', proposal_id: proposalId })
            });

            if (this.handleApiError(res)) return;
            const data = await res.json();

            if (res.ok && data.success) {
                if (this.topProposalIdInput.value === String(proposalId)) this.resetTopSongForm();
                this.fetchTop100();
            }
        } catch (error) {
            console.error('Error rechazando propuesta:', error);
        }
    }

    filterTopSongs() {
        const query = (this.topAdminSearch.value || '').trim().toLowerCase();
        const filtered = query
            ? this.topSongsCache.filter(s =>
                (s.titulo || '').toLowerCase().includes(query) ||
                (s.artista || '').toLowerCase().includes(query)
            )
            : this.topSongsCache;

        this.renderTopSongs(filtered);
    }

    renderTopSongs(songs) {
        this.topSongsList.innerHTML = '';

        if (songs.length === 0) {
            this.topSongsList.innerHTML = '<p class="text-xs text-zinc-500 text-center py-4">No hay canciones cargadas todavía.</p>';
            return;
        }

        songs.forEach(song => {
            const li = document.createElement('li');
            li.className = 'flex items-center gap-3 bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl';

            li.innerHTML = `
                <span class="w-7 text-center text-xs font-black text-[#e3bb3e] shrink-0">#${song.posicion}</span>
                <a href="${this.escapeHtml(song.url_principal)}" target="_blank" rel="noopener noreferrer" class="shrink-0">
                    <img src="${this.escapeHtml(song.miniatura || '/img/djt-logo.jpg')}" alt="Cover" loading="lazy" class="w-11 h-11 rounded object-cover bg-black border border-zinc-800">
                </a>
                <div class="flex-1 min-w-0">
                    <h3 class="text-xs font-bold text-white truncate">${this.escapeHtml(song.titulo)}</h3>
                    <p class="text-[10px] text-zinc-400 truncate">${this.escapeHtml(song.artista)}</p>
                    <div class="flex items-center gap-2 mt-0.5">
                        <span class="text-[9px] font-bold uppercase tracking-wider text-zinc-500">${this.escapeHtml(song.plataforma_principal)}</span>
                        <span class="text-[10px] font-black text-[#e3bb3e]">${song.votos_count} votos</span>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-id="${song.id}" class="btn-edit-top w-8 h-8 flex items-center justify-center bg-zinc-950 text-zinc-300 hover:text-[#e3bb3e] rounded border border-zinc-800 transition-colors" aria-label="Editar">
                        <span class="w-3.5 h-3.5 inline-block">${ICONS.edit}</span>
                    </button>
                    <button type="button" data-id="${song.id}" class="btn-delete-top w-8 h-8 flex items-center justify-center bg-zinc-950 text-red-400 hover:bg-red-500 hover:text-white rounded border border-zinc-800 transition-colors" aria-label="Eliminar">
                        <span class="w-3.5 h-3.5 inline-block">${ICONS.trash}</span>
                    </button>
                </div>
            `;

            li.querySelector('.btn-edit-top').addEventListener('click', () => this.loadTopSongIntoForm(song));
            li.querySelector('.btn-delete-top').addEventListener('click', () => {
                if (confirm(`¿Eliminar "${song.titulo}" del Top 100? También se borrarán sus votos asociados.`)) {
                    this.deleteTopSong(song.id);
                }
            });

            this.topSongsList.appendChild(li);
        });
    }
}

document.addEventListener('DOMContentLoaded', () => new AdminApp());