(() => {
  'use strict';
  if (window.__ytmsLoaded) return;
  window.__ytmsLoaded = true;
  // Extension reload / re-injection: the old content script is orphaned but
  // its DOM nodes stay on the page, and window.__ytmsLoaded lives in the old
  // isolated world so it cannot stop the new copy. Remove leftovers first.
  document.querySelectorAll('.ytms-toggle, .ytms-bar, .ytms-toast, .ytms-dragbox, .ytms-confirm, style[data-ytms]')
    .forEach(el => el.remove());

  const CARD_SEL = 'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer, ytd-compact-video-renderer, ytd-rich-grid-media, ytd-playlist-panel-video-renderer, yt-lockup-view-model, ytd-playlist-video-list-renderer > *, yt-collection-thumbnail-view-model, ytm-playlist-video-renderer, yt-lockup-metadata-view-model';
  let mode = false;
  let automating = false;
  let cancelled = false;
  const selected = new Map(); // id -> {id, title}
  const selectedCards = new Set(); // exact card elements (duplicates select one only)
  let lastClickedId = null;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  let lastPlaylists = store.get('ytms-last-playlists', []);
  if (!Array.isArray(lastPlaylists) || lastPlaylists.length > 3) {
    lastPlaylists = [];
    store.set('ytms-last-playlists', lastPlaylists);
  }
  let savedMap = store.get('ytms-saved-map', {}); // playlist name -> [videoIds]
  let playlistIds = store.get('ytms-playlist-ids', {}); // playlist name -> list id
  let lastSync = 0;
  async function syncSavedFromPlaylists() {
    if (Date.now() - lastSync < 20000) return;
    lastSync = Date.now();
    const names = [...new Set([...lastPlaylists, ...Object.keys(savedMap)])];
    for (const name of names) {
      const listId = playlistIds[name];
      if (!listId) continue;
      try {
        const res = await fetch('/playlist?list=' + encodeURIComponent(listId), { credentials: 'same-origin' });
        if (!res.ok) continue;
        const html = await res.text();
        if (!/playlistVideoListRenderer|playlistHeaderRenderer/.test(html)) continue;
        const ids = [...new Set([...html.matchAll(/"playlistVideoRenderer":\{"videoId":"([\w-]{11})"/g)].map(m => m[1]))];
        const countMatch = html.match(/"numVideos":(\d+)/);
        const total = countMatch ? +countMatch[1] : null;
        if (total !== null && total > ids.length) {
          // Page only carries the first chunk; merging avoids wiping
          // marks for videos further down a long playlist.
          savedMap[name] = [...new Set([...(savedMap[name] || []), ...ids])];
        } else {
          // Includes the empty-playlist case: deleted means mark gone.
          savedMap[name] = ids;
        }
        store.set('ytms-saved-map', savedMap);
      } catch (e) { /* keep old marks */ }
    }
    refresh();
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function waitFor(fn, timeout = 6000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = fn();
      if (v) return v;
      await sleep(150);
    }
    return null;
  }

  // ---------- UI ----------
  const style = document.createElement('style');
  style.dataset.ytms = '1';
  style.textContent = `
    .ytms-toggle{position:relative;z-index:99999;display:flex;align-items:center;justify-content:center;
      width:40px;height:40px;background:transparent;border:0;border-radius:50%;cursor:pointer;padding:0;margin-right:4px;transition:background .15s ease,transform .15s ease}
    .ytms-toggle:hover{background:rgba(128,128,128,.22)}
    .ytms-toggle:active{transform:scale(.92)}
    .ytms-toggle.on{background:rgba(255,0,51,.28);box-shadow:inset 0 0 0 1.5px rgba(255,51,85,.85)}
    .ytms-toggle svg{width:24px;height:24px;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
    .ytms-toggle.ytms-float{position:fixed;top:8px;right:210px}
    .ytms-bar{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(16px);z-index:99999;display:none;opacity:0;
      align-items:center;gap:6px;background:linear-gradient(180deg,rgba(38,38,42,.92),rgba(18,18,20,.94));backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);color:#fff;border:1px solid rgba(255,255,255,.18);
      border-radius:999px;padding:7px;font:500 13.5px Roboto,"Noto Sans TC",Arial,sans-serif;box-shadow:0 18px 48px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.14);
      max-width:96vw;flex-wrap:wrap;justify-content:center;transition:opacity .22s ease,transform .22s cubic-bezier(.2,.9,.25,1.15)}
    .ytms-bar.show{display:flex;opacity:1;transform:translateX(-50%) translateY(0)}
    .ytms-bar button{background:rgba(255,255,255,.08);color:#f1f1f1;border:1px solid rgba(255,255,255,.06);border-radius:999px;
      padding:8px 14px;font:500 13.5px Roboto,"Noto Sans TC",Arial,sans-serif;cursor:pointer;letter-spacing:.02em;transition:background .15s ease,transform .1s ease,box-shadow .15s ease;white-space:nowrap}
    .ytms-bar button:active{transform:scale(.94)}
    .ytms-bar button:hover{background:rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
    .ytms-bar button.primary{background:linear-gradient(180deg,#ff3355,#e6002e);color:#fff;font-weight:600;border-color:rgba(255,255,255,.22);box-shadow:0 4px 16px rgba(255,0,51,.45),inset 0 1px 0 rgba(255,255,255,.35)}
    .ytms-bar button.primary:hover{background:linear-gradient(180deg,#ff4d6a,#f00032)}
    .ytms-bar button:disabled{opacity:.35;cursor:default;box-shadow:none;filter:grayscale(1)}
    .ytms-bar button.primary:disabled{background:linear-gradient(180deg,#6b6b70,#4a4a4e);color:#cfcfcf}
    .ytms-count{min-width:92px;text-align:center;padding:0 8px;font-weight:600;color:#fff}
    .ytms-count::before{content:"✓ ";color:#ff3355;font-weight:800}
    .ytms-card{position:relative;overflow:visible !important}
    .ytms-card.ytms-sel{outline:5px solid #ff0033;outline-offset:2px;border-radius:12px;box-shadow:0 0 0 1px rgba(255,0,51,.35),0 8px 24px rgba(255,0,51,.18)}
    .ytms-badge{position:absolute;top:6px;left:6px;z-index:2147483647;width:28px;height:28px;border-radius:50%;
      background:linear-gradient(180deg,#ff3355,#c40028);color:#fff;display:none;align-items:center;justify-content:center;border:2.5px solid #fff;
      font:800 15px Roboto,Arial,sans-serif;pointer-events:none;box-shadow:0 3px 10px rgba(0,0,0,.65),0 0 0 1px rgba(0,0,0,.35)}
    .ytms-card.ytms-sel .ytms-badge{display:flex}
    .ytms-toast{position:fixed;left:50%;top:76px;transform:translateX(-50%);z-index:100000;display:none;
      background:rgba(15,15,15,.94);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:12px;
      padding:12px 18px;font:500 15px Roboto,Arial,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.5);
      max-width:92vw;text-align:center}
    .ytms-toast.show{display:block}
    .ytms-toast button{background:#ff0033;color:#fff;border:0;border-radius:999px;padding:7px 16px;
      margin-left:12px;font:600 14px Roboto,Arial,sans-serif;cursor:pointer}
    .ytms-toast button.ghost{background:rgba(255,255,255,.15)}
    .ytms-dragbox{position:fixed;z-index:99998;border:1.5px solid #ff0033;background:rgba(255,0,51,.16);border-radius:6px;pointer-events:none;display:none}
    .ytms-saved{position:absolute;top:8px;right:8px;z-index:50;background:rgba(0,0,0,.72);color:#7dd3fc;
      font:600 11px Roboto,Arial,sans-serif;padding:3px 8px;border-radius:999px;pointer-events:auto;cursor:pointer;display:none}
    .ytms-card.ytms-insaved .ytms-saved{display:block}
  `;
  document.documentElement.appendChild(style);

  const toggleBtn = document.createElement('button');
  toggleBtn.className = 'ytms-toggle';
  toggleBtn.innerHTML = '<svg viewBox="0 0 24 24"><defs><linearGradient id="ytms-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3355"/><stop offset="1" stop-color="#c40028"/></linearGradient></defs><rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="url(#ytms-g)"/><rect x="2.5" y="2.5" width="19" height="9.5" rx="4.5" fill="rgba(255,255,255,.14)"/><path d="M7.6 12.6l2.9 2.9 5.9-6.4" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  toggleBtn.title = '開啟多選模式，點影片選取';
  toggleBtn.classList.add('ytms-float');
  // Newest copy wins: an orphaned older copy may still have timers running,
  // so each toggle carries its birth stamp; older copies remove themselves.
  const OWNER = Date.now();
  toggleBtn.dataset.ytmsOwner = String(OWNER);
  document.body.appendChild(toggleBtn);
  let placeTimer = null;
  function placeToggle() {
    const all = [...document.querySelectorAll('.ytms-toggle')];
    const newest = Math.max(OWNER, ...all.map(el => +el.dataset.ytmsOwner || 0));
    if (newest > OWNER) { // a newer copy took over: clean up and stop
      clearInterval(placeTimer);
      toggleBtn.remove();
      try { bar.remove(); } catch {}
      try { toast.remove(); } catch {}
      style.remove();
      return;
    }
    all.forEach(el => { if (el !== toggleBtn) el.remove(); });
    const end = document.querySelector('ytd-masthead #end, #masthead #end');
    if (!end) return;
    const buttons = end.querySelector('#buttons') || end;
    if (toggleBtn.parentElement === buttons) return;
    const createBtn = [...buttons.children].find(el =>
      /建立|Create/.test(el.textContent || '') || el.querySelector('ytd-topbar-menu-button-renderer, yt-button-shape'));
    toggleBtn.classList.remove('ytms-float');
    if (createBtn) buttons.insertBefore(toggleBtn, createBtn);
    else buttons.insertBefore(toggleBtn, buttons.firstChild);
  }
  placeToggle();
  placeTimer = setInterval(placeToggle, 1500);

  const bar = document.createElement('div');
  bar.className = 'ytms-bar';
  bar.innerHTML = `
    <button data-a="close" title="關閉多選">✕</button>
    <span class="ytms-count">0 已選擇</span>
    <button data-a="all">全選已載入</button>
    <button data-a="invert">反選</button>
    <button data-a="clear">清除</button>
    <button data-a="watchlater">稍後觀看</button>
    <button data-a="remove" style="display:none">從此清單移除</button>
    <button data-a="dedupe" style="display:none">刪除重複影片</button>
    <button data-a="save" class="primary">存到播放清單</button>`;
  document.body.appendChild(bar);

  const toast = document.createElement('div');
  toast.className = 'ytms-toast';
  document.body.appendChild(toast);
  let toastTimer = null;
  function showToast(html, sticky = false) {
    toast.innerHTML = html;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    if (!sticky) toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
  }
  function hideToast() { toast.classList.remove('show'); }

  // ---------- selection ----------
  function videoIdOf(card) {
    const a = card.querySelector('a[href*="/watch?v="], a[href*="watch?v="], a[href*="/shorts/"]');
    if (a) {
      try {
        const u = new URL(a.href, location.origin);
        const id = u.searchParams.get('v') || (u.pathname.match(/\/shorts\/([\w-]{11})/) || [])[1];
        if (id) return id;
      } catch {}
    }
    // New lockup rows may navigate via JS instead of an <a>: fall back to
    // data attributes and the thumbnail image URL (i.ytimg.com/vi/<id>/).
    const d = card.querySelector('[data-video-id]');
    if (d && /^[\w-]{11}$/.test(d.getAttribute('data-video-id') || '')) return d.getAttribute('data-video-id');
    if (/^[\w-]{11}$/.test(card.getAttribute && card.getAttribute('data-video-id') || '')) return card.getAttribute('data-video-id');
    const img = card.querySelector('img[src*="ytimg.com/vi/"], img[src*="ytimg.com/vi_webp/"]');
    const m = img && (img.getAttribute('src') || '').match(/ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\//);
    return m ? m[1] : null;
  }
  function videoIdsIn(el) {
    const ids = new Set();
    el.querySelectorAll('a[href*="/watch?v="], a[href*="/shorts/"]').forEach(a => {
      try {
        const u = new URL(a.href, location.origin);
        const id = u.searchParams.get('v') || (u.pathname.match(/\/shorts\/([\w-]{11})/) || [])[1];
        if (id) ids.add(id);
      } catch {}
    });
    return ids;
  }
  function titleOf(card) {
    const t = card.querySelector('#video-title, a#video-title-link, yt-formatted-string#video-title');
    return (t && (t.getAttribute('title') || t.textContent) || '').trim();
  }
  function cards() {
    const cand = new Set([...document.querySelectorAll(CARD_SEL)].filter(c => videoIdOf(c)));
    // New YouTube layouts rename row tags; derive the row from each watch
    // link too, walking up while the ancestor still holds only this video.
    document.querySelectorAll('a[href*="/watch?v="], a[href*="/shorts/"]').forEach(a => {
      let el = a.closest(CARD_SEL);
      if (!el) {
        el = a;
        for (let i = 0; i < 8 && el.parentElement; i++) {
          const parent = el.parentElement;
          if (parent === document.body || parent.tagName === 'YTD-APP') break;
          if (videoIdsIn(parent).size > 1) break;
          el = parent;
          const r = el.getBoundingClientRect();
          if (r.width > 240 && r.height >= 56) break;
        }
      }
      if (el && videoIdOf(el)) cand.add(el);
    });
    // Keep only outermost single-video cards (drop nested duplicates and
    // containers holding many videos).
    const list = [...cand].filter(c => {
      if (videoIdsIn(c).size !== 1) return false;
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const st = getComputedStyle(c);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      if (location.pathname === '/playlist' &&
          c.closest('ytd-playlist-header-renderer, yt-page-header-renderer, ytd-playlist-sidebar-renderer, ytd-masthead, #masthead')) return false;
      return true;
    });
    const outer = list.filter(c => !list.some(o => o !== c && o.contains(c)));
    if (location.pathname === '/playlist') {
      // Old layout: rows live in ytd-playlist-video-list-renderer; keep
      // only those when present (drops the header info card). New lockup
      // layout has no such container, so fall back to all non-header rows.
      const listed = outer.filter(c => c.closest('ytd-playlist-video-list-renderer'));
      if (listed.length) return listed;
    }
    return outer;
  }
  function durationSecOf(card) {
    const el = card.querySelector('ytd-thumbnail-overlay-time-status-renderer, badge-shape, .badge-shape-wiz__text, .yt-badge-shape__text, span.ytd-thumbnail-overlay-time-status-renderer');
    const m = el && el.textContent.trim().match(/(\d+):(\d{2})(?::(\d{2}))?/);
    if (!m) return 0;
    return m[3] !== undefined ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
  }
  function fmtDur(sec) {
    if (!sec) return '';
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60;
    return h ? `${h}小時${m}分` : m ? `${m}分${s2}秒` : `${s2}秒`;
  }
  let ownPlCache = { key: '', val: false, at: 0 };
  function isOwnPlaylist() {
    const listParam = new URLSearchParams(location.search).get('list') || '';
    if (/^(WL|LL|LM)$/.test(listParam)) return true; // Watch later / Liked / My Mix
    const now = Date.now();
    if (ownPlCache.key === listParam && (ownPlCache.val || now - ownPlCache.at < 5000)) return ownPlCache.val;
    let own = false;
    const header = document.querySelector('ytd-playlist-header-renderer, yt-page-header-renderer, ytd-playlist-sidebar-renderer');
    if (header) {
      if (header.querySelector('[is-editable], [editable="true"]') || header.hasAttribute('is-editable')) own = true;
      if (!own) {
        const btns = [...header.querySelectorAll('button, [role="button"], yt-button-shape')];
        own = btns.some(b => /編輯播放清單|編輯清單|Edit playlist|新增影片|Add videos|播放清單設定|Playlist settings/.test(
          (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')));
      }
    }
    if (!own) {
      // Page data marks the viewed playlist editable only for its owner.
      const html = document.documentElement.innerHTML;
      if (/"isEditable":true/.test(html) && !/"isEditable":false/.test(html)) own = true;
    }
    ownPlCache = { key: listParam, val: own, at: now };
    return own;
  }
  function refresh() {
    let i = 0;
    if (location.pathname === '/playlist') {
      const plName = document.title.replace(/\s*-\s*YouTube\s*$/, '').trim();
      const listParam = new URLSearchParams(location.search).get('list');
      if (plName && listParam && playlistIds[plName] !== listParam) {
        playlistIds[plName] = listParam;
        store.set('ytms-playlist-ids', playlistIds);
      }
    }
    const order = new Map([...selected.keys()].map((id, idx) => [id, idx + 1]));
    document.querySelectorAll('.ytms-sel').forEach(el => {
      if (!selectedCards.has(el) && !selected.has(videoIdOf(el))) el.classList.remove('ytms-sel');
    });
    for (const card of cards()) {
      const id = videoIdOf(card);
      card.classList.add('ytms-card');
      let badge = card.querySelector(':scope > .ytms-badge');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'ytms-badge';
        card.appendChild(badge);
      }
      const on = selectedCards.size ? selectedCards.has(card) : selected.has(id);
      card.classList.toggle('ytms-sel', on);
      if (on) badge.textContent = order.get(id);
      i++;
    }
    const durById = new Map();
    for (const c of cards()) {
      const cid = videoIdOf(c);
      if (selected.has(cid) && !durById.has(cid)) durById.set(cid, durationSecOf(c));
    }
    const totalSec = [...durById.values()].reduce((a,b)=>a+b,0);
    bar.querySelector('.ytms-count').textContent =
      `${selected.size} 已選擇${totalSec ? ' · ' + fmtDur(totalSec) : ''}`;
    bar.querySelector('[data-a="save"]').disabled = !selected.size || automating;
    bar.querySelector('[data-a="watchlater"]').disabled = !selected.size || automating;
    const ownPl = location.pathname === '/playlist' && isOwnPlaylist();
    const rm = bar.querySelector('[data-a="remove"]');
    rm.style.display = ownPl ? '' : 'none';
    rm.disabled = !selected.size || automating;
    const dd = bar.querySelector('[data-a="dedupe"]');
    if (dd) { dd.style.display = ownPl ? '' : 'none'; dd.disabled = automating || !selected.size; }
  }
  function setMode(on) {
    mode = on;
    toggleBtn.classList.toggle('on', on);
    toggleBtn.title = on ? '多選中，點一下關閉' : '開啟多選模式，點影片選取';
    bar.classList.toggle('show', on);
    if (on) { lastSync = 0; syncSavedFromPlaylists(); }
    if (!on) { selected.clear(); selectedCards.clear(); lastClickedId = null; }
    refresh();
  }
  toggleBtn.addEventListener('click', () => { automating = false; setMode(!mode); });

  document.addEventListener('click', e => {
    if (!mode || automating) return;
    if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.target.closest('.ytms-bar, .ytms-toggle, .ytms-toast, .ytms-confirm')) return;
    let card = e.target.closest(CARD_SEL) && cards().find(c => c.contains(e.target)) || cards().find(c => c.contains(e.target));
    if (!card) {
      // Fallback: a watch/shorts link click in multiselect mode must never
      // navigate. Derive the row from the link and select that instead.
      const a = e.target.closest('a[href*="/watch?v="], a[href*="/shorts/"]');
      if (!a) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      let el = a;
      for (let i = 0; i < 8 && el.parentElement; i++) {
        const parent = el.parentElement;
        if (parent === document.body || parent.tagName === 'YTD-APP') break;
        if (videoIdsIn(parent).size > 1) break;
        el = parent;
        const r = el.getBoundingClientRect();
        if (r.width > 240 && r.height >= 56) break;
      }
      card = el;
    }
    const id = videoIdOf(card);
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.shiftKey && lastClickedId) {
      const list = cards();
      const ids = list.map(videoIdOf);
      const a = ids.indexOf(lastClickedId), b = ids.indexOf(id);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        for (let k = lo; k <= hi; k++) {
          if (!selected.has(ids[k])) selected.set(ids[k], { id: ids[k], title: titleOf(list[k]) });
          selectedCards.add(list[k]);
        }
        refresh();
        return;
      }
    }
    if (selectedCards.has(card)) {
      selectedCards.delete(card);
      if (![...selectedCards].some(c => videoIdOf(c) === id)) selected.delete(id);
    } else {
      selectedCards.add(card);
      if (!selected.has(id)) selected.set(id, { id, title: titleOf(card) });
    }
    lastClickedId = id;
    refresh();
  }, true);

  // drag box select
  const dragBox = document.createElement('div');
  dragBox.className = 'ytms-dragbox';
  document.body.appendChild(dragBox);
  let dragStart = null, dragMoved = false, suppressClick = false;
  document.addEventListener('mousedown', e => {
    if (!mode || automating || e.button !== 0) return;
    if (e.target.closest('.ytms-bar, .ytms-toggle, .ytms-toast, .ytms-confirm')) return;
    e.preventDefault(); // stop YouTube text-selection / playlist reorder drag
    document.body.style.userSelect = 'none';
    if (window.getSelection) window.getSelection().removeAllRanges();
    dragStart = { x: e.clientX, y: e.clientY };
    dragMoved = false;
  }, true);
  document.addEventListener('mousemove', e => {
    if (!dragStart) return;
    e.preventDefault();
    const dx = Math.abs(e.clientX - dragStart.x), dy = Math.abs(e.clientY - dragStart.y);
    if (dx < 8 && dy < 8) return;
    dragMoved = true;
    const x = Math.min(e.clientX, dragStart.x), y = Math.min(e.clientY, dragStart.y);
    Object.assign(dragBox.style, { display: 'block', left: x + 'px', top: y + 'px', width: dx + 'px', height: dy + 'px' });
  }, true);
  document.addEventListener('mouseup', e => {
    if (!dragStart) return;
    const wasDrag = dragMoved;
    document.body.style.userSelect = '';
    dragStart = null; dragMoved = false;
    dragBox.style.display = 'none';
    if (!wasDrag) return;
    if (window.getSelection) window.getSelection().removeAllRanges();
    suppressClick = true;
    setTimeout(() => suppressClick = false, 300);
    const bx = parseFloat(dragBox.style.left) || 0, by = parseFloat(dragBox.style.top) || 0;
    const box = { x1: bx, y1: by,
                  x2: bx + (parseFloat(dragBox.style.width) || 0),
                  y2: by + (parseFloat(dragBox.style.height) || 0) };
    for (const card of cards()) {
      const r = card.getBoundingClientRect();
      if (r.right >= box.x1 && r.left <= box.x2 && r.bottom >= box.y1 && r.top <= box.y2) {
        const id = videoIdOf(card);
        if (id) { if (!selected.has(id)) selected.set(id, { id, title: titleOf(card) }); selectedCards.add(card); }
      }
    }
    refresh();
  }, true);

  document.addEventListener('dragstart', e => {
    if (mode && !e.target.closest('.ytms-bar, .ytms-toggle')) e.preventDefault();
  }, true);

  // keep highlights after YouTube rerenders / SPA navigation
  setInterval(() => { if (mode) refresh(); }, 1200);
  setInterval(() => { if (mode) syncSavedFromPlaylists(); }, 30000);

  // ---------- native menu automation ----------
  function findCard(id) {
    return cards().find(c => videoIdOf(c) === id) || null;
  }
  function visibleMenuItems() {
    const items = [...document.querySelectorAll(
      'yt-list-item-view-model, ytd-menu-service-item-renderer, tp-yt-paper-item, [role="menuitem"], ytd-menu-navigation-item-renderer'
    )];
    return items.filter(el => el.getClientRects().length && (el.innerText || '').trim());
  }
  let lastMenuDebug = '';

  function menuButtonOf(card) {
    const btns = [...card.querySelectorAll('button, yt-icon-button, [role="button"]')].filter(b =>
      !/稍後觀看|加入待播|Watch later|Add to queue|BLOCKLIST/i.test(b.getAttribute('aria-label') || b.textContent || ''));
    return btns.find(b => /其他動作|More actions|更多動作|動作選單|選單/.test(b.getAttribute('aria-label') || '')) ||
      btns[btns.length - 1] || null;
  }

  async function openMenuAndClick(card, texts) {
    card.scrollIntoView({ block: 'center' });
    await sleep(350);
    const btn = menuButtonOf(card);
    if (!btn) { lastMenuDebug = '找不到影片的 ⋮ 按鈕'; return false; }
    for (const type of ['mousedown', 'mouseup', 'click']) {
      btn.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
    }
    await sleep(900);
    const item = await waitFor(() =>
      visibleMenuItems().find(el => {
        const txt = el.innerText || el.textContent || '';
        if (/稍後觀看|Watch later/.test(txt) && !texts.some(t => /稍後觀看|Watch later/.test(t))) return false;
        return texts.some(t => txt.includes(t));
      }), 4000);
    if (!item) {
      lastMenuDebug = '選單項目：' + (visibleMenuItems()
        .map(el => (el.innerText || '').split('\n')[0].trim()).filter(Boolean).slice(0, 8).join('、') || '（一個都沒看到）');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return false;
    }
    item.click();
    return true;
  }
  function playlistOptions() {
    const items = [...document.querySelectorAll(
      'ytd-playlist-add-to-option-renderer, yt-list-item-view-model, ytd-add-to-playlist-renderer tp-yt-paper-item'
    )];
    return items.filter(el => el.getClientRects().length).map(el => {
      const lines = (el.innerText || el.textContent || '').split('\n').map(t => t.trim()).filter(Boolean);
      const name = lines[0] || '';
      // YouTube's new dialog shows state only as a filled/outline bookmark
      // icon (no aria), so read the icon path too: the filled bookmark is a
      // single short subpath, the outline one has a second inner subpath.
      const paths = [...el.querySelectorAll('svg path')].map(p => p.getAttribute('d') || '');
      const filledBookmark = paths.some(d =>
        /^M17[ ,]3/.test(d) && (d.match(/z/gi) || []).length === 1);
      const checked = filledBookmark ||
        !!el.querySelector('[aria-pressed="true"], [aria-checked="true"], tp-yt-paper-checkbox[checked]') ||
        el.hasAttribute('checked') || el.getAttribute('aria-selected') === 'true';
      const sig = paths.join('|') + '#' +
        [...el.querySelectorAll('[aria-pressed], [aria-checked]')]
          .map(n => n.getAttribute('aria-pressed') || n.getAttribute('aria-checked')).join(',');
      return { el, name, checked, lines, sig };
    }).filter(o => o.name && !/建立新|新增播放清單|Create new/i.test(o.name) &&
      (o.lines.some(l => /私人|公開|不公開|Private|Public|Unlisted/.test(l)) ||
       o.el.closest('ytd-add-to-playlist-renderer, tp-yt-paper-dialog, [role="dialog"]')));
  }
  async function closeDialog() {
    const dlg = document.querySelector('ytd-add-to-playlist-renderer');
    const closeBtn = dlg && dlg.querySelector('button[aria-label*="關閉"], button[aria-label*="Close"], #close-button button, yt-icon-button#close-button');
    if (closeBtn) closeBtn.click();
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(500);
  }

  async function bulkWatchLater() {
    const ids = [...selected.keys()];
    automating = true; cancelled = false; refresh();
    let done = 0, fail = 0;
    for (const id of ids) {
      if (cancelled) break;
      showToast(`正在加入稍後觀看… ${done + fail + 1} / ${ids.length}<button class="ghost" id="ytms-cancel">取消</button>`, true);
      bindCancel();
      const card = findCard(id);
      const ok = card && await openMenuAndClick(card, ['儲存至稍後觀看', '儲存到稍後觀看', 'Save to Watch later', '稍後觀看']);
      if (ok) done++; else fail++;
      await sleep(700);
    }
    automating = false; refresh();
    if (cancelled) showToast(`已取消，完成 ${done} 支`);
    else if (fail) showToast(`有 ${fail} 支沒加入稍後觀看，再試一次`, true);
    else hideToast();
    if (!cancelled && !fail) { selected.clear(); selectedCards.clear(); refresh(); }
  }

  function bindCancel() {
    const b = toast.querySelector('#ytms-cancel');
    if (b) b.onclick = () => { cancelled = true; };
  }

  async function openPlaylistDialog(card) {
    const opened = await openMenuAndClick(card,
      ['儲存至播放清單', '儲存到播放清單', 'Save to playlist', '儲存至清單']);
    if (!opened) return null;
    return waitFor(() => {
      const o = playlistOptions();
      return o.length ? o : null;
    }, 5000);
  }



  function innertubeConfig() {
    const html = document.documentElement.innerHTML;
    const key = (html.match(/"INNERTUBE_API_KEY":"([^"]+)"/) || [])[1];
    const clientVersion = (html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) || [])[1] ||
      (html.match(/"clientVersion":"([\d.]+)"/) || [])[1] || '2.20241201.00.00';
    return { key, clientVersion };
  }

  async function sapisidHash() {
    const m = document.cookie.match(/(?:^|; )SAPISID=([^;]+)/) ||
              document.cookie.match(/(?:^|; )__Secure-3PAPISID=([^;]+)/);
    if (!m) return null;
    const ts = Math.floor(Date.now() / 1000);
    const data = new TextEncoder().encode(`${ts} ${m[1]} https://www.youtube.com`);
    const buf = await crypto.subtle.digest('SHA-1', data);
    const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    return `SAPISIDHASH ${ts}_${hex}`;
  }


  function capturePlaylistId(name, el) {
    if (!name || !el) return null;
    // innerHTML misses the row's own attributes; the PL id often lives
    // there (or on an ancestor), so scan outerHTML up a few levels.
    // Only the row itself: an ancestor dialog contains every playlist,
    // and grabbing the first PL id there could save to the wrong list.
    const ids = [...new Set([...(el.outerHTML || '').matchAll(/PL[\w-]{10,}/g)].map(m => m[0]))];
    if (ids.length === 1) {
      playlistIds[name] = ids[0];
      store.set('ytms-playlist-ids', playlistIds);
      return ids[0];
    }
    return null;
  }
  async function resolvePlaylistId(name) {
    if (playlistIds[name]) return playlistIds[name];
    try {
      const res = await fetch('/feed/playlists', { credentials: 'same-origin' });
      if (!res.ok) return null;
      const html = await res.text();
      const needle = '"text":' + JSON.stringify(name);
      let idx = html.indexOf(needle);
      while (idx !== -1) {
        const win = html.slice(Math.max(0, idx - 1500), idx + 1500);
        const found = [...new Set([...win.matchAll(/"playlistId":"(PL[\w-]{10,})"/g)].map(m => m[1]))];
        if (found.length === 1) {
          playlistIds[name] = found[0];
          store.set('ytms-playlist-ids', playlistIds);
          return found[0];
        }
        idx = html.indexOf(needle, idx + 1);
      }
    } catch (e) { /* fall through to slow path */ }
    return null;
  }
  let lastSkipped = 0;
  let lastFastError = '';
  async function fastAddToPlaylist(playlistName, videoIds) {
    if (videoIds.length > 20) {
      let any = false;
      for (let i = 0; i < videoIds.length; i += 20) {
        if (await fastAddToPlaylist(playlistName, videoIds.slice(i, i + 20))) any = true;
      }
      return any;
    }
    const listId = playlistIds[playlistName] || await resolvePlaylistId(playlistName);
    if (!listId) { lastFastError='找不到清單ID'; return false; }
    if (!videoIds.length) return false;
    const auth = await sapisidHash();
    if (!auth) { lastFastError='沒有登入憑證'; return false; }
    const { key, clientVersion } = innertubeConfig();
    if (!key) { lastFastError='找不到API key'; return false; }
    try {
      const res = await fetch(`/youtubei/v1/browse/edit_playlist?key=${key}&prettyPrint=false`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': auth,
          'X-Origin': 'https://www.youtube.com',
          'X-Goog-AuthUser': '0'
        },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion } },
          playlistId: listId,
          actions: videoIds.map(id => ({ action: 'ACTION_ADD_VIDEO', addedVideoId: id }))
        })
      });
      const json = await res.json().catch(() => null);
      const ok = json && (json.status === 'STATUS_SUCCEEDED' || json.playlistEditResults);
      if (!ok && videoIds.length > 1) {
        // Big batch (e.g. 66) or a private/deleted video can fail the
        // whole request: split in half and retry, down to singles.
        const mid = Math.ceil(videoIds.length / 2);
        const a = await fastAddToPlaylist(playlistName, videoIds.slice(0, mid));
        const b = await fastAddToPlaylist(playlistName, videoIds.slice(mid));
        return a || b;
      }
      if (!ok) { lastSkipped++; lastFastError='YouTube回應 '+(res.status)+' '+((json&&json.error&&json.error.message)||''); }
      return !!ok;
    } catch (e) { return false; }
  }

  async function bulkSaveToPlaylist(presetNames = null) {
    try { await bulkSaveInner(presetNames); }
    catch (err) { showToast('存的時候出錯：' + err.message, true); }
    finally { automating = false; refresh(); }
  }
  async function bulkSaveInner(presetNames = null) {
    const ids = [...selected.keys()];
    automating = true; cancelled = false; refresh();
    let done = 0, fail = 0;
    let chosenNames = presetNames && presetNames.length ? [...presetNames] : null;

    // first video: user ticks playlist(s) in YouTube's own dialog
    let startIdx = 0;
    if (!chosenNames) {
      const firstCard = findCard(ids[0]);
      // open the native ⋮ menu only; user chooses the next step themselves
      let opts = null;
      if (firstCard) {
        firstCard.scrollIntoView({ block: 'center' });
        await sleep(350);
        const btn = menuButtonOf(firstCard);
        if (btn) {
          for (const type of ['mousedown', 'mouseup', 'click']) {
            btn.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
          }
          opts = await waitFor(() => {
            const o = playlistOptions();
            return o.length ? o : null;
          }, 60000);
        } else lastMenuDebug = '找不到影片的 ⋮ 按鈕';
      }
      if (!opts) {
        automating = false; refresh();
        showToast('打不開播放清單視窗，存失敗。' + lastMenuDebug, true);
        return;
      }
      const clickedNames = new Set();
      let lastClickAt = 0;
      const clickTracker = e => {
        const row = e.target.closest && e.target.closest('yt-list-item-view-model, ytd-playlist-add-to-option-renderer');
        if (!row) return;
        const name = (row.innerText || '').split('\n').map(t => t.trim()).filter(Boolean)[0];
        if (!name || /新增播放清單|建立新/.test(name)) return;
        if (clickedNames.has(name)) clickedNames.delete(name); else clickedNames.add(name);
        lastClickAt = Date.now();
        capturePlaylistId(name, row);
      };
      document.addEventListener('click', clickTracker, true);
      const go = await new Promise(resolve => {
        const iv = setInterval(() => {
          if (clickedNames.size && Date.now() - lastClickAt > 1200) { clearInterval(iv); resolve(true); }
          else if (!playlistOptions().length && !clickedNames.size) { clearInterval(iv); resolve(false); }
        }, 300);
      });
      document.removeEventListener('click', clickTracker, true);
      if (!go) { await closeDialog(); automating = false; refresh(); hideToast(); return; }
      chosenNames = [...clickedNames];
      await closeDialog();
      await sleep(700);
      if (!chosenNames.length) {
        automating = false; refresh();
        showToast('沒偵測到你勾的清單，請再試一次', true);
        return;
      }
      done++; recordSaved(chosenNames, ids[0]);
      startIdx = 1;
    }

    lastSkipped = 0;
    if (ids.length > startIdx) {
      const rest = ids.slice(startIdx);
      let allFast = true;
      for (const nm of chosenNames) {
        if (!(await fastAddToPlaylist(nm, rest))) allFast = false;
      }
      if (allFast) {
        rest.forEach(id => recordSaved(chosenNames, id));
        done += rest.length;
        startIdx = ids.length;
      } else if (lastFastError) {
        showToast('快速存失敗（'+lastFastError+'），改用逐支存', true);
        await sleep(1500);
      }
    }
    for (let idx = startIdx; idx < ids.length; idx++) {
      if (cancelled) break;
      const card = findCard(ids[idx]);
      if (!card) { fail++; continue; }
      showToast(`正在存到「${chosenNames.join('、')}」… ${idx + 1} / ${ids.length}<button class="ghost" id="ytms-cancel">取消</button>`, true);
      bindCancel();
      let savedAny = false;
      for (let attempt = 0; attempt < 2 && !savedAny; attempt++) {
        if (attempt) await sleep(1200);
        const c2 = findCard(ids[idx]) || card;
        const opts = await openPlaylistDialog(c2);
        if (!opts) { await closeDialog(); await sleep(600); continue; }
        for (const name of chosenNames) {
          const opt = playlistOptions().find(o => o.name === name);
          if (!opt) continue;
          if (!opt.checked) {
            const btn = opt.el.querySelector('button, [role="button"]');
            (btn || opt.el).click();
            await sleep(1000);
          }
          savedAny = true;
        }
        await closeDialog();
        await sleep(900);
      }
      if (savedAny) { done++; recordSaved(chosenNames, ids[idx]); } else fail++;
    }
    if (chosenNames && chosenNames.length && done) {
      lastPlaylists = chosenNames;
      store.set('ytms-last-playlists', lastPlaylists);
    }
    automating = false; refresh();
    if (!cancelled) {
      if (fail) showToast(`有 ${fail} 支沒存進去，再試一次`, true);
      else if (lastSkipped) { showToast(`完成，略過 ${lastSkipped} 支（私人或已刪除）`); selected.clear(); selectedCards.clear(); refresh(); }
      else { hideToast(); selected.clear(); selectedCards.clear(); refresh(); }
    } else if (done) showToast(`已取消，完成 ${done} 支`);
  }

  function recordSaved(names, id) {
    for (const name of names || []) {
      savedMap[name] = savedMap[name] || [];
      if (!savedMap[name].includes(id)) savedMap[name].push(id);
    }
    store.set('ytms-saved-map', savedMap);
  }

  async function bulkRemoveFromPlaylist() {
    const ids = [...selected.keys()];
    automating = true; cancelled = false; refresh();
    let done = 0, fail = 0;
    const listParam = new URLSearchParams(location.search).get('list');
    if (listParam) {
      
      const auth = await sapisidHash();
      const { key, clientVersion } = innertubeConfig();
      if (auth && key) {
        try {
          const res = await fetch(`/youtubei/v1/browse/edit_playlist?key=${key}&prettyPrint=false`, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'Authorization': auth,
              'X-Origin': 'https://www.youtube.com', 'X-Goog-AuthUser': '0' },
            body: JSON.stringify({
              context: { client: { clientName: 'WEB', clientVersion } },
              playlistId: listParam,
              actions: ids.map(id => ({ action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID', removedVideoId: id }))
            })
          });
          const json = await res.json().catch(() => null);
          if (!json || !(json.status === 'STATUS_SUCCEEDED' || json.playlistEditResults)) {
            showToast(`快速移除失敗（${res.status}）：${JSON.stringify(json).slice(0, 160)}，改慢慢移除`, true);
            await sleep(6000);
          }
          if (json && (json.status === 'STATUS_SUCCEEDED' || json.playlistEditResults)) {
            ids.forEach(id => {
              selected.delete(id);
              const c = findCard(id); if (c) c.remove();
              for (const name of Object.keys(savedMap)) savedMap[name] = savedMap[name].filter(v => v !== id);
            });
            store.set('ytms-saved-map', savedMap);
            automating = false; refresh(); hideToast();
            return;
          }
        } catch (e) { /* fall through to slow remove */ }
      }
    }
    for (const id of ids) {
      if (cancelled) break;
      showToast(`正在從清單移除… ${done + fail + 1} / ${ids.length}<button class="ghost" id="ytms-cancel">取消</button>`, true);
      bindCancel();
      const card = findCard(id);
      const ok = card && await openMenuAndClick(card,
        ['從播放清單中移除', '從播放清單移除', '從此播放清單中移除', '從此播放清單移除', 'Remove from playlist', '從清單中移除', '從清單移除', '移除']);
      if (ok) {
        done++; selected.delete(id);
        const c2 = findCard(id); if (c2) c2.remove();
        for (const name of Object.keys(savedMap)) savedMap[name] = savedMap[name].filter(v => v !== id);
        store.set('ytms-saved-map', savedMap);
      } else fail++;
      await sleep(800);
    }
    automating = false; refresh();
    if (cancelled) showToast(`已取消，移除 ${done} 支`);
    else if (fail) showToast(`有 ${fail} 支沒移除掉。` + lastMenuDebug, true);
    else hideToast();
  }


  async function dedupePlaylist() {
    const listParam = new URLSearchParams(location.search).get('list');
    if (!listParam) return;
    const auth = await sapisidHash();
    const { key, clientVersion } = innertubeConfig();
    if (!auth || !key) { showToast('刪除重複失敗：拿不到登入資訊', true); return; }
    automating = true; refresh();
    showToast('正在檢查重複影片…', true);
    // Fetch playlist entries with correct per-occurrence setVideoId.
    let entries = [];
    try {
      const res = await fetch(`/youtubei/v1/browse?key=${key}&prettyPrint=false`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Authorization': auth,
          'X-Origin': 'https://www.youtube.com', 'X-Goog-AuthUser': '0' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion } },
          browseId: 'VL' + listParam
        })
      });
      const text = await res.text();
      const tokens = [...text.matchAll(/"(videoId|setVideoId)":"([\w\-=]+)"/g)];
      let lastId = null;
      for (const t of tokens) {
        if (t[1] === 'videoId' && t[2].length === 11) lastId = t[2];
        else if (t[1] === 'setVideoId' && lastId) { entries.push({ id: lastId, setId: t[2] }); lastId = null; }
      }
    } catch (e) { /* handled below */ }
    // Dedupe entries themselves (same setId may appear twice in payload).
    const seenSet = new Set();
    entries = entries.filter(e => !seenSet.has(e.setId) && seenSet.add(e.setId));
    const seen = new Set(), dupes = [];
    for (const e of entries) {
      if (seen.has(e.id)) dupes.push(e); else seen.add(e.id);
    }
    automating = false; refresh();
    if (!entries.length) { showToast('刪除重複失敗：讀不到清單資料', true); return; }
    if (!dupes.length) { showToast('沒有找到重複影片'); return; }
    if (!await askConfirm(`找到 ${dupes.length} 支重複影片，每支保留第一部、刪掉後面的重複，確定嗎？`)) return;
    automating = true; refresh();
    let ok = false;
    try {
      const res = await fetch(`/youtubei/v1/browse/edit_playlist?key=${key}&prettyPrint=false`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Authorization': auth,
          'X-Origin': 'https://www.youtube.com', 'X-Goog-AuthUser': '0' },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion } },
          playlistId: listParam,
          actions: dupes.map(d => ({ action: 'ACTION_REMOVE_VIDEO', removedVideoId: d.id, setVideoId: d.setId }))
        })
      });
      const json = await res.json().catch(() => null);
      ok = !!(json && (json.status === 'STATUS_SUCCEEDED' || json.playlistEditResults));
      if (!ok) showToast(`刪除重複失敗（${res.status}）：${JSON.stringify(json).slice(0,180)}`, true);
    } catch (e) { showToast('刪除重複失敗', true); }
    automating = false; refresh();
    if (ok) {
      // Remove duplicate cards from view instantly.
      const seen2 = new Set();
      for (const c of cards()) {
        const id = videoIdOf(c);
        if (seen2.has(id)) c.remove(); else seen2.add(id);
      }
      showToast(`已刪除 ${dupes.length} 支重複影片`);
    }
  }

  function askConfirm(msg) {
    return new Promise(resolve => {
      const ov = document.createElement('div');
      ov.className = 'ytms-confirm';
      ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center';
      ov.innerHTML = '<div style="background:#212121;color:#fff;border-radius:14px;padding:22px;max-width:340px;font-size:15px;line-height:1.6;box-shadow:0 12px 40px rgba(0,0,0,.5)"><div class="ytms-confirm-msg"></div><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px"><button class="ytms-no" style="background:#3d3d3d;color:#fff;border:0;border-radius:999px;padding:9px 18px;cursor:pointer;font-size:14px">取消</button><button class="ytms-yes" style="background:#ff0033;color:#fff;border:0;border-radius:999px;padding:9px 18px;cursor:pointer;font-size:14px">確定</button></div></div>';
      ov.querySelector('.ytms-confirm-msg').textContent = msg;
      document.body.appendChild(ov);
      const done = v => { ov.remove(); resolve(v); };
      ov.querySelector('.ytms-yes').onclick = () => done(true);
      ov.querySelector('.ytms-no').onclick = () => done(false);
      ov.onclick = e => { if (e.target === ov) done(false); };
    });
  }
  bar.addEventListener('click', async e => {
    const btn = e.target.closest('button[data-a]');
    if (!btn || btn.disabled) return;
    const a = btn.dataset.a;
    if (a === 'close') setMode(false);
    else if (a === 'clear') { selected.clear(); selectedCards.clear(); refresh(); }
    else if (a === 'all') {
      for (const c of cards()) {
        const id = videoIdOf(c);
        if (id) { if (!selected.has(id)) selected.set(id, { id, title: titleOf(c) }); selectedCards.add(c); }
      }
      refresh();
    } else if (a === 'invert') {
      for (const c of cards()) {
        const id = videoIdOf(c);
        if (!id) continue;
        if (selectedCards.has(c)) { selectedCards.delete(c); if (![...selectedCards].some(x=>videoIdOf(x)===id)) selected.delete(id); }
        else { selectedCards.add(c); if (!selected.has(id)) selected.set(id, { id, title: titleOf(c) }); }
      }
      refresh();
    } else if (a === 'quicksave') bulkSaveToPlaylist(lastPlaylists);
    else if (a === 'copy') {
      const links = [...selected.keys()].map(id => `https://www.youtube.com/watch?v=${id}`).join('\n');
      try { await navigator.clipboard.writeText(links); showToast(`已複製 ${selected.size} 個連結`); }
      catch { showToast('複製失敗，瀏覽器擋住了'); }
    } else if (a === 'watchlater') bulkWatchLater();
    else if (a === 'remove') {
      if (await askConfirm(`確定把選中的 ${selected.size} 支影片從這個播放清單移除嗎？`)) bulkRemoveFromPlaylist();
    }
    else if (a === 'dedupe') dedupePlaylist();
    else if (a === 'save') bulkSaveToPlaylist();
  });

  refresh();
})();
