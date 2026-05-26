/* ============================================================
   SPOTIFY / ARTIST INDEX — frontend
   ============================================================ */

const API = 'spotify-api.php';
const MARKET = 'CH';
const ARTIST_LIMIT = 12;

const els = {
    form:      document.getElementById('search-form'),
    input:     document.getElementById('search-input'),
    grid:      document.getElementById('artists-grid'),
    count:     document.getElementById('artists-count'),
    today:     document.getElementById('today-tracks'),
};

// ---------- API helper ---------------------------------------

async function api(params) {
    const url = `${API}?${new URLSearchParams(params).toString()}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.error || `HTTP ${res.status}`);
        err.payload = data;
        throw err;
    }
    return data;
}

// ---------- Format helpers -----------------------------------

const fmtNumber = new Intl.NumberFormat('de-CH');

function formatFollowers(n) {
    if (typeof n !== 'number') return '—';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1_000)     return (n / 1_000).toFixed(1).replace('.0', '') + 'K';
    return fmtNumber.format(n);
}

function formatDuration(ms) {
    if (typeof ms !== 'number') return '—';
    const total = Math.round(ms / 1000);
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function pickImage(images, target = 320) {
    if (!Array.isArray(images) || images.length === 0) return null;
    const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
    return sorted.find(img => (img.width || 0) >= target)?.url ?? sorted.at(-1).url;
}

// ---------- Renderers ----------------------------------------

function renderTodayTracks(items) {
    if (!items.length) {
        els.today.innerHTML = `<li class="tracks__placeholder"><span>Keine Tracks gefunden</span></li>`;
        return;
    }
    els.today.innerHTML = items.slice(0, 3).map((t, i) => {
        const artists = (t.artists || []).map(a => a.name).join(', ');
        const url = t.external_urls?.spotify;
        const name = escapeHtml(t.name);
        return `
            <li class="tracks__item">
                <div>
                    <div class="tracks__rank">№ ${String(i + 1).padStart(2, '0')} / Heute</div>
                    <div class="tracks__name">${name}</div>
                    <div class="tracks__artist">${escapeHtml(artists)}</div>
                </div>
                <div class="tracks__meta">
                    <span>${formatDuration(t.duration_ms)} · POP ${t.popularity ?? '—'}</span>
                    ${url ? `<a class="tracks__link" href="${escapeHtml(url)}" target="_blank" rel="noopener">Anhören →</a>` : ''}
                </div>
            </li>
        `;
    }).join('');
}

function renderArtists(items) {
    if (!items.length) {
        els.grid.innerHTML = `<li class="grid__placeholder"><span>Keine Artists gefunden</span></li>`;
        return;
    }
    els.grid.innerHTML = items.map((a, i) => artistCard(a, i)).join('');
    items.forEach(a => loadTopTracksFor(a.id));
}

function artistCard(a, i) {
    const img = pickImage(a.images, 480);
    const followers = a.followers?.total;
    const genres = (a.genres || []).slice(0, 3);
    const url = a.external_urls?.spotify;

    const imgEl = img
        ? `<img class="card__image" src="${escapeHtml(img)}" alt="${escapeHtml(a.name)}" loading="lazy">`
        : `<div class="card__image card__image--missing">Kein Bild</div>`;

    const genreEls = genres.length
        ? genres.map((g, gi) =>
            `<span class="card__genre${gi === 0 ? ' card__genre--accent' : ''}">${escapeHtml(g)}</span>`
          ).join('')
        : `<span class="card__genres-empty">— keine genres —</span>`;

    return `
        <li class="card" data-artist-id="${escapeHtml(a.id)}">
            ${imgEl}
            <div class="card__head">
                <span class="card__rank">№ ${String(i + 1).padStart(2, '0')}</span>
                ${url
                    ? `<a class="card__name" style="color:inherit;text-decoration:none" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a>`
                    : `<div class="card__name">${escapeHtml(a.name)}</div>`}
            </div>
            <div class="card__stats">
                <div class="card__stat">Follower
                    <span class="card__stat-value">${formatFollowers(followers)}</span>
                </div>
                <div class="card__stat">Popularität
                    <span class="card__stat-value">${a.popularity ?? '—'}<small style="opacity:.5">/100</small></span>
                </div>
            </div>
            <div class="card__genres">${genreEls}</div>
            <div class="card__top" data-top-slot="${escapeHtml(a.id)}">
                <span class="card__top-label">Top 3 Tracks (${MARKET})</span>
                <div class="card__top-loading">Lädt…</div>
            </div>
        </li>
    `;
}

async function loadTopTracksFor(artistId) {
    const slot = document.querySelector(`[data-top-slot="${CSS.escape(artistId)}"]`);
    if (!slot) return;
    try {
        const data = await api({ action: 'artist_top_tracks', id: artistId, market: MARKET });
        const items = (data.items || []).slice(0, 3);
        if (!items.length) {
            slot.innerHTML = `<span class="card__top-label">Top 3 Tracks (${MARKET})</span><div class="card__top-empty">Keine Tracks</div>`;
            return;
        }
        slot.innerHTML = `
            <span class="card__top-label">Top 3 Tracks (${MARKET})</span>
            <ol class="card__top-list">
                ${items.map((t, i) => {
                    const url = t.external_urls?.spotify;
                    const name = escapeHtml(t.name);
                    return `
                        <li class="card__top-item">
                            <span class="card__top-rank">${i + 1}.</span>
                            ${url
                                ? `<a class="card__top-name" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="${name}">${name}</a>`
                                : `<span class="card__top-name" title="${name}">${name}</span>`}
                            <span class="card__top-pop">POP ${t.popularity ?? '—'}</span>
                        </li>
                    `;
                }).join('')}
            </ol>
        `;
    } catch (err) {
        slot.innerHTML = `<span class="card__top-label">Top 3 Tracks (${MARKET})</span><div class="card__top-empty">Fehler: ${escapeHtml(err.message)}</div>`;
    }
}

// ---------- Orchestration ------------------------------------

async function loadTodaysTopTracks() {
    els.today.innerHTML = `<li class="tracks__placeholder"><span>Lädt Top 3 von heute…</span></li>`;
    try {
        const data = await api({
            action: 'search_tracks',
            q:      'year:2026',
            limit:  20,
            market: MARKET,
        });
        const sorted = (data.items || [])
            .filter(t => typeof t.popularity === 'number')
            .sort((a, b) => b.popularity - a.popularity);
        renderTodayTracks(sorted);
    } catch (err) {
        els.today.innerHTML = `<li class="error">Top-3 Fehler: ${escapeHtml(err.message)}</li>`;
    }
}

async function loadArtists(query) {
    els.grid.innerHTML = `<li class="grid__placeholder"><span>Suche „${escapeHtml(query)}“…</span></li>`;
    els.count.textContent = '…';
    try {
        const data = await api({
            action: 'search_artists',
            q:      query,
            limit:  ARTIST_LIMIT,
        });
        const items = (data.items || [])
            .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
        els.count.textContent = `${items.length} / ${fmtNumber.format(data.total ?? 0)}`;
        renderArtists(items);
    } catch (err) {
        els.grid.innerHTML = `<li class="error">Fehler: ${escapeHtml(err.message)}</li>`;
        els.count.textContent = 'Fehler';
    }
}

// ---------- Wire up ------------------------------------------

els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = els.input.value.trim();
    if (q) loadArtists(q);
});

// header meta: date / year
(function setMeta() {
    const now = new Date();
    const date = now.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    document.querySelector('[data-bind="today"]').textContent = date;
    document.querySelector('[data-bind="year"]').textContent = now.getFullYear();
})();

// initial load
loadTodaysTopTracks();
loadArtists(els.input.value.trim() || 'rock');
