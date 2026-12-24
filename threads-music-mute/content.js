(() => {
  'use strict';
  if (window.__threadsMusicMute) return;
  window.__threadsMusicMute = true;

  // v1.1.4: NO added UI at all. Only fix the native Threads speaker /
  // music row. Robustness rethink after real-Chrome testing showed
  // unmute never restored sound:
  //  - ONE global mute state (only one music track plays at a time),
  //    so React re-renders can never desync per-post/per-row state.
  //  - Mute ONLY via media.muted = true; volume is never set to 0,
  //    so there is no volume-restore step that can fail.
  //  - Unmute does not block the native click; it clears every mute
  //    enforcement, unmutes EVERY media element, and if nothing is
  //    playing shortly after, re-clicks the native row (bypassing our
  //    own handler) so Threads itself restarts playback, unmuted.

  let globalMuted = false;
  let currentRow = null;      // last music row the user interacted with
  let bypassClick = false;    // our own programmatic re-click
  let enforceTimer = null;    // interval re-applying mute/unmute for 2s
  let iconMode = null;
  let origTitle = null;

  // ---------- find the native music row from a click target ----------
  function rowText(el) {
    return ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  }

  function looksLikeMusicRow(el) {
    if (!el || el.nodeType !== 1) return false;
    const label = (el.getAttribute && (el.getAttribute('aria-label') || '')) || '';
    const text = rowText(el);
    const hasSvg = !!(el.querySelector && el.querySelector('svg'));
    if (!hasSvg) return false;
    if (/(音樂|歌曲|音訊|music|audio)/i.test(label)) {
      return text.length <= 120;
    }
    if (text.length < 3 || text.length > 90) return false;
    if (!/[-–—·]/.test(text)) return false;
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (r && r.width > 0 && (r.width < 70 || r.width > 680 || r.height < 14 || r.height > 60)) {
      return false;
    }
    if (el.querySelectorAll && el.querySelectorAll('svg').length > 2) return false;
    return true;
  }

  function findMusicRow(target) {
    let el = target && target.nodeType === 1 ? target : target && target.parentElement;
    let best = null;
    for (let depth = 0; el && depth < 7; depth++, el = el.parentElement) {
      if (looksLikeMusicRow(el)) { best = el; break; }
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (r && r.height > 220) break;
    }
    return best;
  }

  function postContainer(row) {
    return (row && row.closest && row.closest('article')) || (row && row.parentElement) || row;
  }

  function allMedia() {
    return Array.from(document.querySelectorAll('audio, video'));
  }

  function mediaSrc(m) {
    return (m && (m.currentSrc || m.src)) || '';
  }

  function mediaForRow(row) {
    const post = postContainer(row);
    let list = post && post.querySelectorAll
      ? Array.from(post.querySelectorAll('audio, video'))
      : [];
    if (!list.length) {
      // Music element may live outside the article (global player).
      // Only take media that is actually audible right now and is not
      // inside a different post, so feed videos are never muted.
      const all = allMedia();
      list = all.filter((m) => {
        if (m.paused || m.ended || m.muted) return false;
        const art = m.closest ? m.closest('article') : null;
        return !art || art === post;
      });
      if (!list.length) list = all.filter((m) => m.tagName === 'AUDIO' && !m.paused && !m.ended);
    }
    return list;
  }

  function anyPlaying() {
    return allMedia().some((m) => !m.paused && !m.ended);
  }

  // ---------- icon (unchanged from v1.1.3) ----------
  const ICON_WAVES = '<path data-tmm="waves" fill="#fff" stroke="none" d="' +
    'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05' +
    'c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71' +
    's-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>';
  const ICON_SLASH = '<path data-tmm="slash" fill="#fff" stroke="none" d="' +
    'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm' +
    '2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12' +
    'c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71z' +
    'M4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25' +
    'c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81' +
    'L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';

  function reflect(row) {
    if (!row || !row.querySelector) return;
    const svg = row.querySelector('svg');
    if (svg) {
      const mode = globalMuted ? 'slash' : 'waves';
      const marked = svg.querySelectorAll('[data-tmm="' + mode + '"]').length;
      const total = svg.querySelectorAll('path').length;
      if (!(marked === 1 && total === 1)) {
        if (svg.setAttribute) svg.setAttribute('viewBox', '0 0 24 24');
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        svg.innerHTML = mode === 'waves' ? ICON_WAVES : ICON_SLASH;
      }
      iconMode = mode;
      if (svg.style) {
        svg.style.opacity = globalMuted ? '0.65' : '1';
        svg.style.filter = '';
        svg.style.color = '#fff';
      }
    }
    if (row.setAttribute) {
      if (globalMuted) row.setAttribute('title', '已靜音，點一下取消靜音');
      else if (origTitle) row.setAttribute('title', origTitle);
      else row.removeAttribute('title');
    }
  }

  // ---------- enforcement: re-apply state to new/swapped media ----------
  function stopEnforcement() {
    if (enforceTimer) { clearInterval(enforceTimer); enforceTimer = null; }
  }

  function enforceFor2s(applyFn) {
    stopEnforcement();
    applyFn();
    const started = Date.now();
    enforceTimer = setInterval(() => {
      applyFn();
      if (Date.now() - started >= 2000) stopEnforcement();
    }, 100);
  }

  // Map of muted element -> the src it had when muted. Threads reuses
  // media elements for later posts/videos; if the src changes, that
  // element is no longer the muted music and must get its sound back.
  const mutedEls = new Map(); // element -> {src, duration} when muted
  function rememberMuted(m) {
    mutedEls.set(m, { src: mediaSrc(m), duration: m.duration || 0 });
  }
  function srcChanged(m) {
    if (!mutedEls.has(m)) return false;
    const rec = mutedEls.get(m);
    if (mediaSrc(m) !== rec.src) return true;
    // Same blob: URL reused for different media: duration gives it away.
    return !!(rec.duration && m.duration &&
      Math.abs(m.duration - rec.duration) > 1);
  }
  function releaseIfReused(m) {
    if (!srcChanged(m)) return false;
    mutedEls.delete(m);
    try { m.muted = false; } catch (e) {}
    // v1.4.1: do NOT clear globalMuted here. The music element being
    // reused for a later video is exactly when the rescue below must
    // stay armed; clearing it (v1.4.0) stopped the unmute-button
    // rescue before it could clear Threads' global mute, so the
    // next video came back silent. Only the user clicking the music
    // row again ends the muted state.
    return true;
  }

  function applyMute() {
    // Only the music in THIS post. Videos elsewhere keep their sound.
    mediaForRow(currentRow).forEach((m) => {
      if (releaseIfReused(m)) return;
      try { m.muted=false; if(!m.paused) m.pause(); rememberMuted(m); } catch (e) {}
    });
  }

  function applyUnmute() {
    mutedEls.forEach((src, m) => { try { m.muted = false; } catch (e) {} });
    mutedEls.clear();
    mediaForRow(currentRow).forEach((m) => { try { m.muted = false; } catch (e) {} });
  }

  function resumeIfSilent(row) {
    setTimeout(() => {
      if (globalMuted) return;
      if (anyPlaying()) return;
      // Try resuming existing media first.
      let resumed = false;
      mediaForRow(row).forEach((m) => {
        if (m.paused && !m.ended && m.play) {
          try {
            const p = m.play();
            if (p && p.catch) p.catch(() => {});
            resumed = true;
          } catch (e) { /* ignore */ }
        }
      });
      setTimeout(() => {
        if (globalMuted || anyPlaying()) return;
        // Nothing playing and nothing resumable (media removed/ended):
        // click the native row ourselves, bypassing our handler, so
        // Threads restarts the music. Enforcement keeps it unmuted.
        const target = (row && row.isConnected) ? row : currentRow;
        if (target && target.click) {
          bypassClick = true;
          try { target.click(); } catch (e) { /* ignore */ }
          bypassClick = false;
          applyUnmute();
        }
      }, resumed ? 300 : 0);
    }, 300);
  }

  function doMute(row) {
    globalMuted = true;
    currentRow = row;
    enforceFor2s(applyMute);
    reflect(row);
  }

  function doUnmute(row) {
    globalMuted = false;
    currentRow = row;
    stopEnforcement();
    enforceFor2s(applyUnmute);
    reflect(row);
    resumeIfSilent(row);
  }

  function toggleRow(row) {
    if (globalMuted) doUnmute(row);
    else doMute(row);
  }

  // ---------- native speaker click ----------
  document.addEventListener('click', (e) => {
    if (bypassClick) return; // our own re-click: let Threads handle it
    const row = findMusicRow(e.target);
    if (!row) return;
    if (currentRow !== row) {
      currentRow = row;
      origTitle = row.getAttribute ? row.getAttribute('title') : null;
    }
    if (globalMuted) {
      // UNMUTE: do not block the native click at all. Clear all mute
      // enforcement, unmute everything, let Threads' handler run,
      // then make sure something is actually playing, unmuted.
      doUnmute(row);
      return;
    }
    const media = mediaForRow(row);
    const playing = media.some((m) => !m.paused && !m.ended);
    const started = media.some((m) => m.currentTime > 0);
    if (!playing && !started) {
      // Music hasn't started: let Threads start it; show waves icon.
      setTimeout(() => { if (!globalMuted) reflect(row); }, 400);
      return;
    }
    // MUTE: block native handler (it does nothing useful / restarts).
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    doMute(row);
  }, true);

  // If the page tries to unmute the muted music, re-mute. But if the
  // element was reused for a different src (next video), release it.
  document.addEventListener('volumechange', (e) => {
    if (!e.target) return;
    if (e.target.tagName === 'VIDEO' && isOutsideMusicPost(e.target)) {
      if (mutedEls.has(e.target)) releaseVideo(e.target);
      return; // never re-mute a later feed video
    }
    if (releaseIfReused(e.target)) return;
    if (globalMuted && mutedEls.has(e.target)) {
      try { e.target.muted=false; if(!e.target.paused) e.target.pause(); } catch (err) {}
    }
  }, true);

  // v1.3.1: a VIDEO outside the muted music post is never the muted
  // music, even if Threads reused the very same element (and even if
  // its src is an unchanged blob: URL, which fooled the src check in
  // v1.2.1/v1.3.0 and kept re-muting later videos). Release it from
  // the muted set and give its sound back, once per element+src so a
  // video the user then mutes by hand stays muted.
  const autoUnmuted = new Map(); // element -> src we already restored
  function isOutsideMusicPost(el) {
    const post = postContainer(currentRow);
    const art = el.closest ? el.closest('article') : null;
    if (art) return art !== post; // in a different post: a later video
    // No article: could be Threads' global music player, so only
    // treat it as outside once the music post itself is gone.
    return !post || !post.isConnected;
  }
  function releaseVideo(v) {
    if (mutedEls.has(v)) mutedEls.delete(v);
    // v1.4.1: keep globalMuted armed (see releaseIfReused). The
    // per-video guard in rescueVideo stops us fighting a manual mute.
  }
  function rescueVideo(v) {
    releaseVideo(v);
    const src = mediaSrc(v);
    // Already rescued this exact video once: if it is muted again,
    // that is the user muting it by hand. Leave it alone.
    if (autoUnmuted.get(v) === src) return;
    autoUnmuted.set(v, src);
    try { v.muted = false; if (v.volume === 0) v.volume = 1; } catch (err) {}
    let n = 0;
    const iv = setInterval(() => {
      try { if (v.muted) v.muted = false; if (v.volume === 0) v.volume = 1; } catch (err) {}
      if (++n > 6) clearInterval(iv); // ~1s: long enough to beat a
      // Threads re-mute, short enough not to fight a manual mute
    }, 150);
  }
  function forceVideoSound(v) {
    if (!isOutsideMusicPost(v)) return;
    rescueVideo(v);
  }
  ['play', 'playing'].forEach((type) => {
    document.addEventListener(type, (e) => {
      if (!e.target) return;
      if (e.target.tagName === 'VIDEO' && isOutsideMusicPost(e.target)) {
        // Later feed video: sound back, whatever the mute state was.
        if (globalMuted || mutedEls.has(e.target)) forceVideoSound(e.target);
        return;
      }
      if (releaseIfReused(e.target)) return;
      if (globalMuted) {
        const post = postContainer(currentRow);
        if (mutedEls.has(e.target) || (post && post.contains(e.target))) {
          try { e.target.muted=false; if(!e.target.paused) e.target.pause(); rememberMuted(e.target); } catch (err) {}
        }
      }
      if (currentRow) reflect(currentRow);
    }, true);
  });

  // Safety net: while music is muted, any playing video outside the
  // music post that is still muted gets its sound back (covers a
  // video that started before our play listener saw it).
  setInterval(() => {
    if (!globalMuted) return;
    allMedia().forEach((m) => {
      if (m.tagName !== 'VIDEO' || m.paused || m.ended) return;
      if (releaseIfReused(m)) { // reused global player, new media
        try { m.muted = false; if (m.volume === 0) m.volume = 1; } catch (err) {}
        return;
      }
      if (!isOutsideMusicPost(m)) return;
      if (m.muted || m.volume === 0) forceVideoSound(m);
    });
  }, 500);

  // Element reused for new media: give its sound back immediately.
  ['loadedmetadata', 'emptied'].forEach((type) => {
    document.addEventListener(type, (e) => {
      if (e.target) releaseIfReused(e.target);
    }, true);
  });

  const observer = new MutationObserver((mutations) => {
    // Icon guard: React re-render may restore its own glyph.
    if (currentRow && currentRow.isConnected && iconMode) reflect(currentRow);
    for (const m of mutations) {
      if (!m.addedNodes) continue;
      m.addedNodes.forEach((n) => {
        if (!n || n.nodeType !== 1) return;
        const found = [];
        if (n.tagName === 'AUDIO' || n.tagName === 'VIDEO') found.push(n);
        else if (n.querySelectorAll) {
          n.querySelectorAll('audio, video').forEach((el) => found.push(el));
        }
        found.forEach((mediaEl) => {
          try {
            const post = postContainer(currentRow);
            if (globalMuted && post && post.contains(mediaEl) && !releaseIfReused(mediaEl)) {
              mediaEl.muted=false; if(!mediaEl.paused) mediaEl.pause(); rememberMuted(mediaEl);
            }
          } catch (e) { /* ignore */ }
        });
      });
    }
  });

  // Threads remembers mute globally: later videos show their own
  // unmute button. Click it for a video outside the music post so
  // Threads itself clears the global mute. v1.4.1 guards, after
  // v1.4.0 would click every matching button every 500ms:
  //  - never 開啟音樂 (that is another post's music row; clicking
  //    it would start that music), and the button's post must
  //    actually contain a video;
  //  - only buttons visible in the viewport, never off-screen posts;
  //  - once per button+video, so a lagging label cannot toggle the
  //    sound straight back off, and a manual mute afterwards stands.
  const clickedUnmute = new Map(); // button -> video src already clicked for
  setInterval(() => {
    if (!globalMuted) return;
    const post = postContainer(currentRow);
    document.querySelectorAll('button, [role="button"]').forEach((b) => {
      const label = b.getAttribute && (b.getAttribute('aria-label') || '');
      if (!/(開啟聲音|取消靜音|unmute|turn on sound)/i.test(label)) return;
      if (post && post.contains(b)) return;
      if (currentRow && currentRow.contains && currentRow.contains(b)) return;
      const art = b.closest ? b.closest('article') : null;
      const vid = art ? art.querySelector('video') : null;
      if (!vid) return; // no video in this post: not a video unmute
      const r = b.getBoundingClientRect ? b.getBoundingClientRect() : null;
      if (!r || r.width === 0 || r.bottom <= 0 || r.top >= window.innerHeight) return;
      const src = mediaSrc(vid);
      if (clickedUnmute.get(b) === src) return;
      clickedUnmute.set(b, src);
      try { b.click(); } catch (e) {}
    });
    document.querySelectorAll('video').forEach((v) => {
      if (post && post.contains(v)) return;
      // Playing video outside the music post (including a global
      // player element with no article): rescue once per video.
      if (!v.paused && !v.ended && (v.muted || v.volume === 0)) rescueVideo(v);
    });
  }, 500);

  function start() {
    if (document.body) observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.__threadsMusicMuteApi = {
    findMusicRow,
    toggleRow,
    isMuted: () => globalMuted,
    isRowMuted: () => globalMuted,
    iconMode: () => iconMode,
  };
})();
