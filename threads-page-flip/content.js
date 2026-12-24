(() => {
  "use strict";
  if (window.__threadsImageFlipInstalled) return;
  window.__threadsImageFlipInstalled = true;

  // Threads 貼文圖片左右翻頁 + 放大縮小 v2.0.3
  // 在每組可橫向捲動的貼文圖片（carousel）左右兩側加上圓形箭頭按鍵，
  // 按一下捲一張照片，不用再用滑鼠拖拉。箭頭只出現在貼文裡；
  // 點開照片（燈箱/大圖檢視）時全部隱藏，關掉大圖才恢復。
  //
  // 修復紀錄（使用者實測回報）：
  // 1. 「按鍵一直跑來跑去」— v1.3.0 雖然改成 absolute 掛在貼文裡，
  //    但每次掃描（捲動觸發、每 3 秒定期掃）都還會用
  //    getBoundingClientRect 重算 overlay 的 left/top/width/height，
  //    ResizeObserver 和視窗 resize 也會重算。Threads 版面在捲動、
  //    照片載入、React 重繪時尺寸一直變，重算就一直跳位置。
  //    v1.4.0：overlay 在掛上的那一刻用 carousel 的
  //    offsetLeft/offsetTop/offsetWidth/offsetHeight 定位「一次」，
  //    之後永遠不再寫入位置（捲動、resize、掃描、尺寸變化都不碰），
  //    箭頭固定在照片左右兩側同一個位置，跟著貼文自然捲動。
  // 2. 「打開照片後不要再出現」— 偵測燈箱/對話框
  //    （role=dialog、aria-modal、dialog[open]、全畫面 fixed 覆蓋層、
  //    /media/ 大圖網址）：開著時所有箭頭 display:none，
  //    且不在燈箱裡的 carousel 上掛箭頭；關掉後自動恢復。
  // 3. 「只有第一篇貼文有」— 沿用 v1.3.0 的放寬偵測與全頁掃描。
  // 4. v1.6.0 放大/縮小/展開改成 FB 式：只在點開照片（大圖檢視）時
//    出現一組，不擋右邊中間的翻頁箭頭；貼文裡只留左右箭頭。
// 5. v1.8.0 使用者截圖回報：放大鍵加在視窗右上角會蓋到 Threads
//    大圖右邊的留言欄。FB 的放大鍵是在「照片區」右上角（黑底區），
//    Threads 大圖是左邊照片、右邊留言欄（約 360px），所以改成
//    偵測留言欄寬度，放大鍵固定在照片區右上角、留言欄左邊
//    （right = 留言欄寬 + 原生直徑 + 22px）；沒有留言欄（全畫面照片）才用
//    right 為原生直徑+22px，往左讓開一顆原生按鍵寬，
//    避開照片區右上角 Threads 自己的圓形按鍵（v1.8.1 使用者截圖：
//    展開鍵蓋到原生按鍵）。
// 6. v1.9.0 新增：大圖下載原圖（橫排最左，整組往左延伸、右邊位置不變）、
//    每篇貼文一鍵複製連結、鍵盤 J/K 跳下一篇/上一篇貼文、
//    隱藏/顯示右邊「追蹤建議」欄（記住選擇）。
// 7. v1.9.1 使用者截圖：40px/top:16 仍比 Threads 原生 › 按鍵小又高。
//    改成大圖開啟時實測原生圓形按鍵（右上角按鍵優先，其次右側 ›
//    箭頭）的直徑與 top，我們整排跟它同尺寸、同 top（中心同高）；
//    偵測不到才用 48px/top:20px。右邊偏移同步改成原生直徑+22px，
//    讓開原生按鍵並留約 10px 間距。
// 8. v1.9.3 使用者澄清：按原生箭頭收合/展開留言欄時，放大鍵
//    不要鎖死在原地（v1.9.2 的鎖定做法作廢），要像原生按鍵一樣
//    自然地移到旁邊、不擋圖片。改法：大圖開啟期間用
//    requestAnimationFrame 持續追蹤原生右上角按鍵（或右側 › 箭頭）
//    的實際位置，整排固定在它左邊 10px、同尺寸同高度，
//    用 transform 跟著它一起滑動；原生按鍵滑到哪，整排就跟到哪。
//    留言欄展開時整排在留言欄左邊，收合（全畫面照片）時整排
//    跟著原生按鍵移到視窗右上角。燈箱關閉判定 500ms 去抖保留，
//    過渡期間不閃爍。
// 9. v1.9.4 使用者要求：下載原圖鍵改到貼文下排（讚/留言/轉發/
//    分享那一排），跟原生圖示同尺寸、同顏色、同間距，像原本就
//    有的一樣；大圖右上角只剩放大/縮小/全螢幕三顆。下載的是
//    該篇貼文目前顯示的那張（carousel 以捲動位置判斷），
//    沒有照片的貼文不顯示下載鍵。
// 10. v1.9.5 使用者截圖：大圖留言欄那篇下排沒有下載鍵。原因：
//    舊版燈箱開著時完全不掃描、且把 modal 內元素全排除，
//    動作列偵測又只認 aria-label（Threads 可能是純 SVG 無標籤）。
//    改法：燈箱也掃下載鍵（貼文列表與大圖側欄都加）；動作列
//    改結構偵測（4-6 顆小圖示鍵同排、同高、帶數字或無文字），
//    aria-label 只當加分；大圖側欄貼文本身沒照片時下載大圖那張。
// 11. v1.9.6 使用者要求：下載鍵很好用，一鍵複製貼文連結也搬到
//    同一下排動作列（下載鍵右邊、最後一顆），跟原生圖示和下載鍵
//    同尺寸、同顏色、同間距（量原生鍵間距，兩顆都套同一個值）；
//    時間旁邊的舊複製鍵移除。貼文列表和大圖留言欄主貼文都有，
//    按下複製貼文網址、跳「已複製連結」。
// 12. v2.0.0 使用者傳 FB 影片要求放大改成 FB 式：按放大（或直接
//    點照片）圖片填滿整個照片區（黑底區，留言欄左邊）的高/寬，
//    再按放大繼續變大，拖拉平移看其他部分（grab 游標、邊界
//    clamp）；縮小/再點一次照片回到原本 fit 大小；滾輪也可縮放。
//    裁切視窗改成整個照片區（不再只是原圖矩形），黑底、
//    不露鄰圖、不蓋留言欄；留言欄收合/展開時視窗跟著調整寬度。
// 13. v2.0.1 使用者回報：放大不要一瞬間跳大，要像 FB 一樣
//    慢慢加大。舊版複本第一次顯示時 display:none→block 與
//    最終 scale 在同一幀寫入，瀏覽器沒有「起點」可動畫，
//    transition 等於沒生效。改法：複本先以原尺寸（scale 1）
//    顯示並強制 reflow 提交起點，再套 .45s 平滑 transition
//    長到填滿倍率；縮小反向平滑縮回；滾輪用 .18s 逐段平滑；
//    拖拉平移不套 transition（跟手、不遲滯）。
// 14. v2.0.3 使用者影片回報：按放大鍵只放大一下下、又自己
//    變回原圖。原因：放大後裁切視窗蓋住照片區，定時掃描
//    （700ms 燈箱檢查/掃描）重新偵測大圖時，目前圖中心被
//    視窗蓋住失去 elementFromPoint 加權，可能被判成換了
//    一張圖（或 React 換掉 img 節點/currentSrc 候選），
//    updateZoomBar 就重置倍率。改法：放大中（zoomLevel>0）
//    且網址沒變（不是真的換圖導覽）時，掃描絕不重置倍率，
//    只換綁新節點並同步複本；目前圖在偵測評分加權，
//    不會被鄰圖搶走；放大鍵點擊後 300ms 內的視窗 click
//    不觸發縮回（同一次點擊不誤觸）。

  const OVERLAY_CLASS = "threads-image-flip-overlay";
  const tracked = new Map(); // carousel element -> entry
  let hovered = null;
  let modalIsOpen = false;

  const CHEVRON_LEFT =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
    '<path d="m14.5 5.5-6.5 6.5 6.5 6.5" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_ZOOM_IN =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">' +
    '<circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M10.5 7.5v6M7.5 10.5h6M15.3 15.3 20 20" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round"/></svg>';
  const ICON_ZOOM_OUT =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">' +
    '<circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M7.5 10.5h6M15.3 15.3 20 20" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round"/></svg>';
  const ICON_EXPAND =
    '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" aria-hidden="true">' +
    '<path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5" ' +
    'stroke="currentColor" stroke-width="2.1" stroke-linecap="round" ' +
    'stroke-linejoin="round"/></svg>';
  const ICON_DOWNLOAD =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">' +
    '<path d="M12 3.5v11m0 0 4.2-4.2M12 14.5 7.8 10.3M4.5 19.5h15" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_LINK =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">' +
    '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 1 0-5.7-5.7L12 6.6M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 1 0 5.7 5.7L12 17.4" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHEVRON_RIGHT =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">' +
    '<path d="m9.5 5.5 6.5 6.5-6.5 6.5" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // 按鍵本身的樣式（Shadow DOM 內，不會被 Threads 樣式污染）。
  // overlay 的位置在掛上時用 inline style 寫死一次，之後不變；
  // 按鍵固定在 overlay 的左/右 8px、垂直置中。
  const CSS = `
    :host {
      all: initial;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
        "Noto Sans TC", "Microsoft JhengHei", Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    button {
      all: unset;
      box-sizing: border-box;
      position: absolute;
      top: 50%;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      pointer-events: auto;
      cursor: pointer;
      color: #111;
      background: rgba(255, 255, 255, 0.92);
      border: 1px solid rgba(0, 0, 0, 0.06);
      box-shadow: 0 1px 6px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(0,0,0,0.02);
      opacity: 0.88;
      transform: translateY(-50%) scale(1);
      transition: opacity .18s ease, transform .15s ease, background .15s ease;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      -webkit-user-select: none;
    }
    button.left { left: 8px; }
    button.right { right: 8px; }
    button:hover { opacity: 1; background: #fff; transform: translateY(-50%) scale(1.08); }
    button:active { transform: translateY(-50%) scale(0.94); }
    button:focus-visible { outline: 2px solid rgba(255,255,255,.9); outline-offset: 2px; opacity: 1; }
    button[hidden] { display: none; }
    :host(.tif-light) button {
      border-color: rgba(0, 0, 0, 0.14);
      box-shadow: 0 1px 8px rgba(0, 0, 0, 0.22), 0 0 0 1px rgba(0,0,0,0.04);
    }
    @media (prefers-reduced-motion: reduce) {
      button { transition: none; }
    }
  `;

  const reducedMotion = () => {
    try {
      return !!(
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch (e) {
      return false;
    }
  };

  /* ---------- 燈箱 / 大圖檢視偵測 ---------- */
  // 使用者要求：箭頭只出現在貼文裡，點開照片後不要出現。

  function isVisibleBox(el) {
    if (!el || el.hidden) return false;
    try {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" ||
          cs.opacity === "0") return false;
    } catch (e) { /* 繼續用尺寸判斷 */ }
    const r = el.getBoundingClientRect();
    return r.width > 200 && r.height > 200;
  }

  function inModal(el) {
    return !!(
      el.closest &&
      el.closest('[role="dialog"], [aria-modal="true"], dialog')
    );
  }

  function modalOpen() {
    // 大圖檢視的網址（例如 /@user/post/xxx/media/1）。
    try {
      if (/\/media(\/|$)/.test(location.pathname)) return true;
    } catch (e) { /* 忽略 */ }
    if (!document.body) return false;
    // 標準對話框：Threads/IG 的照片燈箱通常是 role=dialog。
    const dialogs = document.querySelectorAll(
      '[role="dialog"], [aria-modal="true"], dialog[open]');
    for (const d of dialogs) {
      if (isVisibleBox(d)) return true;
    }
    // 保險：沒有 dialog 標記的全畫面 fixed 覆蓋層（燈箱常見作法）。
    // 只看 body 直屬與第二層節點（portal 通常掛在這裡），
    // 要求幾乎蓋滿視窗且裡面有大圖，避免誤判側邊欄/頁首。
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (vw > 0 && vh > 0) {
      const candidates = [];
      for (const child of document.body.children) {
        candidates.push(child);
        for (const grand of child.children || []) candidates.push(grand);
      }
      for (const el of candidates) {
        if (el.classList && el.classList.contains(OVERLAY_CLASS)) continue;
        if (el.classList && el.classList.contains(ZOOMBAR_CLASS)) continue;
        if (el.classList && el.classList.contains("threads-image-flip-zoom-viewport")) continue;
        if (el.classList && (el.classList.contains(TOAST_CLASS) ||
            el.classList.contains(SIDEBAR_TOGGLE_CLASS))) continue;
        let cs;
        try { cs = getComputedStyle(el); } catch (e) { continue; }
        if (cs.position !== "fixed" || cs.display === "none" ||
            cs.visibility === "hidden") continue;
        const r = el.getBoundingClientRect();
        if (r.width < vw * 0.9 || r.height < vh * 0.9) continue;
        // 含頁首/導覽/主欄位的是 App 外殼，不是燈箱，不要誤判。
        if (el.querySelector && el.querySelector("header, nav, main")) continue;
        // 蓋滿畫面又含照片/影片的 fixed 層，視為燈箱。
        if (el.querySelector && el.querySelector("img, video")) return true;
      }
    }
    return false;
  }

  // 只切換顯示/隱藏，絕不碰位置。
  // v1.9.2：關閉判定去抖 500ms。留言欄收合/展開的過渡動畫中，
  // 燈箱偵測可能短暫判成關閉，舊版立刻藏起放大鍵、下一拍又
  // 顯示，造成閃爍。現在偵測到關閉先等 500ms，期間又偵測到
  // 開著就取消；真的關掉才在 500ms 後切換。
  let modalCloseTimer = null;
  function renderModalState() {
    for (const [el, entry] of tracked) {
      entry.overlay.style.display = modalIsOpen ? "none" : "";
    }
    updateZoomBar();
    updateSidebarToggleVisibility();
  }
  function applyModalState() {
    if (modalOpen()) {
      if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
      modalIsOpen = true;
    } else if (modalIsOpen &&
        !/\/media(\/|$)/.test(location.pathname || "")) {
      // v2.0.4：網址已離開 /media/ = 真的關閉大圖，立刻
      // 隱藏放大鍵，不等去抖。去抖只留給網址還在 /media/
      // 的留言欄收合過渡（那時網址不變）。
      if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
      modalIsOpen = false;
    } else if (modalIsOpen) {
      if (!modalCloseTimer) {
        modalCloseTimer = setTimeout(() => {
          modalCloseTimer = null;
          if (!modalOpen()) { modalIsOpen = false; renderModalState(); }
        }, 500);
      }
      // 去抖期間維持 modalIsOpen=true，放大鍵不閃爍。
    } else {
      modalIsOpen = false;
    }
    renderModalState();
    return modalIsOpen;
  }

  /* ---------- carousel 偵測 ---------- */

  function mediaCount(el) {
    // 只數夠大的照片/影片，頭像和圖示不算。
    let n = 0;
    const media = el.querySelectorAll("img, video");
    for (const m of media) {
      const r = m.getBoundingClientRect();
      if ((r.width >= 60 && r.height >= 60) || m.naturalWidth > 0) {
        n++;
        if (n >= 2) break;
      }
    }
    return n;
  }

  function isCarousel(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList && el.classList.contains(OVERLAY_CLASS)) return false;
    // 燈箱/大圖裡的 carousel 不掛箭頭（使用者要求只在貼文裡出現）。
    if (inModal(el)) return false;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w < 180 || w > 1600 || h < 100 || h > 1200) return false;
    if (el.scrollWidth <= w + 24) return false;
    if (el.closest && el.closest("header, nav")) return false;
    const ox = getComputedStyle(el).overflowX;
    if (ox !== "auto" && ox !== "scroll" && ox !== "hidden") return false;
    // 照片列裡文字很少；整篇貼文/欄位文字很多，不會誤判。
    const text = (el.innerText || "").trim();
    if (text.length > 600) return false;
    return mediaCount(el) >= 2;
  }

  function findCarousels() {
    // 從每張大照片往上找捲動它的那一層；每次掃全頁，
    // 後面懶載入的貼文才找得到。
    const found = new Set();
    const checked = new Set();
    if (!document.body) return [];
    const media = document.body.querySelectorAll("img, video");
    for (const m of media) {
      const r = m.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) continue;
      if (inModal(m)) continue; // 燈箱裡的照片不找
      let node = m.parentElement;
      for (let depth = 0; depth < 10 && node && node !== document.body; depth++) {
        if (tracked.has(node)) break;
        if (!checked.has(node)) {
          checked.add(node);
          if (isCarousel(node)) found.add(node);
        }
        if (found.has(node)) break;
        node = node.parentElement;
      }
    }
    const list = [...found];
    // 巢狀時只留最內層，避免同一組照片兩組箭頭。
    return list.filter(
      (el) =>
        !list.some((other) => other !== el && el.contains(other)) &&
        ![...tracked.keys()].some((t) => t !== el && t.contains(el))
    );
  }

  /* ---------- 捲動 ---------- */

  function itemStep(el) {
    // 相鄰照片左邊緣的距離，按一下剛好換一張。
    const lefts = [];
    const media = el.querySelectorAll("img, video");
    const base = el.getBoundingClientRect().left - el.scrollLeft;
    for (const m of media) {
      const r = m.getBoundingClientRect();
      if (r.width >= 60 && r.height >= 60) lefts.push(r.left - base);
    }
    lefts.sort((a, b) => a - b);
    const diffs = [];
    for (let i = 1; i < lefts.length; i++) {
      const d = lefts[i] - lefts[i - 1];
      if (d >= 60) diffs.push(d);
    }
    if (diffs.length) {
      diffs.sort((a, b) => a - b);
      return diffs[Math.floor(diffs.length / 2)];
    }
    return Math.round(el.clientWidth * 0.85);
  }

  function flip(el, direction) {
    if (modalIsOpen) return;
    const max = el.scrollWidth - el.clientWidth;
    const target = Math.max(0, Math.min(max, el.scrollLeft + direction * itemStep(el)));
    try {
      el.scrollTo({ left: target, behavior: reducedMotion() ? "auto" : "smooth" });
    } catch (e) {
      el.scrollLeft = target;
    }
  }

  /* ---------- overlay 按鍵 ---------- */

  let themeCache = "dark";
  let themeCacheAt = 0;
  function isLightTheme() {
    const now = Date.now();
    if (now - themeCacheAt > 1000) {
      themeCacheAt = now;
      themeCache = "dark";
      for (const node of [document.body, document.documentElement]) {
        if (!node) continue;
        const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(node).backgroundColor || "");
        if (!m) continue;
        const parts = m[1].split(",").map((v) => parseFloat(v));
        const r = parts[0], g = parts[1], b = parts[2], a = parts[3];
        if (a === 0) continue;
        themeCache = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5 ? "dark" : "light";
        break;
      }
    }
    return themeCache === "light";
  }

  function updateButtons(el, entry) {
    // 只更新左右箭頭顯示/隱藏，不碰位置。
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 24) {
      entry.leftBtn.hidden = true;
      entry.rightBtn.hidden = true;
      return;
    }
    entry.leftBtn.hidden = el.scrollLeft <= 2;
    entry.rightBtn.hidden = el.scrollLeft >= max - 2;
  }

  /* ---------- 放大 / 縮小 / 展開（FB 式，照片區右上角固定） ---------- */
  // 使用者要求：像 FB 一樣加在右上角，不要擋到箭頭，也不要蓋到留言欄。
  // FB 大圖右上角是照片區的右上角；Threads 大圖右邊是留言欄，
  // 所以放大鍵要貼齊「照片黑底區」的右上角、在留言欄左邊，
  // 不是視窗的最右邊。只在點開照片（大圖檢視）時出現，
  // position:fixed + transform，持續追蹤原生按鍵一起移動（v1.9.3）。
  // 貼文裡只留左右箭頭，回到列表時整組隱藏。

  const ZOOMBAR_CLASS = "threads-image-flip-zoombar";
  // v2.0.0 FB 式放大：倍率不再寫死。第一段 = 填滿照片區
  // （cover：圖片放大到蓋滿黑底區高/寬，超出部分拖拉看），
  // 之後每段再乘 1.5。實際倍率在 captureZoomBase() 依照片區
  // 與原圖尺寸算出存進 zoomBase.scales；ZOOM_LEVELS 只是
  // 還沒量到版面時的 fallback。
  const ZOOM_LEVELS = [1, 1.5, 2.25, 3.375];
  let zoomBar = null;
  let zoomInBtn = null, zoomOutBtn = null, expandBtn = null;
  let lightboxImg = null, lightboxSrc = "";
  let zoomLevel = 0, panX = 0, panY = 0;
  // v1.9.9 放大裁切：不再直接 scale Threads 原圖（原圖在 carousel
  // 橫條裡，放大會露出左右鄰圖條、溢出照片區蓋到留言欄，中心
  // 還跟著元素盒跑）。改成自己的裁切視窗：fixed + overflow:hidden，
  // 正好蓋住照片區，裡面只放目前這張的複本，transform-origin
  // center 縮放；鄰圖被視窗裁掉、拖拉有邊界，不露背景/鄰圖。
  let zoomViewport = null, zoomClone = null;
  let zoomBase = null; // {left,top,width,height,imgW,imgH,centerX,centerY,vw,vh,scales}
  let zoomDragging = false;
  let zoomDragMoved = false; // 這次拖拉有沒有真的移動（區分點按切換）
  let zoomGeometryDirty = false;
  let zoomHideTimer = null;
  // v2.0.1 FB 式平滑加大：點按/按鍵 .45s 慢慢長大（不要瞬間
  // 跳大），滾輪逐段 .18s，拖拉平移不套 transition（跟手）。
  const ZOOM_TRANSITION = "transform .45s cubic-bezier(.2,.8,.2,1)";
  const ZOOM_WHEEL_TRANSITION = "transform .18s cubic-bezier(.2,.8,.2,1)";
  const ZOOM_TRANSITION_MS = 450;
  const ZOOM_WHEEL_TRANSITION_MS = 180;
  // 上一次套用的目標倍率：複本第一次顯示時當動畫起點，
  // 避免 display:none→block 同一幀就套最終倍率而瞬間跳大。
  let zoomLastScale = 1;
  let lastWheelZoomAt = 0;
  // v2.0.3：放大鍵「放大一下下又變回原圖」修正。
  // lightboxPath = 目前大圖的網址路徑；放大中掃描若發現
  // img 節點/src 變了但路徑沒變，視為同一張圖（React 重繪/
  // srcset 候選切換/偵測誤判），不重置倍率。
  // lastZoomStepAt = 最近一次放大/縮小操作的時間，擋同一次
  // 點擊誤觸裁切視窗的「點照片縮回」。
  let lightboxPath = "";
  let lastZoomStepAt = 0;
  let lastZoomAreaCheckAt = 0;

  function zoomScales() {
    return (zoomBase && zoomBase.scales) || ZOOM_LEVELS;
  }
  function currentZoomScale() {
    const scales = zoomScales();
    return scales[Math.max(0, Math.min(scales.length - 1, zoomLevel))];
  }
  // 對齊 Threads 原生按鍵：大圖開啟時實測原生圓形按鍵直徑/top，
  // 整排跟它同尺寸、同 top。偵測不到用 48px / top:20px
  // （使用者截圖比例：原生約為舊版 40px 的 1.25 倍、中心低約 14px）。
  const ZOOM_BTN_FALLBACK_SIZE = 48;
  const ZOOMBAR_FALLBACK_TOP = 20;
  let zoomBtnSize = ZOOM_BTN_FALLBACK_SIZE;
  let zoomBarTop = ZOOMBAR_FALLBACK_TOP;
  // v1.9.3：追蹤原生按鍵一起移動，不再鎖定位置。
  let nativeAnchorEl = null;   // 追蹤中的原生按鍵元素
  let nativeAnchorKind = null; // "corner" | "arrow"
  let lastNativeDetectAt = -1000; // -1000:第一次立刻偵測，不被節流擋住
  let lastFallbackRightAt = -1000;
  let zoomTrackRaf = null;
  let zoomTrackLastTs = 0;
  // 放大鍵 right 偏移：留言欄寬 + (原生直徑 + 22)，或全畫面照片時
  // 原生直徑 + 22。22 = 原生按鍵右邊距約 12 + 與我們整排間距約 10，
  // 讓開右上角原生按鍵、不擋它。
  const zoomBarRightGap = () => zoomBtnSize + 22;
  // 目標位置（跟著原生按鍵）與目前顯示位置（平滑追趕目標）。
  // 用 transform: translate3d(-right, top, 0) 定位，滑動不卡。
  let zoomBarRight = zoomBarRightGap(); // 目標 right 偏移
  let zoomBarCurrentRight = null;       // 目前 right，null=尚未顯示
  let zoomBarCurrentTop = null;
  let zoomBarPrevTargetRight = null;
  // v2.0.3：修放大鍵一幀一幀往右漂移、停不下來。
  // 原因：指數平滑追趕尾巴太長（alpha 小、snap 門檻 1.5px），
  // 加上原生按鍵偵測一失效就跳回留言欄估算值、偵測回來又跳
  // 回去，整排在兩個目標之間來回爬。改法：目標量化成整數、
  // 定住（差 ≤1px）就精確鎖定且不再寫 transform；平滑只在
  // 側欄過渡（目標真的在動）時用，靜止跳變快速收尾；
  // 原生按鍵短暫量不到時保留上一個目標 600ms，不跳估算值；
  // 第一次抓到原生按鍵直接到位，不從估算位置慢慢爬過去；
  // 按鍵尺寸/top 抓到後鎖定，hover 縮放不讓整排跟著抖。
  let zoomBarSettled = false;        // 已精確到位，不再寫 transform
  let zoomBarAnchorSnapped = false;  // 本次大圖已抓到原生按鍵並到位
  let zoomBarSnapPending = false;    // 剛抓到原生按鍵，下一幀直接到位
  let nativeAnchorInvalidSince = null; // 原生按鍵量不到的起始時間
  let zoomBarSizeLocked = false;     // 尺寸/top 已依原生按鍵鎖定
  let lastRenderedTransform = "";

  const ZOOMBAR_CSS = `
    :host {
      all: initial;
      display: flex;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      align-items: center;
      gap: 10px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
        "Noto Sans TC", "Microsoft JhengHei", Helvetica, Arial, sans-serif;
    }
    button {
      all: unset;
      box-sizing: border-box;
      width: var(--tif-btn-size, 48px);
      height: var(--tif-btn-size, 48px);
      border-radius: 50%;
      display: grid;
      place-items: center;
      cursor: pointer;
      color: #fff;
      background: rgba(38, 38, 38, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.10);
      box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
      transition: background .15s ease, transform .15s ease, opacity .15s ease;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      -webkit-user-select: none;
    }
    button svg {
      width: var(--tif-icon-size, 22px);
      height: var(--tif-icon-size, 22px);
      display: block;
    }
    button:hover { background: rgba(58, 58, 58, 0.95); transform: scale(1.08); }
    button:active { transform: scale(0.94); }
    button:focus-visible { outline: 2px solid rgba(255,255,255,.9); outline-offset: 2px; }
    button:disabled { opacity: 0.38; cursor: default; }
    button:disabled:hover { transform: none; background: rgba(38, 38, 38, 0.88); }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `;

  function ensureZoomBar() {
    if (zoomBar && zoomBar.isConnected) return zoomBar;
    if (!document.body) return null;
    zoomBar = document.createElement("div");
    zoomBar.className = ZOOMBAR_CLASS;
    // 位置先用 fallback（48px/top:20px）；大圖開啟時
    // 追蹤迴圈會實測原生按鍵，對齊同尺寸、同 top 並跟著它移動。
    zoomBar.style.cssText =
      "position:fixed;top:0;right:0;z-index:2147483000;will-change:transform;" +
      "transform:translate3d(-" + zoomBarRight + "px," + zoomBarTop + "px,0);" +
      "display:none;flex-direction:row;flex-wrap:nowrap;align-items:center;gap:10px;" +
      "margin:0;padding:0;border:0;" +
      "--tif-btn-size:" + zoomBtnSize + "px;" +
      "--tif-icon-size:" + Math.round(zoomBtnSize * 0.46) + "px;";
    const root = zoomBar.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = ZOOMBAR_CSS;
    root.appendChild(style);
    const mk = (html, label) => {
      const b = document.createElement("button");
      b.type = "button";
      b.title = label;
      b.setAttribute("aria-label", label);
      b.innerHTML = html;
      root.appendChild(b);
      return b;
    };
    zoomInBtn = mk(ICON_ZOOM_IN, "放大照片");
    zoomOutBtn = mk(ICON_ZOOM_OUT, "縮小照片");
    expandBtn = mk(ICON_EXPAND, "全螢幕");
    zoomOutBtn.disabled = true;
    const onClick = (fn) => (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
      if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
    };
    zoomInBtn.addEventListener("click", onClick(() => zoomStepLightbox(1)), true);
    zoomOutBtn.addEventListener("click", onClick(() => zoomStepLightbox(-1)), true);
    expandBtn.addEventListener("click", onClick(toggleFullscreen), true);
    for (const b of [zoomInBtn, zoomOutBtn, expandBtn]) {
      b.addEventListener("mousedown", (e) => e.stopPropagation(), true);
      b.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    }
    document.body.appendChild(zoomBar);
    return zoomBar;
  }

  /* ---------- 大圖版面偵測：留言欄 / 照片區 ---------- */
  // Threads 大圖：左邊照片黑底區、右邊留言欄（約 360px）。
  // 放大鍵要放在照片區右上角（留言欄左邊），不是視窗右上角。

  function lightboxScope(img) {
    if (img && img.closest) {
      const dlg = img.closest('[role="dialog"], [aria-modal="true"], dialog');
      if (dlg) return dlg;
    }
    for (const d of document.querySelectorAll(
      '[role="dialog"], [aria-modal="true"], dialog[open]')) {
      if (isVisibleBox(d)) return d;
    }
    return document.body;
  }


  function sidebarCandidate(el, img, vw, vh) {
    if (!el || el.nodeType !== 1) return 0;
    if (img && el.contains && el.contains(img)) return 0;
    if (el.classList && el.classList.contains(ZOOMBAR_CLASS)) return 0;
    let r;
    try { r = el.getBoundingClientRect(); } catch (e) { return 0; }
    if (r.width < 260 || r.width > 560) return 0;
    if (r.height < vh * 0.6) return 0;
    if (r.right < vw - 10 || r.right > vw + 10) return 0;
    if (r.left < vw * 0.35) return 0;
    if (r.top > vh * 0.2) return 0;
    try {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return 0;
    } catch (e) { /* 繼續 */ }
    return Math.round(r.width);
  }

  function detectSidebarWidth(scope, img) {
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (vw <= 0 || vh <= 0) return 0;
    const widths = [];
    const consider = (el) => {
      // 從命中節點往上找符合留言欄尺寸的祖先
      let node = el;
      for (let i = 0; node && i < 12; i++, node = node.parentElement) {
        const w = sidebarCandidate(node, img, vw, vh);
        if (w) widths.push(w);
      }
    };
    // 1) 直接探測視窗右側幾個點：留言欄就在那裡，最可靠。
    //    （舊版從 body 做 BFS，節點太多、800 上限先耗完，
    //     根本走不到留言欄，偵測失敗就退回視窗右上角蓋到留言。）
    if (document.elementFromPoint) {
      for (const x of [vw - 24, vw - 120, vw - 200, vw - 320]) {
        for (const y of [Math.round(vh * 0.5), 140]) {
          try { consider(document.elementFromPoint(x, y)); } catch (e) { /* 忽略 */ }
        }
      }
    }
    // 2) 大圖祖先的兄弟欄位：照片欄旁邊那一欄就是留言欄。
    if (img) {
      let node = img;
      for (let i = 0; node && node.parentElement && i < 14; i++) {
        const parent = node.parentElement;
        for (const child of parent.children || []) {
          if (child !== node) consider(child);
        }
        node = parent;
        if (node === document.body) break;
      }
    }
    // 3) dialog 範圍內淺層掃描（scope 不是 body 時才做）。
    if (!widths.length && scope && scope !== document.body) {
      const queue = [];
      for (const child of scope.children || []) queue.push([child, 1]);
      let visited = 0;
      while (queue.length && visited < 1500) {
        const [el, depth] = queue.shift();
        visited++;
        if (depth < 8) {
          for (const child of el.children || []) queue.push([child, depth + 1]);
        }
        const w = sidebarCandidate(el, img, vw, vh);
        if (w) widths.push(w);
      }
    }
    if (!widths.length) return 0;
    // 多個候選（外層/內層）取最接近常見留言欄寬 360–400 的。
    widths.sort((a, b) => Math.abs(a - 380) - Math.abs(b - 380));
    return widths[0];
  }

  // 保險：找不到留言欄時，看大圖祖先裡有沒有一個滿版高、
  // 右邊緣明顯不到視窗右邊的照片區容器，用它的右邊緣定位。
  function detectPhotoAreaRight(scope, img) {
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (!img || vw <= 0 || vh <= 0) return 0;
    let node = img.parentElement;
    let bestRight = 0;
    while (node && node !== document.body) {
      let r;
      try { r = node.getBoundingClientRect(); } catch (e) { break; }
      if (r.height >= vh * 0.8 && r.width >= vw * 0.4 &&
          r.right <= vw - 240 && r.right > bestRight) {
        bestRight = r.right;
      }
      if (node === scope) break;
      node = node.parentElement;
    }
    return Math.round(bestRight);
  }

  // 算放大鍵的 right 偏移：留言欄寬 + 原生直徑 + 22；沒有留言欄（全畫面照片）原生直徑 + 22。
  function computeZoomBarRight(img) {
    const vw = window.innerWidth || 0;
    const scope = lightboxScope(img);
    const sidebarWidth = detectSidebarWidth(scope, img);
    let right = zoomBarRightGap();
    if (sidebarWidth > 0) {
      right = sidebarWidth + zoomBarRightGap();
    } else {
      const photoRight = detectPhotoAreaRight(scope, img);
      if (photoRight > 0 && vw > 0) right = Math.max(zoomBarRightGap(), vw - photoRight + zoomBarRightGap());
    }
    if (right === zoomBarRightGap() && img && vw >= 1024) {
      // 偵測都失敗、但大圖右邊緣離視窗右邊很遠（右邊明明有欄位）：
      // Threads 桌面版大圖右邊幾乎一定是約 360px 留言欄，
      // 用估計值把按鍵放回照片區右上角，不要蓋到留言欄。
      try {
        const ir = img.getBoundingClientRect();
        if (ir.right > 0 && ir.right < vw - 300) right = 360 + zoomBarRightGap();
      } catch (e) { /* 忽略 */ }
    }
    // 照片區太窄放不下整組按鍵（3 顆 + 間距）時，退回視窗右上角，
    // 至少按鍵完整可見。
    if (vw > 0 && vw - right < zoomBtnSize * 3 + 40) right = zoomBarRightGap();
    return right;
  }

  // 實測 Threads 原生圓形按鍵，讓整排跟它同尺寸、同 top 對齊。
  // 優先找照片區右上角的原生按鍵（top 就用它的 top，中心同高）；
  // 找不到再找右側 › 翻頁箭頭，只取直徑、top 用 fallback。
  // 都找不到回傳 null，呼叫端用 48px/top:20px。
  function detectNativeAlignment(img) {
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (vw <= 0 || vh <= 0) return null;
    const scope = lightboxScope(img);
    const sidebarWidth = detectSidebarWidth(scope, img);
    // 照片區右邊緣：有留言欄時在留言欄左邊，否則視窗右邊。
    let photoRight = sidebarWidth > 0 ? vw - sidebarWidth : vw;
    if (sidebarWidth <= 0) {
      const pr = detectPhotoAreaRight(scope, img);
      if (pr > 0) photoRight = pr;
    }
    let corner = null; // {el, size, top, left, right}
    let arrow = null;  // {el, size, left, right}
    const els = scope.querySelectorAll
      ? scope.querySelectorAll('button, [role="button"], a')
      : [];
    let checked = 0;
    for (const el of els) {
      if (++checked > 600) break;
      if (el.closest && el.closest("." + ZOOMBAR_CLASS)) continue;
      let r;
      try { r = el.getBoundingClientRect(); } catch (e) { continue; }
      // 原生圓形按鍵：約 36–68px、接近正方形。
      if (r.width < 36 || r.width > 68 || r.height < 36 || r.height > 68) continue;
      if (Math.abs(r.width - r.height) > r.width * 0.25) continue;
      // 必須在照片區內（留言欄左邊），不能是留言欄裡的圖示按鍵。
      if (r.right > photoRight + 4 || r.left < photoRight - 280) continue;
      try {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
      } catch (e) { /* 繼續 */ }
      const label = ((el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("title"))) || "") +
        " " + (el.textContent || "");
      const isNext = /next|下一|›|⟩/i.test(label);
      if (r.top >= 0 && r.top <= 110) {
        // 右上角候選：取最靠右、其次最靠上的那顆。
        if (!corner || r.right > corner.right ||
            (r.right === corner.right && r.top < corner.top)) {
          corner = { el, size: Math.round(r.width), top: Math.round(r.top),
                     left: r.left, right: r.right };
        }
      } else if (isNext || (r.top > vh * 0.25 && r.top < vh * 0.75 &&
                            r.right > photoRight - 90)) {
        // 右側 › 翻頁箭頭：取直徑與位置（追蹤它左右移動）。
        if (!arrow) arrow = { el, size: Math.round(r.width), left: r.left, right: r.right };
      }
    }
    if (corner) {
      return {
        el: corner.el, kind: "corner",
        size: Math.max(40, Math.min(56, corner.size)),
        top: Math.max(8, Math.min(40, corner.top)),
        left: corner.left,
      };
    }
    if (arrow) {
      return {
        el: arrow.el, kind: "arrow",
        size: Math.max(40, Math.min(56, arrow.size)),
        top: ZOOMBAR_FALLBACK_TOP,
        left: arrow.left,
      };
    }
    return null;
  }

  // v1.9.3：整排跟著原生按鍵一起移動（作廢 v1.9.2 鎖定位置）。
  // 大圖開啟期間 rAF 持續量原生按鍵的實際位置，整排固定在它
  // 左邊 10px、同尺寸同高度；按原生箭頭收合/展開留言欄時，
  // 原生按鍵滑到哪，整排就用 transform 平滑跟到哪，不擋圖片、
  // 不蓋留言欄、不閃爍。找不到原生按鍵時才退回留言欄寬估算，
  // 而且估算也持續更新（節流），側欄開合一樣會跟著移。

  function renderZoomBarTransform() {
    if (!zoomBar || zoomBarCurrentRight === null) return;
    const transform =
      "translate3d(" + (-zoomBarCurrentRight).toFixed(1) + "px," +
      zoomBarCurrentTop.toFixed(1) + "px,0)";
    // v2.0.3：位置沒變就不寫 DOM，定住後完全靜止、不漂移。
    if (transform === lastRenderedTransform) return;
    lastRenderedTransform = transform;
    zoomBar.style.transform = transform;
    const rounded = String(Math.round(zoomBarCurrentRight));
    if (zoomBar.dataset.tifRight !== rounded) {
      zoomBar.dataset.tifRight = rounded;
    }
  }

  // 量出目前目標位置，寫入 zoomBarRight / zoomBarTop / zoomBtnSize。
  function measureZoomBarTarget(img) {
    const vw = window.innerWidth || 0;
    if (vw <= 0) return;
    const now = (window.performance && performance.now) ? performance.now() : Date.now();

    // 1) 追蹤中的原生按鍵還在：直接量它（最準、跟著動畫走）。
    //    身分穩定：只要量得到就一直追同一顆，不重新偵測、
    //    不在多顆工具列圖示之間跳來跳去。
    if (nativeAnchorEl) {
      let r = null;
      if (nativeAnchorEl.isConnected) {
        try { r = nativeAnchorEl.getBoundingClientRect(); } catch (e) { /* 忽略 */ }
      }
      if (r && r.width >= 30 && r.width <= 80 && r.height >= 30 &&
          r.left > vw * 0.3 && r.right <= vw + 8) {
        nativeAnchorInvalidSince = null;
        if (!zoomBarSizeLocked) {
          zoomBtnSize = Math.max(40, Math.min(56, Math.round(r.width)));
          if (nativeAnchorKind === "corner") {
            zoomBarTop = Math.max(8, Math.min(40, Math.round(r.top)));
          }
          zoomBarSizeLocked = true; // 之後 hover 縮放不再改尺寸/top
        }
        // 整排右邊緣 = 原生按鍵左邊緣 - 10px 間距。
        // 量化成整數：次像素抖動不讓整排一幀一幀爬。
        zoomBarRight = Math.round(vw - r.left + 10);
        clampZoomBarRight(vw);
        return;
      }
      // 量不到（React 換節點/過渡中）：先保留上一個目標 600ms，
      // 不要立刻跳回估算值，否則整排在兩個目標間來回漂移。
      if (nativeAnchorInvalidSince === null) nativeAnchorInvalidSince = now;
      if (now - nativeAnchorInvalidSince < 600) {
        // 節點已被移除時立刻嘗試重新偵測（不等節流），
        // 抓到新節點就接續追蹤，位置連續不跳。
        if (!nativeAnchorEl.isConnected && now - lastNativeDetectAt >= 120) {
          lastNativeDetectAt = now;
          const align = detectNativeAlignment(img);
          if (align && align.el) {
            nativeAnchorEl = align.el;
            nativeAnchorKind = align.kind;
            nativeAnchorInvalidSince = null;
            zoomBarRight = Math.round(vw - align.left + 10);
            clampZoomBarRight(vw);
          }
        }
        return; // 保留上一個目標，整排定住不動
      }
      nativeAnchorEl = null; // 真的不見了，重新偵測
      nativeAnchorKind = null;
      nativeAnchorInvalidSince = null;
      zoomBarSizeLocked = false;
    }

    // 2) 重新偵測原生按鍵（節流 400ms，避免每幀全頁掃描）。
    if (now - lastNativeDetectAt >= 400) {
      lastNativeDetectAt = now;
      const align = detectNativeAlignment(img);
      if (align && align.el) {
        nativeAnchorEl = align.el;
        nativeAnchorKind = align.kind;
        zoomBtnSize = align.size;
        zoomBarTop = align.top;
        zoomBarSizeLocked = true;
        zoomBarRight = Math.round(vw - align.left + 10);
        clampZoomBarRight(vw);
        // 第一次抓到原生按鍵：直接到位，不從估算位置慢慢爬。
        if (!zoomBarAnchorSnapped) {
          zoomBarAnchorSnapped = true;
          zoomBarSnapPending = true;
        }
        return;
      }
    }

    // 3) 偵測不到原生按鍵：用留言欄寬估算（節流 300ms 持續更新，
    //    側欄收合/展開時估算值變了，整排一樣平滑跟過去）。
    if (now - lastFallbackRightAt >= 300) {
      lastFallbackRightAt = now;
      zoomBarRight = Math.round(computeZoomBarRight(img));
    }
    clampZoomBarRight(vw);
  }

  function clampZoomBarRight(vw) {
    // 整排（3 顆 + 間距）要完整放得下；太靠左就貼回右上角。
    const rowWidth = zoomBtnSize * 3 + 20;
    if (vw - zoomBarRight < rowWidth + 8) zoomBarRight = zoomBarRightGap();
    if (zoomBarRight < zoomBarRightGap()) zoomBarRight = zoomBarRightGap();
  }

  function applyZoomBarSize() {
    if (!zoomBar) return;
    const size = zoomBtnSize + "px";
    if (zoomBar.style.getPropertyValue("--tif-btn-size") !== size) {
      zoomBar.style.setProperty("--tif-btn-size", size);
      zoomBar.style.setProperty(
        "--tif-icon-size", Math.round(zoomBtnSize * 0.46) + "px");
    }
  }

  // 更新目標；第一次顯示直接到位，之後由追蹤迴圈平滑跟隨。
  function applyZoomBarPosition(img) {
    if (!zoomBar) return;
    measureZoomBarTarget(img);
    applyZoomBarSize();
    if (zoomBarCurrentRight === null) {
      zoomBarCurrentRight = zoomBarRight;
      zoomBarCurrentTop = zoomBarTop;
      zoomBarPrevTargetRight = zoomBarRight;
      zoomBarSnapPending = false;
      zoomBarSettled = true;
      renderZoomBarTransform();
    }
  }

  function zoomTrackStep(ts) {
    zoomTrackRaf = null;
    if (!modalIsOpen || !zoomBar || !lightboxImg) return;
    const dt = zoomTrackLastTs ? Math.min(100, ts - zoomTrackLastTs) : 16;
    zoomTrackLastTs = ts;
    measureZoomBarTarget(lightboxImg);
    applyZoomBarSize();
    if (zoomBarCurrentRight === null || zoomBarSnapPending || reducedMotion()) {
      // 第一次顯示/第一次抓到原生按鍵：直接精確到位，不慢慢爬。
      zoomBarCurrentRight = zoomBarRight;
      zoomBarCurrentTop = zoomBarTop;
      zoomBarSnapPending = false;
      zoomBarSettled = true;
    } else if (
      Math.abs(zoomBarRight - zoomBarCurrentRight) <= 1 &&
      Math.abs(zoomBarTop - zoomBarCurrentTop) <= 1) {
      // v2.0.3：目標靜止且已到位（差 ≤1px）→ 精確鎖定，
      // 之後 render 不寫 DOM，整排完全靜止、不一幀一幀漂移。
      zoomBarCurrentRight = zoomBarRight;
      zoomBarCurrentTop = zoomBarTop;
      zoomBarSettled = true;
    } else {
      // 平滑只用在側欄過渡：原生按鍵正在滑動（目標每幀都在
      // 變）時緊跟，幾乎零落後，像原生按鍵自己移動一樣自然。
      // 目標靜止但還沒到位（版面瞬間跳變）：快速收尾
      // （時間常數 40ms、差 <2.5px 直接鎖定），不留長尾巴爬行。
      zoomBarSettled = false;
      const targetMoving =
        zoomBarPrevTargetRight !== null &&
        Math.abs(zoomBarRight - zoomBarPrevTargetRight) > 0.5;
      const alpha = targetMoving ? 0.85 : 1 - Math.exp(-dt / 40);
      zoomBarCurrentRight += (zoomBarRight - zoomBarCurrentRight) * alpha;
      zoomBarCurrentTop += (zoomBarTop - zoomBarCurrentTop) * alpha;
      if (!targetMoving &&
          Math.abs(zoomBarRight - zoomBarCurrentRight) < 2.5 &&
          Math.abs(zoomBarTop - zoomBarCurrentTop) < 2.5) {
        zoomBarCurrentRight = zoomBarRight;
        zoomBarCurrentTop = zoomBarTop;
        zoomBarSettled = true;
      }
    }
    zoomBarPrevTargetRight = zoomBarRight;
    renderZoomBarTransform();
    // 放大中留言欄收合/展開：照片區寬度變了，裁切視窗跟著
    // 調整（節流 120ms），圖片維持填滿、不蓋留言欄。
    if (zoomLevel > 0 && zoomBase && lightboxImg) {
      const nowMs = Date.now();
      if (nowMs - lastZoomAreaCheckAt >= 120) {
        lastZoomAreaCheckAt = nowMs;
        const vwNow = window.innerWidth || 0;
        let photoRight = vwNow;
        try {
          const sw = detectSidebarWidth(lightboxScope(lightboxImg), lightboxImg);
          if (sw > 0) photoRight = vwNow - sw;
          else {
            const pr = detectPhotoAreaRight(lightboxScope(lightboxImg), lightboxImg);
            if (pr > 0) photoRight = pr;
          }
        } catch (e) { /* 忽略 */ }
        if (photoRight >= 200 && Math.abs(photoRight - zoomBase.width) > 8) {
          if (captureZoomBase()) applyLightboxZoom("none"); // 版面跟隨，不套縮放動畫
        }
      }
    }
    zoomTrackRaf = requestAnimationFrame(zoomTrackStep);
  }

  function startZoomTracking() {
    if (zoomTrackRaf !== null) return;
    zoomTrackLastTs = 0;
    zoomTrackRaf = requestAnimationFrame(zoomTrackStep);
  }

  function stopZoomTracking() {
    if (zoomTrackRaf !== null) cancelAnimationFrame(zoomTrackRaf);
    zoomTrackRaf = null;
    zoomTrackLastTs = 0;
  }

  // v2.0.2：精確找「目前顯示」的大圖。舊版只挑面積最大，
  // carousel 裡左右鄰圖跟目前圖同尺寸、面積一樣，先出現的
  // 鄰圖就贏了，放大複本變成別張圖。現在改看實際可見範圍：
  // 與視窗交集面積 × 可見比例，中心越接近照片區中心越優先，
  // 中心點真的被點到（elementFromPoint）再加權。鄰圖大半在
  // 畫面外/被裁掉，可見比例低，不會再被誤選。
  function findLightboxImage() {
    const scopes = [];
    for (const d of document.querySelectorAll(
      '[role="dialog"], [aria-modal="true"], dialog[open]')) {
      if (isVisibleBox(d)) scopes.push(d);
    }
    if (!scopes.length && document.body) scopes.push(document.body);
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    let best = null, bestScore = -1;
    for (const scope of scopes) {
      for (const img of scope.querySelectorAll("img")) {
        if (img.closest && (img.closest("." + ZOOMBAR_CLASS) ||
            img.closest(".threads-image-flip-zoom-viewport"))) continue;
        let r;
        try { r = img.getBoundingClientRect(); } catch (e) { continue; }
        if (r.width < 200 || r.height < 200) continue;
        try {
          const cs = getComputedStyle(img);
          if (cs.display === "none" || cs.visibility === "hidden" ||
              cs.opacity === "0") continue;
        } catch (e) { /* 繼續用尺寸判斷 */ }
        // 與視窗的交集 = 真正看得到的部分。
        const visW = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
        const visH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
        if (visW < 100 || visH < 100) continue;
        const visArea = visW * visH;
        const visRatio = visArea / (r.width * r.height);
        if (visRatio < 0.35) continue; // 大半被裁掉的是鄰圖
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        // 照片區中心約在視窗左半（右邊是留言欄）；無留言欄時
        // 接近正中。用 0.42vw 折衷，距離只當同分時的裁決。
        const dist = Math.hypot(cx - vw * 0.42, cy - vh / 2);
        let score = visArea * visRatio - dist * 40;
        // v2.0.3：已綁定的目前圖加權。放大後裁切視窗蓋住
        // 照片區，目前圖中心 elementFromPoint 會打到視窗、
        // 失去下面的加權，掃描可能改選鄰圖並重置倍率
        // （放大一下下又變回原圖）。目前圖還在畫面上就
        // 繼續選它；真的換圖時它會離開/被裁掉，自然落選。
        if (img === lightboxImg) score += visArea;
        // 中心點實際最上層就是這張圖（或其祖先/子孫）：強訊號。
        try {
          if (cx >= 0 && cx < vw && cy >= 0 && cy < vh &&
              document.elementFromPoint) {
            const hit = document.elementFromPoint(cx, cy);
            if (hit && (hit === img || img.contains(hit) ||
                (hit.contains && hit.contains(img)))) {
              score += visArea; // 目前圖中心點得到，鄰圖不行
            }
          }
        } catch (e) { /* 忽略 */ }
        if (score > bestScore) { bestScore = score; best = img; }
      }
    }
    return best;
  }

  // 把放大複本同步成「目前這張圖」的確切來源。只用 currentSrc
  // 並移除 srcset/sizes：複本尺寸跟原圖不同，留著 srcset 會讓
  // 瀏覽器自己挑候選圖，舊候選還可能殘留上一張。換圖時先清
  // 空再設新圖，絕不重用過期預載複本。
  let zoomCloneSrc = "";
  function syncZoomClone(img) {
    if (!img) return "";
    const src = img.currentSrc || img.src || "";
    if (!src) return "";
    if (!ensureZoomViewport() || !zoomClone) return src;
    if (zoomCloneSrc !== src ||
        zoomClone.getAttribute("src") !== src) {
      zoomClone.removeAttribute("srcset");
      zoomClone.removeAttribute("sizes");
      zoomClone.removeAttribute("src"); // 先清掉舊圖，不閃舊圖
      zoomClone.src = src;
      zoomCloneSrc = src;
      if (zoomClone.decode) zoomClone.decode().catch(() => { /* 忽略 */ });
    }
    return src;
  }
  function invalidateZoomClone() {
    zoomCloneSrc = "";
    if (zoomClone) {
      zoomClone.removeAttribute("srcset");
      zoomClone.removeAttribute("sizes");
      zoomClone.removeAttribute("src");
    }
    zoomGeometryDirty = true;
  }

  function ensureZoomViewport() {
    if (zoomViewport && zoomViewport.isConnected) return zoomViewport;
    if (!document.body) return null;
    zoomViewport = document.createElement("div");
    zoomViewport.className = "threads-image-flip-zoom-viewport";
    zoomViewport.style.cssText =
      "position:fixed;overflow:hidden;background:#000;display:none;" +
      "z-index:2147482999;margin:0;padding:0;border:0;touch-action:none;";
    zoomClone = document.createElement("img");
    zoomClone.alt = "";
    zoomClone.draggable = false;
    zoomClone.style.cssText =
      "position:absolute;max-width:none;max-height:none;margin:0;padding:0;" +
      "border:0;user-select:none;-webkit-user-select:none;pointer-events:none;" +
      "transform-origin:center center;will-change:transform;";
    // 複本放 Shadow DOM：全頁掃描（carousel/下載/大圖偵測）
    // querySelectorAll("img") 找不到它，不會被誤認成貼文照片。
    zoomViewport.attachShadow({ mode: "open" }).appendChild(zoomClone);
    let drag = null;
    zoomViewport.addEventListener("pointerdown", (e) => {
      if (zoomLevel <= 0) return;
      e.preventDefault(); e.stopPropagation();
      drag = { x: e.clientX - panX, y: e.clientY - panY,
               startX: e.clientX, startY: e.clientY };
      zoomDragMoved = false;
      zoomDragging = true;
      zoomViewport.style.cursor = "grabbing";
      try { zoomViewport.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    }, true);
    zoomViewport.addEventListener("pointermove", (e) => {
      if (!drag) return;
      e.preventDefault(); e.stopPropagation();
      if (Math.abs(e.clientX - drag.startX) > 6 ||
          Math.abs(e.clientY - drag.startY) > 6) zoomDragMoved = true;
      panX = e.clientX - drag.x;
      panY = e.clientY - drag.y;
      applyLightboxZoom("none"); // 拖拉跟手不套 transition；內含 pan 邊界 clamp
    }, true);
    const endDrag = () => {
      drag = null; zoomDragging = false;
      if (zoomViewport) zoomViewport.style.cursor = zoomLevel > 0 ? "grab" : "";
    };
    zoomViewport.addEventListener("pointerup", endDrag, true);
    zoomViewport.addEventListener("pointercancel", endDrag, true);
    // FB 式：放大狀態下點一下照片（沒有拖拉）就縮回原本大小。
    zoomViewport.addEventListener("click", (e) => {
      if (zoomLevel <= 0) return;
      // v2.0.3：放大鍵那次點擊不能順便觸發「點照片縮回」。
      // 點擊路徑含放大鍵列、或距最近一次放大操作太近
      // （同一次點擊的尾巴），都忽略。
      try {
        const path = e.composedPath ? e.composedPath() : [];
        if (zoomBar && path.includes(zoomBar)) return;
      } catch (err) { /* 繼續用時間判斷 */ }
      if (Date.now() - lastZoomStepAt < 300) return;
      e.preventDefault(); e.stopPropagation();
      if (zoomDragMoved) { zoomDragMoved = false; return; }
      zoomLevel = 0; panX = 0; panY = 0;
      applyLightboxZoom("step"); // 平滑縮回，不要瞬間變小
    }, true);
    // 滾輪縮放（FB 式），同時不要捲到後面的留言欄。
    zoomViewport.addEventListener("wheel", (e) => {
      if (zoomLevel <= 0) return;
      e.preventDefault(); e.stopPropagation();
      const now = Date.now();
      if (now - lastWheelZoomAt < 180) return;
      lastWheelZoomAt = now;
      zoomStepLightbox(e.deltaY < 0 ? 1 : -1, "wheel");
    }, { capture: true, passive: false });
    document.body.appendChild(zoomViewport);
    return zoomViewport;
  }

  // v2.0.0 FB 式：裁切視窗 = 整個照片區（黑底區，留言欄左邊、
  // 滿版高），不是原圖矩形。原圖在照片區裡是 fit（上下/左右
  // 留黑邊）；放大第一段把圖片放大到填滿照片區（cover），
  // 超出的部分靠拖拉平移看，跟 FB 大圖一模一樣。
  function captureZoomBase() {
    if (!lightboxImg) return false;
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    let r;
    try { r = lightboxImg.getBoundingClientRect(); } catch (e) { return false; }
    if (!r || r.width < 50 || r.height < 50) return false;
    let photoRight = vw;
    try {
      const sidebarWidth = detectSidebarWidth(lightboxScope(lightboxImg), lightboxImg);
      if (sidebarWidth > 0) photoRight = vw - sidebarWidth;
      else {
        const pr = detectPhotoAreaRight(lightboxScope(lightboxImg), lightboxImg);
        if (pr > 0) photoRight = pr;
      }
    } catch (e) { /* 偵測失敗就用視窗右邊 */ }
    if (photoRight < 200) photoRight = vw;
    const left = 0, top = 0;
    const width = Math.min(photoRight, vw);
    const height = vh;
    if (width < 50 || height < 50) return false;
    // 複本中心照原圖實際中心（在照片區座標內），放大不跳位；
    // 但夾在照片區內，避免原圖溢出時中心跑到留言欄那邊。
    const centerX = Math.max(0, Math.min(width, r.left + r.width / 2 - left));
    const centerY = Math.max(0, Math.min(height, r.top + r.height / 2 - top));
    // cover 倍率：放大後圖片要蓋滿整個照片區（以中心為準，
    // 左右/上下都要蓋到）。原圖本來就填滿時，放大到 1.5。
    const cover = Math.max(
      2 * Math.max(centerX, width - centerX) / r.width,
      2 * Math.max(centerY, height - centerY) / r.height);
    const fill = cover > 1.02 ? cover : 1.5;
    const scales = [1, fill,
      Math.min(fill * 1.5, 5), Math.min(fill * 2.25, 6)];
    zoomBase = {
      left, top, width, height,
      imgW: r.width, imgH: r.height,
      centerX, centerY, vw, vh, scales,
    };
    zoomGeometryDirty = true;
    return true;
  }

  // pan 邊界：放大後圖片邊緣不准退進裁切視窗內露出黑邊/鄰圖；
  // 某方向放大後仍比視窗小（信箱黑邊）時，整張留在視窗內。
  function clampPan() {
    if (!zoomBase) { panX = 0; panY = 0; return; }
    const scale = currentZoomScale();
    const axis = (pan, center, imgSize, viewSize) => {
      const half = imgSize * scale / 2;
      // 該方向放大後仍比照片區小：置中鎖定，不露出多餘黑邊。
      if (half * 2 <= viewSize) return viewSize / 2 - center;
      const lo = viewSize - center - half; // 右/下邊緣貼齊視窗
      const hi = half - center;            // 左/上邊緣貼齊視窗
      return Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), pan));
    };
    panX = axis(panX, zoomBase.centerX, zoomBase.imgW, zoomBase.width);
    panY = axis(panY, zoomBase.centerY, zoomBase.imgH, zoomBase.height);
  }

  // 目前複本實際顯示的倍率（動畫中途是插值後的倍率）。
  // 解析 computed transform 的 matrix；拿不到就用上次目標倍率。
  function currentCloneScale() {
    try {
      const t = getComputedStyle(zoomClone).transform || "";
      const m = t.match(/matrix\(([^)]+)\)/);
      if (m) {
        const a = parseFloat(m[1].split(",")[0]);
        if (isFinite(a) && a > 0) return a;
      }
      const m3 = t.match(/matrix3d\(([^)]+)\)/);
      if (m3) {
        const a = parseFloat(m3[1].split(",")[0]);
        if (isFinite(a) && a > 0) return a;
      }
    } catch (e) { /* 用 zoomLastScale */ }
    return zoomLastScale || 1;
  }

  // mode: "step" 點按/按鍵 .45s 平滑加大或縮小（FB 式，不要
  // 一瞬間跳大）；"wheel" 滾輪逐段 .18s；"none" 拖拉平移/
  // 版面跟隨/重置，不套 transition（跟手、不遲滯）。
  function applyLightboxZoom(mode) {
    if (!lightboxImg) return;
    if (!mode) mode = "step";
    const scale = currentZoomScale();
    const animate = !reducedMotion() && mode !== "none" && !zoomDragging;
    const transition = mode === "wheel" ? ZOOM_WHEEL_TRANSITION : ZOOM_TRANSITION;
    const transitionMs =
      mode === "wheel" ? ZOOM_WHEEL_TRANSITION_MS : ZOOM_TRANSITION_MS;
    // 原圖永遠不動：清掉舊版可能留下的 transform，避免鄰圖露出。
    if (lightboxImg.style.transform) {
      lightboxImg.style.transform = lightboxImg.dataset.tifOrigTransform || "";
    }
    lightboxImg.dataset.tifScale = String(scale);
    if (zoomInBtn) {
      zoomInBtn.disabled = zoomLevel >= zoomScales().length - 1;
      zoomOutBtn.disabled = zoomLevel <= 0;
    }
    if (zoomLevel <= 0) {
      // 縮回 1x：先平滑縮回去再藏視窗，不要瞬間消失跳一下。
      if (animate && zoomViewport && zoomClone && zoomBase &&
          zoomViewport.style.display === "block") {
        const fromScale = currentCloneScale();
        panX = 0; panY = 0;
        zoomClone.style.transition = transition;
        zoomClone.style.transformOrigin = "center center";
        zoomClone.style.transform =
          "translate(-50%,-50%) translate(0px,0px) scale(1)";
        zoomViewport.dataset.tifScale = "1";
        zoomViewport.dataset.tifFromScale =
          String(Math.round(fromScale * 1000) / 1000);
        zoomViewport.dataset.tifToScale = "1";
        zoomViewport.dataset.tifTransition = transition;
        zoomLastScale = 1;
        if (zoomHideTimer) clearTimeout(zoomHideTimer);
        zoomHideTimer = setTimeout(() => {
          zoomHideTimer = null;
          if (zoomLevel <= 0 && zoomViewport) {
            zoomViewport.style.display = "none";
            zoomBase = null;
          }
        }, transitionMs + 20);
      } else {
        if (zoomViewport) zoomViewport.style.display = "none";
        if (zoomClone) {
          zoomClone.style.transition = "none";
          zoomClone.style.transform =
            "translate(-50%,-50%) translate(0px,0px) scale(1)";
        }
        zoomLastScale = 1;
        zoomBase = null;
      }
      return;
    }
    if (zoomHideTimer) { clearTimeout(zoomHideTimer); zoomHideTimer = null; }
    if (!ensureZoomViewport()) return;
    // 複本是不是還沒顯示：第一次顯示最容易瞬間跳大
    // （display:none→block 與最終 scale 同一幀寫入，
    // 瀏覽器沒有起點可動畫），下面要先提交起點再長大。
    const wasHidden = zoomViewport.style.display !== "block";
    // 視窗尺寸變了（resize/全螢幕）或照片區寬度變了
    // （留言欄收合/展開）就重新量照片區、重套幾何。
    if (!zoomBase || zoomBase.vw !== (window.innerWidth || 0) ||
        zoomBase.vh !== (window.innerHeight || 0)) {
      if (!captureZoomBase()) return;
    }
    if (zoomGeometryDirty) {
      zoomGeometryDirty = false;
      syncZoomClone(lightboxImg); // 放大當下重讀目前圖，不用舊複本
      let objectFit = "contain";
      try { objectFit = getComputedStyle(lightboxImg).objectFit || "contain"; }
      catch (e) { /* 用 contain */ }
      zoomClone.style.objectFit = objectFit;
      zoomClone.style.width = zoomBase.imgW + "px";
      zoomClone.style.height = zoomBase.imgH + "px";
      zoomClone.style.left = zoomBase.centerX + "px";
      zoomClone.style.top = zoomBase.centerY + "px";
      zoomViewport.style.left = zoomBase.left + "px";
      zoomViewport.style.top = zoomBase.top + "px";
      zoomViewport.style.width = zoomBase.width + "px";
      zoomViewport.style.height = zoomBase.height + "px";
    }
    clampPan();
    zoomViewport.style.cursor = zoomDragging ? "grabbing" : "grab";
    zoomViewport.dataset.tifScale = String(Math.round(scale * 1000) / 1000);
    zoomClone.style.transformOrigin = "center center";
    const targetTransform =
      "translate(-50%,-50%) translate(" + panX + "px," + panY + "px)" +
      " scale(" + scale + ")";
    if (wasHidden && animate) {
      // FB 式慢慢加大：先以原尺寸（第一段放大時 scale 1、
      // pan 0，跟原圖完全重疊）顯示，強制 reflow 把起點
      // 提交給瀏覽器，再套 transition 長到目標倍率。
      // 少了這一步，複本一出現就是最終大小＝瞬間跳大。
      const fromScale = zoomLevel <= 1 ? 1 : (zoomLastScale || 1);
      const fromPanX = fromScale === 1 ? 0 : panX;
      const fromPanY = fromScale === 1 ? 0 : panY;
      zoomClone.style.transition = "none";
      zoomClone.style.transform =
        "translate(-50%,-50%) translate(" + fromPanX + "px," +
        fromPanY + "px) scale(" + fromScale + ")";
      zoomViewport.style.display = "block";
      // 強制 reflow：讓瀏覽器先算出起點樣式，之後的
      // transform 變化才會被 transition 平滑動畫。
      void zoomClone.offsetWidth;
      void zoomViewport.offsetWidth;
      try { zoomClone.getBoundingClientRect(); } catch (e) { /* 忽略 */ }
      zoomViewport.dataset.tifFromScale =
        String(Math.round(fromScale * 1000) / 1000);
      zoomViewport.dataset.tifToScale =
        String(Math.round(scale * 1000) / 1000);
      zoomViewport.dataset.tifTransition = transition;
      zoomClone.style.transition = transition;
      zoomClone.style.transform = targetTransform;
    } else {
      // 已顯示中換段（再按放大/縮小、滾輪）：transition
      // 會從目前插值位置平滑走到新目標，中途連按也不跳。
      zoomViewport.style.display = "block";
      if (animate) {
        zoomViewport.dataset.tifFromScale =
          String(Math.round(currentCloneScale() * 1000) / 1000);
        zoomViewport.dataset.tifToScale =
          String(Math.round(scale * 1000) / 1000);
        zoomViewport.dataset.tifTransition = transition;
      }
      zoomClone.style.transition = animate ? transition : "none";
      zoomClone.style.transform = targetTransform;
    }
    zoomLastScale = scale;
  }

  function resetLightboxZoom() {
    zoomLevel = 0; panX = 0; panY = 0; zoomDragging = false;
    zoomDragMoved = false; zoomGeometryDirty = false;
    zoomLastScale = 1;
    if (zoomHideTimer) { clearTimeout(zoomHideTimer); zoomHideTimer = null; }
    zoomBase = null;
    invalidateZoomClone(); // 換圖/關閉後複本作廢，下次重新抓目前圖
    if (zoomViewport) zoomViewport.style.display = "none";
    if (zoomClone) {
      // 複本回到原尺寸，下次放大才有正確的動畫起點。
      zoomClone.style.transition = "none";
      zoomClone.style.transform =
        "translate(-50%,-50%) translate(0px,0px) scale(1)";
    }
    if (lightboxImg) {
      lightboxImg.style.transform = lightboxImg.dataset.tifOrigTransform || "";
      lightboxImg.style.cursor = "";
      delete lightboxImg.dataset.tifScale;
    }
    if (zoomInBtn) { zoomInBtn.disabled = false; zoomOutBtn.disabled = true; }
  }

  function bindPan(img) {
    // v2.0.0 FB 式：還沒放大時點一下大圖就放大填滿照片區，
    // 滾輪往上也放大；放大後的操作（拖拉/點按縮回/滾輪）
    // 都在裁切視窗上（ensureZoomViewport），原圖不再綁 pan，
    // 避免跟 Threads 自己的手勢打架。
    if (img.dataset.tifPanBound) return;
    img.dataset.tifPanBound = "1";
    img.addEventListener("click", (e) => {
      if (!modalIsOpen || img !== lightboxImg || zoomLevel > 0) return;
      e.preventDefault(); e.stopPropagation();
      zoomStepLightbox(1);
    }, true);
    img.addEventListener("wheel", (e) => {
      if (!modalIsOpen || img !== lightboxImg || zoomLevel > 0) return;
      if (e.deltaY >= 0) return;
      e.preventDefault(); e.stopPropagation();
      const now = Date.now();
      if (now - lastWheelZoomAt < 180) return;
      lastWheelZoomAt = now;
      zoomStepLightbox(1, "wheel");
    }, { capture: true, passive: false });
  }

  // v2.0.4：顯示/隱藏一律用 !important 寫 inline style。
  // 舊版 shadow CSS :host display:flex !important 蓋掉
  // inline display:none，關閉大圖後放大鍵殘留在 feed。
  function setZoomBarVisible(visible) {
    if (!zoomBar) return;
    zoomBar.style.setProperty(
      "display", visible ? "flex" : "none", "important");
  }

  // 切換顯示/隱藏、綁定目前大圖；開啟時開始追蹤原生按鍵，
  // 整排跟著它在照片區右上角一起移動，關閉時停止追蹤。
  function updateZoomBar() {
    if (!modalIsOpen) {
      stopZoomTracking();
      setZoomBarVisible(false);
      nativeAnchorEl = null;
      nativeAnchorKind = null;
      nativeAnchorInvalidSince = null;
      zoomBarCurrentRight = null;
      zoomBarCurrentTop = null;
      zoomBarPrevTargetRight = null;
      zoomBarSettled = false;
      zoomBarAnchorSnapped = false;
      zoomBarSnapPending = false;
      zoomBarSizeLocked = false;
      lastRenderedTransform = "";
      zoomBtnSize = ZOOM_BTN_FALLBACK_SIZE;
      zoomBarTop = ZOOMBAR_FALLBACK_TOP;
      zoomBarRight = zoomBarRightGap();
      if (lightboxImg) { resetLightboxZoom(); lightboxImg = null; lightboxSrc = ""; lightboxPath = ""; }
      else {
        // v2.0.4：沒有綁定大圖也要清放大視窗/複本，不殘留。
        if (zoomViewport) zoomViewport.style.display = "none";
        invalidateZoomClone();
        zoomLevel = 0; panX = 0; panY = 0; zoomBase = null;
      }
      return;
    }
    let img = findLightboxImage();
    if (!img) {
      // v1.9.2：側欄過渡/換圖瞬間可能短暫找不到大圖，
      // 已顯示的整排不要藏起來，避免閃爍；還沒顯示過才維持隱藏。
      if (!lightboxImg) setZoomBarVisible(false);
      return;
    }
    ensureZoomBar();
    if (!zoomBar) return;
    const src = img.currentSrc || img.src || "";
    const path = location.pathname || "";
    if (img !== lightboxImg || src !== lightboxSrc) {
      if (zoomLevel > 0 && lightboxImg && lightboxPath &&
          path === lightboxPath) {
        // v2.0.3：放大中、網址沒變（不是換圖導覽），只是
        // 掃描偵測到 img 節點被 React 換掉、currentSrc
        // 候選切換，或偵測誤判選到別的節點。絕不重置
        // 倍率（舊版在這裡重置＝放大一下下又變回原圖）；
        // 只換綁目前節點、同步複本，維持放大狀態。
        if (img !== lightboxImg && lightboxImg.isConnected) {
          // 舊節點還在、偵測卻選到別的節點：偵測抖動，
          // 維持原綁定與放大複本，什麼都不換。
          img = lightboxImg;
        } else {
        lightboxImg = img;
        lightboxSrc = src;
        if (img.dataset.tifOrigTransform === undefined) {
          img.dataset.tifOrigTransform = img.style.transform || "";
        }
        bindPan(img);
        img.style.cursor = "zoom-in";
        zoomGeometryDirty = true;
        syncZoomClone(img);
        if (captureZoomBase()) applyLightboxZoom("none");
        }
      } else {
      // 換了一張大圖：先還原舊圖、重置倍率，預載複本作廢。
      if (lightboxImg) resetLightboxZoom();
      invalidateZoomClone();
      lightboxImg = img;
      lightboxSrc = src;
      lightboxPath = path;
      zoomLevel = 0; panX = 0; panY = 0;
      if (img.dataset.tifOrigTransform === undefined) {
        img.dataset.tifOrigTransform = img.style.transform || "";
      }
      bindPan(img);
      img.style.cursor = "zoom-in";
      // 先把放大複本建好並預載同一張圖（視窗維持隱藏）：
      // 第一次放大時複本已解碼完成，能從原尺寸平滑長大，
      // 不會先閃一下黑底或空白再跳出大圖。
      syncZoomClone(img); // 預載目前這張（確切 currentSrc）
      applyLightboxZoom("none"); // 換圖重置，不套縮放動畫
      }
    } else {
      lightboxPath = path;
    }
    applyZoomBarPosition(img);
    setZoomBarVisible(true); // 橫排一列，絕不能用 block（會變直排）
    startZoomTracking(); // 跟著原生按鍵一起滑動
  }

  // mode 傳給 applyLightboxZoom：點按/按鍵 "step"（.45s
  // 慢慢加大/縮小），滾輪 "wheel"（.18s 逐段平滑）。
  function zoomStepLightbox(direction, mode) {
    if (!modalIsOpen || !lightboxImg) return;
    lastZoomStepAt = Date.now(); // 擋同一次點擊誤觸縮回（v2.0.3）
    // v2.0.2：按下放大這一刻重新確認目前顯示的是哪張，
    // 換圖/導覽後 lightboxImg 可能還是舊的；不同就換綁、
    // 作廢複本、重抓，絕不放大到別張圖。
    if (direction > 0) {
      const nowImg = findLightboxImage();
      const nowSrc = nowImg ? (nowImg.currentSrc || nowImg.src || "") : "";
      if (nowImg && (nowImg !== lightboxImg || nowSrc !== lightboxSrc)) {
        // v2.0.3：已在放大中且網址沒變時不重置（同
        // updateZoomBar），只換綁節點；還沒放大或真的
        // 換圖導覽才重置後重新綁定。
        const keepZoom = zoomLevel > 0 && lightboxPath &&
          (location.pathname || "") === lightboxPath;
        if (!keepZoom) {
          resetLightboxZoom();
          invalidateZoomClone();
        } else if (nowImg !== lightboxImg && lightboxImg.isConnected) {
          // 偵測抖動選到別的節點、舊節點還在：維持原綁定，
          // 直接往下放大目前這張，不換圖、不重置。
          zoomGeometryDirty = true;
          syncZoomClone(lightboxImg);
          if (zoomLevel === 0) captureZoomBase();
          const next0 = Math.max(0, Math.min(
            zoomScales().length - 1, zoomLevel + direction));
          if (next0 !== zoomLevel) {
            zoomLevel = next0;
            applyLightboxZoom(mode || "step");
          }
          return;
        }
        lightboxImg = nowImg;
        lightboxSrc = nowSrc;
        lightboxPath = location.pathname || "";
        if (nowImg.dataset.tifOrigTransform === undefined) {
          nowImg.dataset.tifOrigTransform = nowImg.style.transform || "";
        }
        bindPan(nowImg);
        nowImg.style.cursor = "zoom-in";
      }
      if (lightboxImg) syncZoomClone(lightboxImg);
    }
    // 第一次放大前先量照片區，算出「填滿照片區」的倍率。
    if (direction > 0 && zoomLevel === 0) captureZoomBase();
    const next = Math.max(0, Math.min(zoomScales().length - 1, zoomLevel + direction));
    if (next === zoomLevel) return;
    zoomLevel = next;
    if (zoomLevel === 0) { panX = 0; panY = 0; }
    applyLightboxZoom(mode || "step");
  }

  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      const target =
        (lightboxImg && lightboxImg.closest &&
          lightboxImg.closest('[role="dialog"], [aria-modal="true"], dialog')) ||
        document.documentElement;
      const p = target.requestFullscreen && target.requestFullscreen();
      if (p && p.catch) p.catch(() => { /* 不支援就維持原樣 */ });
    } catch (e) { /* 忽略 */ }
  }

  // 確保 overlay 還掛在 carousel 的父元素裡。
  // 重要：這裡「不」重算位置。overlay 的 left/top/width/height
  // 在 attach() 掛上的那一刻就寫死，之後掃描、捲動、resize
  // 都不再改，所以箭頭固定在同一個位置、不會跑來跑去。
  // React 把 overlay 節點清掉時，只是把同一個節點（帶著原本的
  // 固定位置）補回去。
  function ensureOverlay(el, entry) {
    const parent = el.parentElement;
    if (!parent) return false;
    if (entry.overlay.parentElement !== parent) {
      try {
        if (getComputedStyle(parent).position === "static") {
          parent.style.position = "relative";
        }
      } catch (e) { /* 忽略 */ }
      parent.appendChild(entry.overlay);
      entry.parent = parent;
    }
    entry.overlay.classList.toggle("tif-light", isLightTheme());
    entry.overlay.style.display = modalIsOpen ? "none" : "";
    updateButtons(el, entry);
    return true;
  }

  function attach(el) {
    // v2.1.0: Threads 原生已有翻頁箭頭，不再注入自製翻頁鍵。
    if (!el.dataset.tifHover) { el.dataset.tifHover="1"; el.addEventListener("mouseenter",()=>{hovered=el;}); el.addEventListener("mouseleave",()=>{if(hovered===el)hovered=null;}); }
    return;
    const existing = tracked.get(el);
    if (existing) {
      ensureOverlay(el, existing);
      return;
    }
    const parent = el.parentElement;
    if (!parent) return;
    // 父元素若是 static，先補 relative，讓 absolute 的 overlay
    // 以父元素為基準；同時 carousel 的 offsetLeft/offsetTop
    // 也會以這個父元素為 offsetParent，兩者基準一致。
    try {
      if (getComputedStyle(parent).position === "static") {
        parent.style.position = "relative";
      }
    } catch (e) { /* 忽略 */ }

    const overlay = document.createElement("div");
    overlay.className = OVERLAY_CLASS;
    // 定位一次、寫死：正好蓋住 carousel 的那個框。
    // 之後任何程式都不再改這四個值，箭頭位置固定。
    overlay.style.cssText =
      "position:absolute;" +
      "left:" + (el.offsetLeft || 0) + "px;" +
      "top:" + (el.offsetTop || 0) + "px;" +
      "width:" + (el.offsetWidth || el.clientWidth) + "px;" +
      "height:" + (el.offsetHeight || el.clientHeight) + "px;" +
      "pointer-events:none;z-index:5;margin:0;padding:0;border:0;" +
      (modalIsOpen ? "display:none;" : "");
    const root = overlay.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);

    const leftBtn = document.createElement("button");
    leftBtn.type = "button";
    leftBtn.className = "left";
    leftBtn.title = "上一張照片 (←)";
    leftBtn.setAttribute("aria-label", "上一張照片");
    leftBtn.innerHTML = CHEVRON_LEFT;

    const rightBtn = document.createElement("button");
    rightBtn.type = "button";
    rightBtn.className = "right";
    rightBtn.title = "下一張照片 (→)";
    rightBtn.setAttribute("aria-label", "下一張照片");
    rightBtn.innerHTML = CHEVRON_RIGHT;


    root.appendChild(leftBtn);
    root.appendChild(rightBtn);

    const entry = { overlay, root, leftBtn, rightBtn, parent: null };
    tracked.set(el, entry);
    try { el.dataset.threadsImageFlip = "1"; } catch (e) { /* 忽略 */ }

    const onClick = (direction) => (e) => {
      e.preventDefault();
      e.stopPropagation();
      flip(el, direction);
      setTimeout(() => updateButtons(el, entry), 350);
      if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
    };
    leftBtn.addEventListener("click", onClick(-1), true);
    rightBtn.addEventListener("click", onClick(1), true);
    // 不要讓按箭頭變成拖拉照片或點開照片。
    for (const btn of [leftBtn, rightBtn]) {
      btn.addEventListener("mousedown", (e) => e.stopPropagation(), true);
      btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    }

    // carousel 自己橫向捲動時，只更新箭頭顯示，不碰位置。
    el.addEventListener("scroll", () => updateButtons(el, entry), { passive: true });
    el.addEventListener("mouseenter", () => { hovered = el; });
    el.addEventListener("mouseleave", () => { if (hovered === el) hovered = null; });

    ensureOverlay(el, entry);
  }

  function prune() {
    // 只清真的被移出頁面的；暫時變成不可捲先留著，
    // updateButtons 會把箭頭藏起來，內容回來就自動恢復。
    for (const [el, entry] of [...tracked]) {
      if (!el.isConnected) {
        entry.overlay.remove();
        tracked.delete(el);
        if (hovered === el) hovered = null;
      }
    }
  }


  /* ---------- v1.9.0：下載原圖 / 複製連結 / J,K / 隱藏推薦欄 ---------- */

  const TOAST_CLASS = "threads-image-flip-toast";
  const COPY_CLASS = "threads-image-flip-copy";
  const DOWNLOAD_CLASS = "threads-image-flip-download";
  const SIDEBAR_TOGGLE_CLASS = "threads-image-flip-sidebar-toggle";
  const SIDEBAR_PREF_KEY = "tif-hide-recommend-sidebar";
  let toastEl = null, toastTimer = null;
  const copyEntries = new Map(); // post root -> {host, url, link}
  const downloadEntries = new Map(); // post root -> {host, row}
  const postRoots = new Map();   // post root -> url（J/K 用）
  let currentPostRoot = null;
  let sidebarEl = null, sidebarToggle = null;
  let sidebarHiddenPref = false;
  try { sidebarHiddenPref = localStorage.getItem(SIDEBAR_PREF_KEY) === "1"; } catch (e) { /* 忽略 */ }

  function showToast(text) {
    if (!document.body) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement("div");
      toastEl.className = TOAST_CLASS;
      toastEl.style.cssText =
        "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);" +
        "z-index:2147483001;background:rgba(38,38,38,.94);color:#fff;" +
        "padding:9px 16px;border-radius:999px;font-size:14px;line-height:1;" +
        "box-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:none;" +
        "opacity:0;transition:opacity .18s ease;" +
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Microsoft JhengHei",sans-serif;';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.style.opacity = "0"; }, 1600);
  }

  /* 下載原圖：srcset 取最大張；不亂刪 CDN 簽名參數（刪了會 403）。 */
  function bestImageUrl(img) {
    if (!img) return "";
    const srcset = img.getAttribute && img.getAttribute("srcset");
    if (srcset) {
      let best = "", bestW = -1;
      for (const part of srcset.split(",")) {
        const bits = part.trim().split(/\s+/);
        if (!bits[0]) continue;
        const w = bits[1] && /^\d+w$/.test(bits[1]) ? parseInt(bits[1], 10) : 0;
        if (w >= bestW) { bestW = w; best = bits[0]; }
      }
      if (best) return best;
    }
    return img.currentSrc || img.src || "";
  }

  function downloadFilename(url, postId) {
    let id = postId || "";
    if (!id) {
      const m = /\/post\/([^/?#]+)/.exec(location.pathname || "");
      if (m) id = m[1];
    }
    if (!id) {
      try {
        const base = new URL(url).pathname.split("/").pop() || "";
        id = base.replace(/\.[a-z0-9]+$/i, "");
      } catch (e) { /* 忽略 */ }
    }
    id = (id || "image").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || "image";
    return "threads-" + id + ".jpg";
  }

  async function downloadImage(img, postId) {
    const url = bestImageUrl(img);
    if (!url) { showToast("找不到圖片"); return; }
    const filename = downloadFilename(url, postId);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error("fetch " + resp.status);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) {} }, 4000);
      showToast("已下載原圖");
    } catch (e) {
      // 跨域或網路擋住時，開新分頁讓使用者自己存。
      window.open(url, "_blank", "noopener");
      showToast("已在新分頁開啟原圖");
    }
  }

  /* 下載原圖：貼文下排動作列（讚/留言/轉發/分享那排）最右邊，
     跟原生圖示同尺寸、同顏色、同間距，像原本就有的一樣。 */

  const ACTION_LABEL_RE =
    /like|unlike|comment|reply|repost|share|save|bookmark|quote|讚|喜歡|按讚|回覆|回應|留言|轉發|轉帖|分享|儲存|收藏|引用/i;
  const ACTION_EXCLUDE_RE =
    /more options|more|options|follow|unfollow|close|back|更多|選項|追蹤|取消追蹤|關閉|返回/i;

  function actionLabel(el) {
    const parts = [];
    if (el.getAttribute) {
      parts.push(el.getAttribute("aria-label") || "");
      parts.push(el.getAttribute("title") || "");
    }
    if (el.querySelector) {
      for (const svg of el.querySelectorAll("svg")) {
        if (svg.getAttribute) {
          parts.push(svg.getAttribute("aria-label") || "");
          const t = svg.querySelector && svg.querySelector("title");
          if (t) parts.push(t.textContent || "");
        }
      }
    }
    return parts.join(" ");
  }

  // 結構偵測（v1.9.5）：Threads 動作鍵可能只有 SVG、沒有 aria-label。
  // 一顆原生動作鍵的長相：含一個小 SVG、文字只有數字（讚數）或空白、
  // 高度約 28-48px、寬度約 20-96px（圖示+數字）。
  function isStructuralIconControl(el) {
    if (!el.querySelector) return false;
    if (el.querySelector("img, video")) return false; // 頭像/照片不是動作鍵
    const svg = el.querySelector("svg");
    if (!svg) return false;
    const text = (el.textContent || "").trim().replace(/\s+/g, "");
    if (text.length > 8) return false;
    if (text && !/^[\d.,萬千kKmM+]+$/.test(text)) return false;
    // 連到貼文/個人檔案的是時間/帳號連結，不是動作鍵。
    if (el.tagName === "A") {
      const href = el.getAttribute("href") || "";
      if (/\/@[^/]+(\/post\/|\/?($|\?))/.test(href)) return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) {
      if (r.height < 24 || r.height > 56) return false;
      if (r.width < 18 || r.width > 100) return false;
    }
    const sr = svg.getBoundingClientRect();
    if ((sr.width > 0 || sr.height > 0) &&
        (sr.width < 13 || sr.width > 32 || sr.height < 13 || sr.height > 32)) {
      return false;
    }
    return true;
  }

  function dedupeNestedControls(list) {
    // 外框和內層同時符合時只留內層，避免同一顆鍵算兩次。
    return list.filter((el) =>
      !list.some((other) => other !== el && el.contains(other)));
  }

  function findActionControls(root) {
    const labeled = [], structural = [];
    for (const el of root.querySelectorAll('button, [role="button"], a')) {
      if (el.classList && (el.classList.contains(DOWNLOAD_CLASS) ||
          el.classList.contains(COPY_CLASS))) continue;
      if (el.closest && el.closest("." + DOWNLOAD_CLASS)) continue;
      const label = actionLabel(el);
      if (ACTION_EXCLUDE_RE.test(label) && !ACTION_LABEL_RE.test(label)) continue;
      if (ACTION_LABEL_RE.test(label)) labeled.push(el);
      else if (isStructuralIconControl(el)) structural.push(el);
    }
    return dedupeNestedControls(labeled.concat(structural));
  }

  // 動作列 = 含 4-6 顆小圖示鍵、同一排（top 接近）、高度不超過
  // 約 72px、文字只有數字的小容器。有 aria-label 的鍵 3 顆也可。
  // 不靠 class 名稱，也不靠 aria-label（v1.9.5 結構偵測）。
  function findActionRow(root, controls) {
    if (controls.length < 3) return null;
    let best = null, bestScore = Infinity;
    const seen = new Set();
    for (const control of controls) {
      let node = control.parentElement;
      for (let depth = 0; node && node !== root && depth < 8;
           depth++, node = node.parentElement) {
        if (seen.has(node)) continue;
        seen.add(node);
        const inside = controls.filter((c) => node.contains(c));
        if (inside.length < 3 || inside.length > 8) continue;
        const labeledCount = inside.filter(
          (c) => ACTION_LABEL_RE.test(actionLabel(c))).length;
        if (inside.length < 4 && labeledCount < 3) continue;
        // 含大照片的是整篇貼文框，不是動作列。
        let hasBig = false;
        for (const img of node.querySelectorAll("img")) {
          const r = img.getBoundingClientRect();
          if (r.width >= 120 && r.height >= 120) { hasBig = true; break; }
        }
        if (hasBig) continue;
        const text = (node.textContent || "").trim().replace(/\s+/g, "");
        if (text.length > 48) continue; // 動作列只有數字
        const r = node.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) {
          if (r.height > 76 || r.width < 150) continue;
        }
        // 同一排：各鍵 top 接近、高度相近。
        const rects = inside.map((c) => c.getBoundingClientRect())
          .filter((cr) => cr.width > 0 || cr.height > 0);
        if (rects.length >= 3) {
          const tops = rects.map((cr) => cr.top);
          if (Math.max(...tops) - Math.min(...tops) > 12) continue;
        }
        const score =
          Math.abs(inside.length - 5) * 300 +
          node.querySelectorAll("*").length +
          Math.max(0, r.height - 52) * 8 -
          labeledCount * 20;
        if (score < bestScore) { bestScore = score; best = node; }
      }
    }
    return best;
  }

  // 貼文裡的大照片（排除頭像）；carousel 取目前捲到的那張。
  // v1.9.5：不再排除 modal 內照片（大圖側欄也要能下載），
  // 尺寸門檻放寬，影片封面也算有媒體。
  function postImages(root) {
    const imgs = [];
    for (const img of root.querySelectorAll("img")) {
      const r = img.getBoundingClientRect();
      const big = (r.width >= 100 && r.height >= 100) ||
        (r.width >= 80 && r.height >= 80) ||
        (img.naturalWidth >= 200 && r.width >= 60);
      if (big) imgs.push(img);
    }
    return imgs;
  }

  function postHasMedia(root) {
    if (postImages(root).length) return true;
    for (const v of root.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width >= 80 && r.height >= 80) return true;
      if (v.getAttribute && v.getAttribute("poster")) return true;
    }
    return false;
  }

  function currentPostImage(root) {
    const imgs = postImages(root);
    if (!imgs.length) {
      // 大圖側欄那篇本身沒照片（照片在左邊大圖區）：下載大圖那張。
      return modalIsOpen ? findLightboxImage() : null;
    }
    if (imgs.length === 1) return imgs[0];
    // 目前最完整顯示在畫面/容器裡的那張（carousel 捲到哪張算哪張）。
    let best = imgs[0], bestScore = -Infinity;
    for (const img of imgs) {
      const r = img.getBoundingClientRect();
      let score = 0;
      // 與視窗交集面積
      const iw = Math.max(0, Math.min(r.right, window.innerWidth || r.right) -
        Math.max(r.left, 0));
      const ih = Math.max(0, Math.min(r.bottom, window.innerHeight || r.bottom) -
        Math.max(r.top, 0));
      score = iw * ih;
      // carousel 容器內：被容器裁掉的部份不算顯示。
      let node = img.parentElement;
      for (let d = 0; node && node !== root && d < 8; d++, node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 24) {
          const cr = node.getBoundingClientRect();
          const cw = Math.max(0, Math.min(r.right, cr.right) - Math.max(r.left, cr.left));
          const ch = Math.max(0, Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top));
          score = Math.min(score, cw * ch);
          break;
        }
      }
      if (score > bestScore) { bestScore = score; best = img; }
    }
    return best;
  }

  const DOWNLOAD_CSS = `
    :host { all: initial; display: inline-flex; align-items: center;
      vertical-align: middle; position: relative; z-index: 5; }
    button { all: unset; box-sizing: border-box;
      width: var(--tif-dl-hit-w, var(--tif-dl-hit, 36px));
      height: var(--tif-dl-hit-h, var(--tif-dl-hit, 36px));
      padding: 0; margin: 0;
      border-radius: 50%; display: grid; place-items: center; cursor: pointer;
      color: var(--tif-dl-color, inherit); background: transparent;
      transition: background .15s ease, transform .15s ease, opacity .15s ease;
      -webkit-tap-highlight-color: transparent; user-select: none; }
    button svg { width: var(--tif-dl-icon, 22px); height: var(--tif-dl-icon, 22px);
      display: block; }
    button:hover { background: rgba(128,128,128,.16); transform: scale(1.06); }
    button:active { transform: scale(.92); }
    button:focus-visible { outline: 2px solid rgba(128,128,128,.7); outline-offset: 1px; }
    @media (prefers-reduced-motion: reduce) { button { transition: none; } }
  `;

  // 量原生動作鍵的圖示尺寸/顏色/間距，下載/複製鍵照抄，才會像原生的。
  // v1.9.8 間距修正：v1.9.7 使用者截圖仍寬。量截圖（382px 寬）：
  // 原生圖示中心距（轉發→分享）約 39px，我們儲存→下載 50px、
  // 下載→複製 54px，寬 11-15px。原因：我們按鍵盒比圖示寬、圖示置中，
  // 加上父層 flex gap / wrapper padding，盒間距對了、圖示間距還是寬。
  // 修法不再猜盒模型：(1) 按鍵寬 = 圖示寬（22px）、padding 0；
  // (2) 插入後實測我們圖示中心 vs 前一顆圖示中心，用 margin-left
  // 微調（可為負，抵銷父層 gap/padding）到中心距 = 原生圖示中心距。
  // 原生中心距取「前一顆無數字」相鄰對（轉發→分享這種）的中位數，
  // 有數字那對（愛心→留言）中間夾數字，不拿來算。
  function median(nums) {
    const a = nums.filter((n) => isFinite(n)).sort((x, y) => x - y);
    if (!a.length) return null;
    return a[Math.floor(a.length / 2)];
  }

  function nativeIconRect(ctl) {
    const svg = ctl && ctl.querySelector && ctl.querySelector("svg");
    const el = svg || ctl;
    if (!el || !el.getBoundingClientRect) return null;
    const r = el.getBoundingClientRect();
    return r && r.width > 0 ? r : null;
  }

  function hostIconRect(host) {
    const svg = host && host.shadowRoot &&
      host.shadowRoot.querySelector("svg");
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return r && r.width > 0 ? r : null;
  }

  // 原生圖示中心距（pitch）：前一顆無數字的相鄰對中位數。
  function nativeIconPitch(sorted, iconSize) {
    const pitches = [];
    for (let i = 1; i < sorted.length; i++) {
      if ((sorted[i - 1].textContent || "").trim()) continue;
      const a = nativeIconRect(sorted[i - 1]);
      const b = nativeIconRect(sorted[i]);
      if (!a || !b) continue;
      const pitch = (b.left + b.width / 2) - (a.left + a.width / 2);
      if (pitch >= 28 && pitch <= 72) pitches.push(pitch);
    }
    const p = median(pitches);
    return p === null ? iconSize + 17 : Math.round(p);
  }

  function styleDownloadHost(host, controls, row) {
    let iconSize = 22, hitH = 36, color = "";
    const sorted = [...controls].sort((a, b) =>
      a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const sample = sorted[0] || controls[0];
    try {
      const iconWidths = [];
      for (const ctl of sorted) {
        const svg = ctl.querySelector && ctl.querySelector("svg");
        if (svg) {
          const r = svg.getBoundingClientRect();
          if (r.width >= 14 && r.width <= 32) iconWidths.push(r.width);
          if (!color) {
            const c = getComputedStyle(svg).color;
            if (c && c !== "rgba(0, 0, 0, 0)") color = c;
          }
        }
      }
      const iw = median(iconWidths);
      if (iw) iconSize = Math.round(iw);
      const heights = [];
      for (const ctl of sorted) {
        const r = ctl.getBoundingClientRect();
        if (r.height >= 24 && r.height <= 56) heights.push(r.height);
      }
      const h = median(heights);
      if (h) hitH = Math.round(h);
      if (!color && sample) {
        const c = getComputedStyle(sample).color;
        if (c && c !== "rgba(0, 0, 0, 0)") color = c;
      }
    } catch (e) { /* 用預設值 */ }
    host.style.marginLeft = "0px";
    host.style.padding = "0";
    host.style.setProperty("--tif-dl-icon", iconSize + "px");
    // 按鍵寬 = 圖示寬，不留置中空白，圖示位置才量得準。
    host.style.setProperty("--tif-dl-hit-w", iconSize + "px");
    host.style.setProperty("--tif-dl-hit-h", hitH + "px");
    host.style.setProperty("--tif-dl-hit", hitH + "px");
    if (color) host.style.setProperty("--tif-dl-color", color);
    const pitch = nativeIconPitch(sorted, iconSize);
    host.dataset.tifPitch = String(pitch);
    return { pitch, sorted };
  }

  // 插入後對齊：實測圖示中心，margin-left 微調到中心距 = 原生 pitch。
  // 父層 gap/padding/wrapper 多寬都一次抵銷；差 <=1px 不動，避免抖。
  function alignActionHost(host, prevRect, pitch) {
    try {
      if (!host || !host.isConnected || !prevRect || !pitch) return;
      const mine = hostIconRect(host);
      if (!mine) return;
      const targetCenter = prevRect.left + prevRect.width / 2 + pitch;
      const delta = targetCenter - (mine.left + mine.width / 2);
      if (Math.abs(delta) <= 1) return;
      const cur = parseFloat(host.style.marginLeft) || 0;
      host.style.marginLeft = Math.round(cur + delta) + "px";
    } catch (e) { /* 對齊失敗不影響功能 */ }
  }

  function lastNativeIconRect(controls, row) {
    const inRow = controls.filter((c) => !row || row.contains(c));
    const list = (inRow.length ? inRow : controls).slice().sort((a, b) =>
      a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    return list.length ? nativeIconRect(list[list.length - 1]) : null;
  }

  function ensureDownloadButton(root, info, opts) {
    const existing = downloadEntries.get(root);
    if (existing && existing.host.isConnected) return true;
    if (existing) downloadEntries.delete(root);
    // 沒照片的貼文不顯示；但大圖側欄（allowNoImage / modal 內）
    // 照片在大圖區不在貼文框裡，照樣顯示、下載大圖那張。
    const allowNoImage = (opts && opts.allowNoImage) || inModal(root);
    if (!allowNoImage && !postHasMedia(root)) return false;
    const controls = findActionControls(root);
    const row = findActionRow(root, controls);
    if (!row) return false;
    // 防重複：同一排已有下載鍵就不加。
    if (row.querySelector && row.querySelector("." + DOWNLOAD_CLASS)) return true;
    const host = document.createElement("span");
    host.className = DOWNLOAD_CLASS;
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = DOWNLOAD_CSS;
    shadow.appendChild(style);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = "下載原圖";
    btn.setAttribute("aria-label", "下載原圖");
    btn.innerHTML = ICON_DOWNLOAD;
    shadow.appendChild(btn);
    const rowControls = controls.filter((ctl) => row.contains(ctl));
    const dlStyle = styleDownloadHost(host,
      rowControls.length ? rowControls : controls, row);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      downloadImage(currentPostImage(root), info && info.id);
      if (btn.blur) btn.blur();
    }, true);
    btn.addEventListener("mousedown", (e) => e.stopPropagation(), true);
    btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    // 動作列右邊（儲存鍵之後）；複製鍵已在排裡時插在它前面，
    // 順序固定：原生鍵 → 下載 → 複製連結。
    const copyHost = row.querySelector && row.querySelector("." + COPY_CLASS);
    if (copyHost) row.insertBefore(host, copyHost);
    else row.appendChild(host);
    alignActionHost(host, lastNativeIconRect(controls, row), dlStyle.pitch);
    // 下載插進來會推擠複製鍵，複製鍵重新對齊到下載圖示右邊一個 pitch。
    if (copyHost) {
      alignActionHost(copyHost, hostIconRect(host),
        parseFloat(copyHost.dataset.tifPitch) || dlStyle.pitch);
    }
    downloadEntries.set(root, { host, row });
    return true;
  }

  // 大圖檢視：留言欄那篇貼文可能沒有 /post/ 連結可掃，
  // 直接在 dialog 裡用結構偵測找動作列補下載鍵（v1.9.5）。
  function scanLightboxDownloadButtons() {
    if (!modalIsOpen || !document.body) return 0;
    let attached = 0;
    const scopes = [];
    for (const d of document.querySelectorAll(
      '[role="dialog"], [aria-modal="true"], dialog[open]')) {
      if (isVisibleBox(d)) scopes.push(d);
    }
    for (const scope of scopes) {
      const m = /\/post\/([^/?#]+)/.exec(location.pathname || "");
      const info = { id: m ? m[1] : "",
        url: location.origin + (location.pathname || "") };
      if (!scope.querySelector("." + DOWNLOAD_CLASS) &&
          ensureDownloadButton(scope, info, { allowNoImage: true })) attached++;
      // 大圖留言欄主貼文下排也要複製連結鍵（在下載鍵右邊）。
      if (!scope.querySelector("." + COPY_CLASS)) {
        ensureCopyButton(scope, info, { allowNoImage: true });
      }
    }
    return attached;
  }

  /* 一鍵複製貼文連結 */
  function postLinkInfo(a) {
    try {
      const u = new URL(a.href, location.href);
      const m = /^\/(@[^/]+)\/post\/([^/?#]+)/.exec(u.pathname);
      if (!m) return null;
      return { url: u.origin + u.pathname, id: m[2] };
    } catch (e) { return null; }
  }

  function findPostRoot(link, id) {
    const article = link.closest && link.closest("article");
    if (article) return article;
    // 往上爬到「再上去就會包含別篇貼文連結」為止，那就是這篇的框。
    let node = link;
    for (let depth = 0; depth < 12 && node.parentElement &&
         node.parentElement !== document.body; depth++) {
      const parent = node.parentElement;
      let hasOther = false;
      for (const a of parent.querySelectorAll('a[href*="/post/"]')) {
        const info = postLinkInfo(a);
        if (info && info.id !== id) { hasOther = true; break; }
      }
      if (hasOther) break;
      node = parent;
    }
    return node === link ? link.parentElement : node;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) { /* 改用舊方法 */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;left:-9999px;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }

  // 複製連結鍵跟下載鍵共用同一套樣式/量測（DOWNLOAD_CSS +
  // styleDownloadHost）：同圖示尺寸、同按鍵大小、同顏色、
  // margin-left 同為量到的原生鍵間距，間距完全一樣。
  function ensureCopyButton(root, info, opts) {
    const existing = copyEntries.get(root);
    if (existing && existing.host.isConnected) return true;
    if (existing) copyEntries.delete(root);
    if (!info || !info.url) return false;
    const controls = findActionControls(root);
    const row = findActionRow(root, controls);
    if (!row) return false;
    if (row.querySelector && row.querySelector("." + COPY_CLASS)) return true;
    const host = document.createElement("span");
    host.className = COPY_CLASS;
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = DOWNLOAD_CSS;
    shadow.appendChild(style);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = "複製貼文連結";
    btn.setAttribute("aria-label", "複製貼文連結");
    btn.innerHTML = ICON_LINK;
    shadow.appendChild(btn);
    const rowControls = controls.filter((ctl) => row.contains(ctl));
    const cpStyle = styleDownloadHost(host,
      rowControls.length ? rowControls : controls, row);
    const url = info.url;
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      showToast(await copyText(url) ? "已複製連結" : "複製失敗");
      if (btn.blur) btn.blur();
    }, true);
    btn.addEventListener("mousedown", (e) => e.stopPropagation(), true);
    btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    row.appendChild(host); // 下排最後一顆：原生鍵 → 下載 → 複製連結
    const dlHost = row.querySelector && row.querySelector("." + DOWNLOAD_CLASS);
    alignActionHost(host,
      dlHost ? hostIconRect(dlHost) : lastNativeIconRect(controls, row),
      cpStyle.pitch);
    copyEntries.set(root, { host, row, url });
    return true;
  }

  function scanCopyButtons() {
    if (!document.body) return;
    for (const [root, entry] of [...downloadEntries]) {
      if (!root.isConnected) downloadEntries.delete(root);
    }
    for (const [root, entry] of [...copyEntries]) {
      if (!root.isConnected) { copyEntries.delete(root); }
      else if (!entry.host.isConnected && entry.row && entry.row.isConnected) {
        entry.row.appendChild(entry.host); // React 清掉就補回下排最後
      }
    }
    // 清掉舊版留在時間旁邊的複製鍵（不在下排動作列裡的）。
    const trackedCopyHosts = new Set(
      [...copyEntries.values()].map((e) => e.host));
    for (const host of document.querySelectorAll("." + COPY_CLASS)) {
      if (!trackedCopyHosts.has(host)) host.remove();
    }
    for (const root of [...postRoots.keys()]) {
      if (!root.isConnected) postRoots.delete(root);
    }
    const links = document.body.querySelectorAll('a[href*="/post/"]');
    let dlRoots = 0, dlAttached = 0;
    for (const link of links) {
      if (link.closest && link.closest("header, nav")) continue;
      const info = postLinkInfo(link);
      if (!info) continue;
      const root = findPostRoot(link, info.id);
      if (!root || root === document.body) continue;
      const modalLink = inModal(link);
      dlRoots++;
      if (ensureDownloadButton(root, info,
          { allowNoImage: modalLink })) dlAttached++;
      // 複製連結鍵也在下排（下載鍵右邊）；大圖側欄也要。
      ensureCopyButton(root, info, { allowNoImage: modalLink });
      // J/K 只在貼文列表。
      if (modalLink) continue;
      if (!postRoots.has(root)) postRoots.set(root, info.url);
    }
    dlAttached += scanLightboxDownloadButtons();
    const sig = dlRoots + "/" + dlAttached + "/" +
      document.querySelectorAll("." + DOWNLOAD_CLASS).length;
    if (sig !== scanCopyButtons._sig) {
      scanCopyButtons._sig = sig;
      try {
        console.debug("[Threads翻頁] 下載鍵掃描 roots=" + dlRoots +
          " attached=" + dlAttached + " total=" +
          document.querySelectorAll("." + DOWNLOAD_CLASS).length +
          " modal=" + modalIsOpen);
      } catch (e) { /* 忽略 */ }
    }
  }

  /* 鍵盤 J / K 跳貼文 */
  function sortedPostRoots() {
    const roots = [...postRoots.keys()].filter((r) => r.isConnected);
    roots.sort((a, b) =>
      a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return roots;
  }

  function jumpPost(direction) {
    const roots = sortedPostRoots();
    if (!roots.length) return;
    let idx = currentPostRoot ? roots.indexOf(currentPostRoot) : -1;
    if (idx < 0) {
      // 以目前畫面最上面那篇（頂端最接近 80px）為起點。
      let bestDist = Infinity;
      roots.forEach((r, i) => {
        const d = Math.abs(r.getBoundingClientRect().top - 80);
        if (d < bestDist) { bestDist = d; idx = i; }
      });
      if (direction > 0 && roots[idx].getBoundingClientRect().top < 60) idx += 1;
    } else {
      idx += direction;
    }
    idx = Math.max(0, Math.min(roots.length - 1, idx));
    const target = roots[idx];
    currentPostRoot = target;
    try {
      if (target.scrollIntoView) {
        target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      }
    } catch (e) { /* 忽略 */ }
    // 短暫highlight，讓眼睛跟得上跳到哪篇。
    const prevOutline = target.style.outline;
    const prevOffset = target.style.outlineOffset;
    target.style.outline = "2px solid rgba(128,128,128,.65)";
    target.style.outlineOffset = "4px";
    target.dataset.tifJumped = "1";
    setTimeout(() => {
      target.style.outline = prevOutline;
      target.style.outlineOffset = prevOffset;
      delete target.dataset.tifJumped;
    }, 1200);
  }

  /* 隱藏 / 顯示「追蹤建議」欄 */
  function findRecommendSidebar() {
    if (sidebarEl && sidebarEl.isConnected) return sidebarEl;
    sidebarEl = null;
    if (!document.body) return null;
    const vw = window.innerWidth || 0;
    const labels = document.body.querySelectorAll("span, div, h2, h3");
    for (const el of labels) {
      if (el.childElementCount > 0) continue;
      const text = (el.textContent || "").trim();
      if (text !== "追蹤建議" && text !== "Suggested for you") continue;
      if (inModal(el)) continue;
      let node = el.parentElement, best = null;
      for (let depth = 0; depth < 10 && node && node !== document.body; depth++) {
        const r = node.getBoundingClientRect();
        if (r.width >= 260 && r.width <= 460 && r.height > 300 &&
            r.right >= vw - 60 && !(node.querySelector && node.querySelector("article"))) {
          best = node; // 取最外層符合的欄位框
        }
        node = node.parentElement;
      }
      if (best) { sidebarEl = best; return best; }
    }
    return null;
  }

  function ensureSidebarToggle() {
    if (sidebarToggle && sidebarToggle.isConnected) return sidebarToggle;
    if (!document.body) return null;
    sidebarToggle = document.createElement("button");
    sidebarToggle.type = "button";
    sidebarToggle.className = SIDEBAR_TOGGLE_CLASS;
    sidebarToggle.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:2147483000;" +
      "background:rgba(38,38,38,.88);color:#fff;border:1px solid rgba(255,255,255,.12);" +
      "border-radius:999px;padding:7px 13px;font-size:13px;line-height:1;cursor:pointer;" +
      "box-shadow:0 1px 6px rgba(0,0,0,.3);display:none;" +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Microsoft JhengHei",sans-serif;';
    sidebarToggle.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      sidebarHiddenPref = !sidebarHiddenPref;
      try { localStorage.setItem(SIDEBAR_PREF_KEY, sidebarHiddenPref ? "1" : "0"); } catch (err) {}
      applySidebarState();
      if (sidebarToggle.blur) sidebarToggle.blur();
    }, true);
    document.body.appendChild(sidebarToggle);
    return sidebarToggle;
  }

  function updateSidebarToggleVisibility() {
    if (!sidebarToggle) return;
    sidebarToggle.style.display =
      (!modalIsOpen && sidebarEl && sidebarEl.isConnected) ? "" : "none";
  }

  function applySidebarState() {
    const el = findRecommendSidebar();
    if (el) {
      if (sidebarHiddenPref) {
        if (el.dataset.tifSidebarHidden !== "1") {
          el.dataset.tifOrigDisplay = el.style.display || "";
          el.dataset.tifSidebarHidden = "1";
        }
        el.style.display = "none";
      } else if (el.dataset.tifSidebarHidden === "1") {
        el.style.display = el.dataset.tifOrigDisplay || "";
        delete el.dataset.tifSidebarHidden;
      }
    }
    ensureSidebarToggle();
    if (sidebarToggle) {
      sidebarToggle.textContent = sidebarHiddenPref ? "顯示推薦欄" : "隱藏推薦欄";
      sidebarToggle.title = sidebarHiddenPref ? "顯示右邊追蹤建議欄" : "隱藏右邊追蹤建議欄";
    }
    updateSidebarToggleVisibility();
  }

  /* ---------- 掃描（SPA / 懶載入） ---------- */
  // 掃描只做三件事：清掉離開頁面的、補回被清掉的 overlay（不改位置）、
  // 找新的 carousel。絕不重算已掛上箭頭的位置。

  let scanTimer = null;

  function scan() {
    scanTimer = null;
    prune();
    applyModalState();
    for (const [el, entry] of [...tracked]) ensureOverlay(el, entry);
    // 燈箱開著時不掛新的（燈箱裡的 carousel 本來就會被排除，
    // 這裡再保險一次，避免大圖檢視期間掛到奇怪的地方）。
    if (!modalIsOpen) {
      for (const el of findCarousels()) attach(el);
      applySidebarState();
    }
    // 下載鍵大圖側欄也要（v1.9.5），所以燈箱開著也掃；
    // carousel 箭頭仍只在貼文列表掛。
    scanCopyButtons();
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(scan, 250);
  }

  let lastModalCheck = 0;
  const mutationObserver = new MutationObserver((mutations) => {
    // 燈箱開/關通常伴隨 DOM 增減，先即時切換箭頭顯示，
    // 不用等掃描的 250ms（節流 100ms，避免頻繁檢查）。
    const now = Date.now();
    if (now - lastModalCheck > 100) {
      lastModalCheck = now;
      applyModalState();
    }
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.classList && (node.classList.contains(OVERLAY_CLASS) ||
            node.classList.contains(ZOOMBAR_CLASS) ||
            node.classList.contains(TOAST_CLASS) ||
            node.classList.contains(COPY_CLASS) ||
            node.classList.contains(DOWNLOAD_CLASS) ||
            node.classList.contains(SIDEBAR_TOGGLE_CLASS))) continue;
        scheduleScan();
        return;
      }
      for (const node of m.removedNodes) {
        if (node.nodeType === 1 && node.classList &&
            node.classList.contains(OVERLAY_CLASS)) {
          scheduleScan();
          return;
        }
      }
    }
  });

  function start() {
    if (!document.body) return;
    scan();
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    // 保險掃描：懶載入完成後才變成可捲的 carousel 也補得上。
    // 掃描不改已掛箭頭的位置，所以定期跑不會造成亂跑。
    setInterval(scheduleScan, 3000);
    // 燈箱狀態保險檢查（只切換 display，不碰位置）。
    setInterval(applyModalState, 700);
  }

  // 頁面捲動 / 視窗 resize：排掃描找新貼文；放大鍵位置由
  // 追蹤迴圈跟著原生按鍵走，resize/全螢幕/側欄開合都會自然跟上。
  window.addEventListener("scroll", scheduleScan, { passive: true, capture: true });
  // resize/全螢幕：原生按鍵尺寸/top 可能變，解鎖重測一次；
  // 平常鎖定，避免 hover 縮放讓放大鍵跟著抖（v2.0.3）。
  window.addEventListener("resize", () => {
    zoomBarSizeLocked = false;
    scheduleScan();
  }, { passive: true });
  document.addEventListener("fullscreenchange", () => {
    zoomBarSizeLocked = false;
    scheduleScan();
  });

  function isTyping(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
      target.isContentEditable ||
      (target.closest && target.closest('[contenteditable="true"], [role="textbox"]'));
  }

  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (modalIsOpen) return; // 大圖檢視時不攔截方向鍵
    if (isTyping(e.target)) return;
    if (e.key === "j" || e.key === "J") { e.preventDefault(); jumpPost(1); return; }
    if (e.key === "k" || e.key === "K") { e.preventDefault(); jumpPost(-1); return; }
    if (!hovered || !hovered.isConnected) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      flip(hovered, 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      flip(hovered, -1);
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
