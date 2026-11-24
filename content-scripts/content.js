// AdSphere - In-Page Content Script & Comprehensive Metadata Extractor
// Features: Draggable Shadow DOM <saved-sorted-panel> with Session Reset,
// Dual Sniffer Listener (GraphQL + DOM), Language-Agnostic Extraction of Brand,
// Instagram Handle, Real Creative Media (Video, High-Res Image, Carousel),
// Primary Ad Copy, Headline, Link Preview, Dimensions, Platforms, and Longevity.

(function () {
  'use strict';

  if (window.__ADSPHERE_CONTENT_LOADED__) return;
  window.__ADSPHERE_CONTENT_LOADED__ = true;

  const capturedAds = new Map();
  let panel = null;
  let scroller = null;
  let isPaused = false;
  let scanInterval = null;

  // Exact CSS with draggable controls, warm dark luxury palette, and reset modal
  const PANEL_STYLE = `
    :host { all: initial; }
    .pill {
      position: fixed;
      left: 24px;
      bottom: 24px;
      z-index: 2147483647;
      font: 500 13px/1.35 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #23241f;
      color: #f1efe8;
      border-radius: 16px;
      padding: 12px 14px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.12);
      width: 290px;
      max-width: calc(100vw - 24px);
      box-sizing: border-box;
      user-select: none;
      backdrop-filter: blur(12px);
      transition: box-shadow 0.2s;
    }
    .pill.dragging {
      opacity: 0.92;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 0 2px #6fbf8e;
      cursor: grabbing !important;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: grab;
      padding-bottom: 4px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      margin-bottom: 6px;
    }
    .drag-handle {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #6fbf8e;
      box-shadow: 0 0 0 3px rgba(111, 191, 142, 0.28);
      flex: none;
      transition: background 0.2s, box-shadow 0.2s;
    }
    .dot.paused { background: #a9a79d; box-shadow: none; }
    .title {
      font-weight: 600;
      letter-spacing: -0.01em;
      color: #fdfcf9;
      font-size: 13px;
    }
    .top-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .icon-btn {
      background: none;
      border: 0;
      color: #a9a79d;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      padding: 3px 5px;
      border-radius: 6px;
      transition: color 0.15s, background 0.15s;
    }
    .icon-btn:hover { color: #f1efe8; background: rgba(255, 255, 255, 0.08); }
    .count {
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 4px 0 0;
      font-variant-numeric: tabular-nums;
      color: #fcfbf7;
    }
    .hint {
      color: #c9c6bb;
      font-size: 12px;
      margin: 2px 0 10px;
      line-height: 1.35;
      min-height: 16px;
    }
    .row { display: flex; gap: 6px; flex-wrap: wrap; }
    button.b {
      border: 1px solid #4a4b44;
      background: transparent;
      color: #f1efe8;
      border-radius: 10px;
      padding: 6px 10px;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, transform 0.1s;
    }
    button.b:hover {
      background: rgba(255, 255, 255, 0.1);
      border-color: #63645a;
    }
    button.b:active { transform: scale(0.97); }
    button.p {
      background: #f3f1ea;
      color: #23241f;
      border-color: #f3f1ea;
      font-weight: 600;
    }
    button.p:hover { background: #e5e3dc; }
    button.danger {
      color: #f87171;
      border-color: rgba(248, 113, 113, 0.3);
    }
    button.danger:hover {
      background: rgba(248, 113, 113, 0.15);
      border-color: #f87171;
    }
    button:focus-visible { outline: 2px solid #9fc4ae; outline-offset: 2px; }
    .pill.collapsed .body { display: none; }

    /* Reset Confirmation Modal inside Shadow DOM */
    .confirm-overlay {
      position: absolute;
      inset: 0;
      background: rgba(20, 21, 17, 0.96);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      z-index: 10;
      backdrop-filter: blur(8px);
    }
    .confirm-title { font-weight: 600; font-size: 14px; margin-bottom: 6px; color: #f87171; }
    .confirm-desc { font-size: 12px; color: #c9c6bb; margin-bottom: 12px; line-height: 1.4; }
    .confirm-btns { display: flex; gap: 8px; }
  `;

  class SavedSortedPanel {
    constructor(handlers) {
      this.handlers = handlers;
      this.host = document.createElement('saved-sorted-panel');
      this.root = this.host.attachShadow({ mode: 'open' });
      this.collapsed = false;

      this.root.innerHTML = `
        <style>${PANEL_STYLE}</style>
        <div class="pill" id="panel-pill" role="status" aria-live="polite" aria-label="AdSphere capture">
          <div class="top" id="drag-header" title="Drag to move panel anywhere">
            <div class="drag-handle">
              <span class="dot"></span>
              <span class="title">AdSphere</span>
            </div>
            <div class="top-actions">
              <button class="icon-btn" data-a="reset" title="Reset all captured data">↺ Reset</button>
              <button class="icon-btn" data-a="min" title="Collapse / Expand">−</button>
            </div>
          </div>
          <div class="body">
            <div class="count">0 ads found</div>
            <div class="hint">Keep scrolling slowly. New ads are picked up as they appear.</div>
            <div class="row">
              <button class="b" data-a="auto" type="button">Auto-scroll</button>
              <button class="b" data-a="pause" type="button">Pause</button>
              <button class="b p" data-a="finish" type="button">Finish &amp; sort</button>
              <button class="b" data-a="open" type="button">Dashboard</button>
            </div>
          </div>
          <div class="confirm-overlay" id="confirm-box" style="display: none;">
            <div class="confirm-title">Reset Captured Session?</div>
            <div class="confirm-desc">Clear all stored ads to begin a fresh data collection?</div>
            <div class="confirm-btns">
              <button class="b" id="btn-cancel-reset" type="button">Cancel</button>
              <button class="b danger" id="btn-confirm-reset" type="button">Yes, Reset</button>
            </div>
          </div>
        </div>
      `;

      this.setupDraggable();
      this.bindEvents();

      (document.body || document.documentElement).appendChild(this.host);
    }

    setupDraggable() {
      const pill = this.root.getElementById('panel-pill');
      const header = this.root.getElementById('drag-header');

      try {
        const savedPos = localStorage.getItem('adsphere_panel_pos');
        if (savedPos) {
          const { x, y } = JSON.parse(savedPos);
          pill.style.left = `${Math.min(window.innerWidth - 300, Math.max(10, x))}px`;
          pill.style.top = `${Math.min(window.innerHeight - 150, Math.max(10, y))}px`;
          pill.style.bottom = 'auto';
        }
      } catch (e) {}

      let isDragging = false;
      let startX = 0;
      let startY = 0;
      let initialLeft = 0;
      let initialTop = 0;

      header.addEventListener('mousedown', (e) => {
        if (e.target.closest('.icon-btn')) return;
        isDragging = true;
        pill.classList.add('dragging');
        startX = e.clientX;
        startY = e.clientY;

        const rect = pill.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        e.preventDefault();
      });

      window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        let newLeft = Math.max(10, Math.min(window.innerWidth - pill.offsetWidth - 10, initialLeft + dx));
        let newTop = Math.max(10, Math.min(window.innerHeight - pill.offsetHeight - 10, initialTop + dy));

        pill.style.left = `${newLeft}px`;
        pill.style.top = `${newTop}px`;
        pill.style.bottom = 'auto';
      });

      window.addEventListener('mouseup', () => {
        if (isDragging) {
          isDragging = false;
          pill.classList.remove('dragging');
          const rect = pill.getBoundingClientRect();
          try {
            localStorage.setItem('adsphere_panel_pos', JSON.stringify({ x: rect.left, y: rect.top }));
          } catch (e) {}
        }
      });
    }

    bindEvents() {
      const pill = this.root.getElementById('panel-pill');
      const confirmBox = this.root.getElementById('confirm-box');

      this.root.addEventListener('click', (e) => {
        const action = e.target.closest('[data-a]')?.dataset.a;
        if (!action) return;

        if (action === 'min') {
          this.collapsed = !this.collapsed;
          pill.classList.toggle('collapsed', this.collapsed);
          e.target.textContent = this.collapsed ? '+' : '−';
          return;
        }

        if (action === 'reset') {
          confirmBox.style.display = 'flex';
          return;
        }

        if (action === 'pause') this.handlers.onPauseResume();
        if (action === 'auto') this.handlers.onAutoScroll();
        if (action === 'finish') this.handlers.onFinish();
        if (action === 'open') this.handlers.onOpenDashboard();
      });

      this.root.getElementById('btn-cancel-reset').addEventListener('click', () => {
        confirmBox.style.display = 'none';
      });

      this.root.getElementById('btn-confirm-reset').addEventListener('click', () => {
        confirmBox.style.display = 'none';
        this.handlers.onReset();
      });
    }

    update(state) {
      const q = (sel) => this.root.querySelector(sel);
      const isP = state.state === 'paused';

      const dot = q('.dot');
      if (dot) dot.classList.toggle('paused', isP);

      const countEl = q('.count');
      if (countEl) countEl.textContent = `${new Intl.NumberFormat('en-GB').format(state.seen || 0)} ads found`;

      const hintEl = q('.hint');
      if (hintEl) {
        if (isP) {
          hintEl.textContent = 'Paused. Click Resume to continue tracking.';
        } else if (state.autoScroll === 'ended') {
          hintEl.textContent = 'Auto-scroll reached the bottom of loaded ads. Finish when ready.';
        } else if (state.autoScroll === 'on') {
          hintEl.textContent = 'Scrolling for you at a gentle pace. Keep this tab visible.';
        } else {
          hintEl.textContent = 'Keep scrolling slowly. New ads are picked up as they appear.';
        }
      }

      const pauseBtn = q('[data-a="pause"]');
      if (pauseBtn) pauseBtn.textContent = isP ? 'Resume' : 'Pause';

      const autoBtn = q('[data-a="auto"]');
      if (autoBtn) {
        autoBtn.textContent = state.autoScroll === 'on' ? 'Stop scrolling' : 'Auto-scroll';
        autoBtn.disabled = isP;
      }
    }

    remove() {
      if (this.host) this.host.remove();
    }
  }

  class AutoScroller {
    constructor(probe, onChange) {
      this.probe = probe;
      this.onChange = onChange;
      this.timer = null;
      this.idleRounds = 0;
      this.lastHeight = -1;
      this.lastSeen = -1;
      this._state = 'off';
    }

    get state() { return this._state; }

    start() {
      if (this._state === 'on') return;
      this._state = 'on';
      this.idleRounds = 0;
      this.lastHeight = -1;
      this.lastSeen = -1;
      this.onChange(this._state);
      this.schedule(500);
    }

    stop(reason = 'off') {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this._state !== reason) {
        this._state = reason;
        this.onChange(this._state);
      }
    }

    tick() {
      this.timer = null;
      if (this._state !== 'on') return;

      const scrollHeight = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
      const scrollPos = window.scrollY || window.pageYOffset || 0;
      const viewportHeight = window.innerHeight;
      const isNearBottom = (scrollPos + viewportHeight) >= (scrollHeight - 160);
      const seenCount = this.probe.seen();

      if (isNearBottom && scrollHeight === this.lastHeight && seenCount === this.lastSeen) {
        this.idleRounds++;
      } else {
        this.idleRounds = 0;
      }

      this.lastHeight = scrollHeight;
      this.lastSeen = seenCount;

      if (this.idleRounds >= 6) {
        return this.stop('ended');
      }

      if (isNearBottom) {
        window.scrollBy({ top: 200, behavior: 'smooth' });
      } else {
        const step = Math.round(viewportHeight * (0.55 + Math.random() * 0.3));
        window.scrollBy({ top: step, behavior: 'smooth' });
      }

      const delay = Math.round(1300 + Math.random() * 1100);
      this.schedule(delay);
    }

    schedule(ms) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.tick(), ms);
    }
  }

  function parseDuration(startStr, endStr, isActive) {
    let startMs = Date.parse(startStr);
    if (!startMs || isNaN(startMs)) {
      startMs = Date.now() - (7 * 86400000);
    }

    let endMs = endStr ? Date.parse(endStr) : null;
    if (!endMs || isNaN(endMs) || isActive) {
      endMs = Date.now();
    }

    const diffMs = Math.max(0, endMs - startMs);
    const totalDays = Math.max(1, Math.floor(diffMs / 86400000));

    const sD = new Date(startMs);
    const eD = new Date(endMs);

    let years = eD.getFullYear() - sD.getFullYear();
    let months = eD.getMonth() - sD.getMonth();
    let days = eD.getDate() - sD.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(eD.getFullYear(), eD.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    years = Math.max(0, years);
    months = Math.max(0, months);
    days = Math.max(0, days);

    const parts = [];
    if (years > 0) parts.push(`${years} yr${years > 1 ? 's' : ''}`);
    if (months > 0) parts.push(`${months} mo${months > 1 ? 's' : ''}`);
    if (days > 0 || parts.length === 0) parts.push(`${days} day${days > 1 ? 's' : ''}`);

    return {
      active_days: totalDays,
      duration_years: years,
      duration_months: months,
      duration_days: days,
      duration_formatted: `${totalDays} days (${parts.join(', ')})`,
      duration_short: `${totalDays}d`
    };
  }

  function handleIncomingAds(ads) {
    if (!ads || !Array.isArray(ads)) return;
    const newItems = [];

    ads.forEach(ad => {
      if (!ad || !ad.ad_archive_id) return;
      const id = String(ad.ad_archive_id);

      const existing = capturedAds.get(id);
      if (existing) {
        const merged = { ...existing, ...ad };
        if (ad.thumbnailUrl) merged.thumbnailUrl = ad.thumbnailUrl;
        if (ad.videoUrl) merged.videoUrl = ad.videoUrl;
        if (ad.body && ad.body.length > (existing.body || '').length) merged.body = ad.body;
        if (ad.headline && !existing.headline) merged.headline = ad.headline;
        capturedAds.set(id, merged);
      } else {
        const durationInfo = parseDuration(ad.start_date, ad.end_date, ad.is_active);
        const enriched = {
          ...ad,
          id: id,
          dimensions: ad.dimensions || { width: 1080, height: 1080 },
          dimension_str: ad.dimension_str || '1080x1080',
          aspect_ratio: ad.aspect_ratio || '1:1',
          aspect_label: ad.aspect_label || '1:1 Square (Feed)',
          primaryCategory: inferCategory((ad.page_name || '') + ' ' + (ad.body || '') + ' ' + (ad.headline || '')),
          ...durationInfo
        };
        capturedAds.set(id, enriched);
        newItems.push(enriched);
      }
    });

    if (newItems.length > 0) {
      transmitBatch(newItems);
      updatePanelState();
    }
  }

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ADSORTED_ADS_CAPTURED' && e.data.newAds) {
      handleIncomingAds(e.data.newAds);
    }
  });

  window.addEventListener('ADSORTED_ADS_CAPTURED', (e) => {
    if (e.detail && e.detail.newAds) {
      handleIncomingAds(e.detail.newAds);
    }
  });

  function scrapeAdsFromDOM() {
    if (isPaused) return [];

    const newAds = [];
    const candidateNodes = new Map();

    const idLinks = Array.from(document.querySelectorAll('a[href*="id="]'));
    idLinks.forEach(link => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/[?&]id=(\d{10,20})/);
      if (match && match[1]) {
        candidateNodes.set(match[1], link);
      }
    });

    if (candidateNodes.size === 0) {
      const allLeaves = document.querySelectorAll('span, div, p, strong');
      for (let i = 0; i < allLeaves.length; i++) {
        const el = allLeaves[i];
        if (el.children.length === 0 && el.textContent) {
          const m = el.textContent.match(/\b(\d{15,18})\b/);
          if (m && m[1]) {
            candidateNodes.set(m[1], el);
            if (candidateNodes.size > 150) break;
          }
        }
      }
    }

    candidateNodes.forEach((linkEl, id) => {
      let card = linkEl;
      let bestCard = null;

      for (let depth = 0; card && depth < 10; depth++) {
        card = card.parentElement;
        if (!card) break;

        const hasMedia = card.querySelector('img, video, [role="img"]');
        const hasText = card.querySelectorAll('span, div, p').length > 6;
        const rect = card.getBoundingClientRect();

        if (hasMedia && hasText && rect.height > 250 && rect.width > 200) {
          bestCard = card;
          if (card.parentElement && (card.parentElement.children.length > 1)) {
            break;
          }
        }
      }

      const targetCard = bestCard || card;
      if (!targetCard) return;

      const adData = extractDataFromCard(id, targetCard);
      if (adData) {
        const existing = capturedAds.get(id);
        if (!existing) {
          capturedAds.set(id, adData);
          newAds.push(adData);
          annotateCard(targetCard, adData);
        } else {
          let updated = false;
          if ((!existing.thumbnailUrl || existing.thumbnailUrl === existing.page_avatar) && adData.thumbnailUrl && adData.thumbnailUrl !== adData.page_avatar) {
            existing.thumbnailUrl = adData.thumbnailUrl;
            existing.preview_url = adData.thumbnailUrl;
            updated = true;
          }
          if (!existing.videoUrl && adData.videoUrl) {
            existing.videoUrl = adData.videoUrl;
            existing.format = 'Video';
            updated = true;
          }
          if ((!existing.body || existing.body.length < 15) && adData.body) {
            existing.body = adData.body;
            existing.caption = adData.body;
            updated = true;
          }
          if (!existing.headline && adData.headline) {
            existing.headline = adData.headline;
            updated = true;
          }
          if (updated) {
            capturedAds.set(id, existing);
          }
        }
      }
    });

    return newAds;
  }

  function extractDataFromCard(id, card) {
    let pageName = 'Advertiser';
    let pageAvatar = '';
    let pageId = '';
    let instagramActor = '';
    let facebookPageUrl = '';

    const pageLink = card.querySelector('a[href*="facebook.com/"]:not([href*="ads/library"])') ||
                     card.querySelector('a[role="link"]:not([href*="id="])') ||
                     card.querySelector('strong, h3, h4, span[dir="auto"]');
    if (pageLink) {
      const rawText = pageLink.textContent.trim().split('\n')[0];
      if (rawText && rawText.length < 90) pageName = rawText;
      if (pageLink.href) {
        facebookPageUrl = pageLink.href;
        const idM = pageLink.href.match(/facebook\.com\/([^\/?&]+)/);
        if (idM && idM[1]) pageId = idM[1];
      }
    }

    const igLink = card.querySelector('a[href*="instagram.com/"]');
    if (igLink) {
      const igM = igLink.href.match(/instagram\.com\/([^\/?&]+)/);
      if (igM && igM[1]) instagramActor = `@${igM[1]}`;
    } else {
      const textMatches = card.textContent.match(/@([a-zA-Z0-9._]{2,30})/);
      if (textMatches && textMatches[1]) {
        instagramActor = `@${textMatches[1]}`;
      }
    }

    const headerAvatar = card.querySelector('img[shape="circle"], [style*="border-radius: 50%"] img, [style*="border-radius:50%"] img, img[alt*="' + pageName + '"]');
    if (headerAvatar) {
      pageAvatar = headerAvatar.currentSrc || headerAvatar.src || '';
    }

    const allImages = Array.from(card.querySelectorAll('img')).filter(img => {
      const src = img.currentSrc || img.src || '';
      const isFbMedia = src.includes('fbcdn') || src.includes('scontent') || src.includes('cdninstagram') || src.startsWith('http');
      const isAvatar = (src === pageAvatar) || (img.clientWidth > 0 && img.clientWidth <= 60 && img.clientHeight <= 60);
      return isFbMedia && !isAvatar;
    });

    const videoEl = card.querySelector('video');
    const hasPlayBtn = card.querySelector('[aria-label*="play" i], [aria-label*="reproduce" i], [aria-label*="video" i], svg polygon, [role="button"][style*="play" i]');

    let format = 'Image';
    let mediaType = 'single_post';
    let thumbnailUrl = '';
    let videoUrl = '';
    let width = 1080;
    let height = 1080;

    if (videoEl) {
      format = 'Video';
      mediaType = 'video';
      videoUrl = videoEl.currentSrc || videoEl.src || (videoEl.querySelector('source')?.src) || '';
      thumbnailUrl = videoEl.poster || '';
      width = videoEl.videoWidth || videoEl.clientWidth || 1080;
      height = videoEl.videoHeight || videoEl.clientHeight || 1080;
    } else if (hasPlayBtn) {
      format = 'Video';
      mediaType = 'video';
    }

    const carouselIndicators = card.querySelectorAll('[aria-label*="next" i], [aria-label*="slide" i], [role="tablist"], [aria-roledescription="slide" i], [aria-label*="carousel" i]');
    const isCarousel = carouselIndicators.length > 0 || allImages.length >= 2;
    if (isCarousel) {
      format = 'Carousel';
      mediaType = 'carousel';
    }

    if (!thumbnailUrl && allImages.length > 0) {
      const sortedImages = allImages.sort((a, b) => {
        const areaA = (a.naturalWidth || a.clientWidth || 0) * (a.naturalHeight || a.clientHeight || 0);
        const areaB = (b.naturalWidth || b.clientWidth || 0) * (b.naturalHeight || b.clientHeight || 0);
        return areaB - areaA;
      });

      const bestImg = sortedImages[0];
      thumbnailUrl = bestImg.currentSrc || bestImg.src || '';
      width = bestImg.naturalWidth || bestImg.clientWidth || 1080;
      height = bestImg.naturalHeight || bestImg.clientHeight || 1080;
    }

    if (thumbnailUrl && thumbnailUrl === pageAvatar) {
      thumbnailUrl = allImages.find(img => (img.currentSrc || img.src) !== pageAvatar)?.src || '';
    }

    if (width === 0 || height === 0) { width = 1080; height = 1080; }
    const ratioVal = width / height;
    let aspectRatio = '1:1';
    let aspectLabel = '1:1 Square (Feed)';
    if (Math.abs(ratioVal - 1.0) < 0.12) {
      aspectRatio = '1:1';
      aspectLabel = '1:1 Square (Feed)';
    } else if (Math.abs(ratioVal - (9 / 16)) < 0.15) {
      aspectRatio = '9:16';
      aspectLabel = '9:16 Vertical (Story / Reel)';
    } else if (Math.abs(ratioVal - (16 / 9)) < 0.18) {
      aspectRatio = '16:9';
      aspectLabel = '16:9 Landscape (Video)';
    } else if (Math.abs(ratioVal - (4 / 5)) < 0.12) {
      aspectRatio = '4:5';
      aspectLabel = '4:5 Portrait (Feed)';
    } else {
      aspectRatio = `${width}:${height}`;
      aspectLabel = `${Math.round(ratioVal * 100) / 100}:1 Custom`;
    }

    let bodyText = '';
    const textNodes = Array.from(card.querySelectorAll('div[dir="auto"], span[dir="auto"], p'))
      .map(el => el.textContent.trim())
      .filter(t => {
        if (!t || t.length < 15) return false;
        if (/^(Library ID|Started running on|Active|Inactive|See ad details|About the advertiser|Multiple versions|Sponsored)/i.test(t)) return false;
        if (t === pageName) return false;
        return true;
      });

    if (textNodes.length > 0) {
      textNodes.sort((a, b) => b.length - a.length);
      bodyText = textNodes[0];
    }

    let headline = '';
    let caption = '';
    const boldTexts = Array.from(card.querySelectorAll('strong[dir="auto"], h4[dir="auto"], [style*="font-weight: 600"], [style*="font-weight: 700"], [style*="font-weight: bold"], div[class*="x1iorvi4"]'));
    for (const bEl of boldTexts) {
      const txt = bEl.textContent.trim();
      if (txt && txt !== pageName && txt !== bodyText && txt.length > 5 && txt.length < 120 && !/^(Library ID|Started|Active)/i.test(txt)) {
        headline = txt;
        break;
      }
    }

    if (!headline && bodyText) {
      headline = bodyText.split('\n')[0].slice(0, 90);
    }

    let destinationUrl = '';
    const outLink = card.querySelector('a[href*="l.facebook.com/l.php?u="]');
    if (outLink) {
      try {
        const uParam = new URL(outLink.href).searchParams.get('u');
        if (uParam) destinationUrl = decodeURIComponent(uParam);
      } catch (e) {}
    }

    let ctaText = 'Learn More';
    const ctaBtn = card.querySelector('[role="button"], a[role="button"], button');
    if (ctaBtn && ctaBtn.textContent.trim().length > 1 && ctaBtn.textContent.trim().length < 30) {
      ctaText = ctaBtn.textContent.trim();
    }

    const platforms = new Set();
    const cardText = card.textContent.toLowerCase();
    const svgs = card.querySelectorAll('svg, [aria-label]');
    svgs.forEach(s => {
      const label = (s.getAttribute('aria-label') || '').toLowerCase();
      if (label.includes('instagram')) platforms.add('instagram');
      if (label.includes('facebook')) platforms.add('facebook');
      if (label.includes('audience network')) platforms.add('audience_network');
      if (label.includes('messenger')) platforms.add('messenger');
      if (label.includes('whatsapp')) platforms.add('whatsapp');
      if (label.includes('threads')) platforms.add('threads');
    });

    if (platforms.size === 0) {
      if (cardText.includes('instagram')) platforms.add('instagram');
      if (cardText.includes('facebook')) platforms.add('facebook');
      if (cardText.includes('audience network')) platforms.add('audience_network');
      if (cardText.includes('whatsapp')) platforms.add('whatsapp');
    }
    if (platforms.size === 0) {
      platforms.add('facebook');
      platforms.add('instagram');
    }

    let startDate = new Date().toISOString();
    let isActive = true;
    const dateMatch = card.textContent.match(/(?:Started running on|En circulation depuis le|Inizio pubblicazione|Seit|Iniciou em|सक्रिय होने की तिथि:?)\s*([A-Za-z0-9, ]{6,30})/i) ||
                      card.textContent.match(/\b(202[0-9]-[0-1][0-9]-[0-3][0-9])\b/) ||
                      card.textContent.match(/\b([0-3]?[0-9]\s+[A-Za-z]{3,9},?\s+202[0-9])\b/);
    if (dateMatch && dateMatch[1]) {
      const parsed = Date.parse(dateMatch[1]);
      if (!isNaN(parsed)) {
        startDate = new Date(parsed).toISOString();
      }
    }

    const durationInfo = parseDuration(startDate, null, isActive);
    const primaryCategory = inferCategory(pageName + ' ' + bodyText + ' ' + headline);

    return {
      ad_archive_id: String(id),
      id: String(id),
      page_name: pageName,
      page_id: pageId,
      page_avatar: pageAvatar,
      page_profile_picture_url: pageAvatar,
      instagram_actor: instagramActor,
      facebook_page_url: facebookPageUrl,
      format: format,
      mediaType: mediaType,
      dimensions: { width, height },
      dimension_str: `${width}x${height}`,
      aspect_ratio: aspectRatio,
      aspect_label: aspectLabel,
      platforms: Array.from(platforms),
      publisher_platforms: Array.from(platforms),
      thumbnailUrl: thumbnailUrl,
      preview_url: thumbnailUrl,
      videoUrl: videoUrl,
      headline: headline,
      body: bodyText,
      caption: caption || destinationUrl,
      hook: bodyText.split('\n')[0].slice(0, 120) || headline,
      link_url: destinationUrl,
      destinationUrl: destinationUrl,
      cta_text: ctaText,
      primaryCategory: primaryCategory,
      start_date: startDate,
      end_date: null,
      is_active: isActive,
      ...durationInfo,
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://www.facebook.com/ads/library/?id=${id}`
    };
  }

  function inferCategory(text) {
    const t = (text || '').toLowerCase();
    if (/shop|discount|order|store|free shipping|sale|buy|off|save|price|cart|d2c|ecommerce|deal/i.test(t)) {
      return 'ecommerce';
    }
    if (/software|saas|app|tool|platform|ai|cloud|dashboard|automation|api|crm|workflow/i.test(t)) {
      return 'saas_tech';
    }
    if (/b2b|lead|client|book a call|consulting|agency|revenue|roi|pipeline|schedule|demo/i.test(t)) {
      return 'lead_gen';
    }
    if (/invest|crypto|stock|finance|loan|tax|wealth|trading|bank|credit|real estate|property/i.test(t)) {
      return 'finance_realestate';
    }
    if (/health|fitness|supplement|wellness|workout|gym|diet|skin|weight|nutrition|doctor|clinic/i.test(t)) {
      return 'health_wellness';
    }
    if (/fashion|clothing|shoes|apparel|wear|luxury|dress|jewelry|watch|sneaker|style/i.test(t)) {
      return 'fashion_beauty';
    }
    if (/food|drink|coffee|snack|recipe|restaurant|beverage|meal|taste|kitchen/i.test(t)) {
      return 'food_beverage';
    }
    if (/course|learn|training|class|masterclass|coaching|student|education|webinar/i.test(t)) {
      return 'education_coaching';
    }
    return 'ecommerce';
  }

  function annotateCard(card, ad) {
    if (!card || card.querySelector('.adsorted-badge, .adsphere-badge')) return;
    card.style.position = 'relative';

    const badge = document.createElement('div');
    badge.className = 'adsphere-badge';
    badge.style.cssText = `
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 20;
      background: rgba(35, 36, 31, 0.94);
      color: #f1efe8;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 11px system-ui, sans-serif;
      pointer-events: none;
      backdrop-filter: blur(6px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      gap: 5px;
    `;
    const icon = ad.format === 'Video' ? '▶' : (ad.format === 'Carousel' ? '❐' : '▢');
    badge.innerHTML = `<span>⚡ ${ad.page_name.slice(0, 16)}</span><span style="opacity:0.6;">•</span><span>${icon} ${ad.aspect_ratio}</span><span style="color:#6fbf8e;">${ad.duration_short}</span>`;
    card.appendChild(badge);
  }

  function transmitBatch(items) {
    if (!items || items.length === 0) return;
    try {
      chrome.runtime.sendMessage({
        type: 'SAVE_ADS_BATCH',
        ads: items
      }).catch(() => {});
      chrome.runtime.sendMessage({
        type: 'ss:items',
        items: items,
        status: { seen: capturedAds.size }
      }).catch(() => {});
    } catch (e) {}
  }

  function init() {
    const probe = {
      seen: () => capturedAds.size,
      capturing: () => !isPaused
    };

    scroller = new AutoScroller(probe, () => {
      updatePanelState();
    });

    panel = new SavedSortedPanel({
      onPauseResume: () => {
        isPaused = !isPaused;
        if (isPaused) scroller.stop('off');
        updatePanelState();
      },
      onAutoScroll: () => {
        if (scroller.state === 'on') {
          scroller.stop('off');
        } else {
          isPaused = false;
          scroller.start();
        }
        updatePanelState();
      },
      onFinish: () => {
        scroller.stop('off');
        chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
      },
      onOpenDashboard: () => {
        chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
      },
      onReset: () => {
        isPaused = false;
        scroller.stop('off');
        capturedAds.clear();
        chrome.runtime.sendMessage({ type: 'CLEAR_STORED_ADS' });
        chrome.runtime.sendMessage({ type: 'ss:clear' });
        updatePanelState();
      }
    });

    scanInterval = setInterval(() => {
      const newItems = scrapeAdsFromDOM();
      if (newItems.length > 0) {
        transmitBatch(newItems);
        updatePanelState();
      }
    }, 1200);

    const initial = scrapeAdsFromDOM();
    if (initial.length > 0) {
      transmitBatch(initial);
      updatePanelState();
    }
  }

  function updatePanelState() {
    if (!panel) return;
    panel.update({
      seen: capturedAds.size,
      state: isPaused ? 'paused' : 'running',
      autoScroll: scroller ? scroller.state : 'off'
    });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ss:status') {
      sendResponse({ ok: true, seen: capturedAds.size });
      return true;
    }
    if (msg.type === 'ss:reset-session' || msg.type === 'CLEAR_STORED_ADS') {
      capturedAds.clear();
      updatePanelState();
      sendResponse({ ok: true });
      return true;
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
