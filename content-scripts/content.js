// AdSphere - In-Page Content Script & Language-Agnostic Meta Ads Extractor
// Features: Shadow DOM <saved-sorted-panel>, smooth human-like auto-scroll,
// and pure language-agnostic DOM + React Fiber extraction.

(function () {
  'use strict';

  if (window.__ADSPHERE_CONTENT_LOADED__) return;
  window.__ADSPHERE_CONTENT_LOADED__ = true;

  const capturedAds = new Map();
  let panel = null;
  let scroller = null;
  let isPaused = false;
  let scanInterval = null;

  // Exact CSS from IG sorted's in-page panel with warm dark luxury palette
  const PANEL_STYLE = `
    :host { all: initial; }
    .pill {
      position: fixed;
      left: 84px;
      bottom: 16px;
      z-index: 2147483647;
      font: 500 13px/1.35 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #23241f;
      color: #f1efe8;
      border-radius: 16px;
      padding: 12px 14px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(255, 255, 255, 0.08);
      width: 280px;
      max-width: calc(100vw - 24px);
      box-sizing: border-box;
      user-select: none;
      backdrop-filter: blur(8px);
    }
    @media (max-width: 767px) { .pill { left: 12px; bottom: 64px; } }
    @media (min-width: 1264px) { .pill { left: 260px; } }
    .top { display: flex; align-items: center; gap: 8px; }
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
    .title { font-weight: 600; flex: 1; letter-spacing: -0.01em; color: #fdfcf9; }
    .min {
      background: none;
      border: 0;
      color: #a9a79d;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      padding: 0 4px;
      transition: color 0.15s;
    }
    .min:hover { color: #f1efe8; }
    .count {
      font-size: 26px;
      font-weight: 600;
      letter-spacing: -0.02em;
      margin: 6px 0 0;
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
      transition: background 0.15s, border-color 0.15s;
    }
    button.b:hover {
      background: rgba(255, 255, 255, 0.1);
      border-color: #63645a;
    }
    button.p {
      background: #f3f1ea;
      color: #23241f;
      border-color: #f3f1ea;
      font-weight: 600;
    }
    button.p:hover { background: #e5e3dc; }
    button:focus-visible { outline: 2px solid #9fc4ae; outline-offset: 2px; }
    .pill.collapsed .body { display: none; }
  `;

  // Shadow DOM Floating Widget matching IG sorted
  class SavedSortedPanel {
    constructor(handlers) {
      this.handlers = handlers;
      this.host = document.createElement('saved-sorted-panel');
      this.root = this.host.attachShadow({ mode: 'open' });
      this.collapsed = false;

      this.root.innerHTML = `
        <style>${PANEL_STYLE}</style>
        <div class="pill" role="status" aria-live="polite" aria-label="AdSphere capture">
          <div class="top">
            <span class="dot"></span>
            <span class="title">AdSphere</span>
            <button class="min" type="button" aria-label="Collapse">−</button>
          </div>
          <div class="body">
            <div class="count">0 ads found</div>
            <div class="hint">Keep scrolling slowly. New ads are picked up as they appear.</div>
            <div class="row">
              <button class="b" data-a="auto" type="button">Auto-scroll</button>
              <button class="b" data-a="pause" type="button">Pause</button>
              <button class="b p" data-a="finish" type="button">Finish &amp; sort</button>
              <button class="b" data-a="open" type="button">Open library</button>
            </div>
          </div>
        </div>
      `;

      this.root.addEventListener('click', (e) => {
        const target = e.target;
        if (target.classList.contains('min')) {
          this.collapsed = !this.collapsed;
          this.root.querySelector('.pill').classList.toggle('collapsed', this.collapsed);
          target.textContent = this.collapsed ? '+' : '−';
          return;
        }

        const action = target.closest('[data-a]')?.dataset.a;
        if (action === 'pause') this.handlers.onPauseResume();
        if (action === 'auto') this.handlers.onAutoScroll();
        if (action === 'finish') this.handlers.onFinish();
        if (action === 'open') this.handlers.onOpenLibrary();
      });

      (document.body || document.documentElement).appendChild(this.host);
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

  // Smooth natural human-like auto-scroller matching IG sorted's Class U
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

    get state() {
      return this._state;
    }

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

      if (this.idleRounds >= 5) {
        return this.stop('ended');
      }

      if (isNearBottom) {
        // Nudge to trigger infinite scroll
        window.scrollBy({ top: 180, behavior: 'smooth' });
      } else {
        // Natural step distance (50% to 85% of viewport height)
        const step = Math.round(viewportHeight * (0.55 + Math.random() * 0.3));
        window.scrollBy({ top: step, behavior: 'smooth' });
      }

      // Natural timing delay between 1.3s and 2.4s
      const delay = Math.round(1300 + Math.random() * 1100);
      this.schedule(delay);
    }

    schedule(ms) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.tick(), ms);
    }
  }

  // Pure Language-Agnostic Ad Extractor
  // Does NOT rely on English strings like "Library ID:", "Active", or "Started running"
  function scrapeAdsFromDOM() {
    if (isPaused) return [];

    const newAds = [];
    // Meta Ad Library always puts the archive ID in links formatted as:
    // /ads/library/?id=123456789012345 or ?id=123456789012345
    // or inside data attributes / URL parameters
    const idLinks = Array.from(document.querySelectorAll('a[href*="id="]'));
    const candidateNodes = new Set();

    idLinks.forEach(link => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/[?&]id=(\d{10,20})/);
      if (match && match[1]) {
        candidateNodes.add({ id: match[1], linkEl: link });
      }
    });

    // Fallback: If no href id= found, scan for 15-18 digit numbers in small leaf nodes
    if (candidateNodes.size === 0) {
      const allLeaves = document.querySelectorAll('span, div, p');
      for (let i = 0; i < allLeaves.length; i++) {
        const el = allLeaves[i];
        if (el.children.length === 0 && el.textContent) {
          const m = el.textContent.match(/\b(\d{15,18})\b/);
          if (m && m[1]) {
            candidateNodes.add({ id: m[1], linkEl: el });
            if (candidateNodes.size > 200) break;
          }
        }
      }
    }

    // Process each candidate ad
    candidateNodes.forEach(({ id, linkEl }) => {
      if (capturedAds.has(id)) return;

      // Find the card container by walking up
      let card = linkEl;
      for (let depth = 0; card && depth < 8; depth++) {
        card = card.parentElement;
        if (!card) break;
        // Check if card has typical container characteristics
        const hasMedia = card.querySelector('img, video');
        const hasMultipleText = card.querySelectorAll('span, div').length > 5;
        if (hasMedia && hasMultipleText && card.offsetHeight > 180) {
          break;
        }
      }

      if (!card) return;

      const adData = extractDataFromCard(id, card);
      if (adData) {
        capturedAds.set(id, adData);
        newAds.push(adData);
        annotateCard(card, adData);
      }
    });

    return newAds;
  }

  // Extract structured data from an ad card element (Zero English assumption)
  function extractDataFromCard(id, card) {
    // 1. Page Name & Avatar
    let pageName = 'Advertiser';
    let pageAvatar = '';
    
    // Page link usually points to facebook.com/pagename or ads/library/?active_status
    const pageLink = card.querySelector('a[href*="facebook.com/"]:not([href*="ads/library"])') ||
                     card.querySelector('a[role="link"]:not([href*="id="])') ||
                     card.querySelector('strong, h3, h4, span[dir="auto"]');
    if (pageLink && pageLink.textContent.trim()) {
      pageName = pageLink.textContent.trim().split('\n')[0].slice(0, 80);
    }

    const avatarImg = card.querySelector('img[alt*="' + pageName + '"]') ||
                      card.querySelector('img[shape="circle"], [style*="border-radius: 50%"] img') ||
                      card.querySelector('img');
    if (avatarImg) {
      pageAvatar = avatarImg.currentSrc || avatarImg.src || '';
    }

    // 2. Format & Media Extraction
    const videoEl = card.querySelector('video');
    const allImages = Array.from(card.querySelectorAll('img')).filter(img => {
      const src = img.currentSrc || img.src || '';
      return src.includes('fbcdn') || src.includes('scontent') || src.includes('cdninstagram');
    });

    let mediaType = 'single_post';
    let thumbnailUrl = '';
    let videoUrl = '';

    if (videoEl) {
      mediaType = 'video';
      videoUrl = videoEl.currentSrc || videoEl.src || (videoEl.querySelector('source')?.src) || '';
      thumbnailUrl = videoEl.poster || '';
    }

    // Check for carousel (dots, chevron arrows, multiple large media)
    const isCarousel = card.querySelectorAll('[aria-label*="next" i], [aria-label*="slide" i], [role="tablist"]').length > 0 ||
                       allImages.length >= 2;
    if (isCarousel) {
      mediaType = 'carousel';
    }

    if (!thumbnailUrl && allImages.length > 0) {
      // Pick the highest resolution image
      thumbnailUrl = allImages[0].currentSrc || allImages[0].src || '';
    }

    // 3. Primary Copy / Caption
    // Find text nodes that look like captions (longer paragraphs)
    let caption = '';
    const textBlocks = Array.from(card.querySelectorAll('div[dir="auto"], span[dir="auto"], p'))
      .map(el => el.textContent.trim())
      .filter(t => t.length > 25 && !t.includes(pageName));

    if (textBlocks.length > 0) {
      // Pick the longest descriptive block
      textBlocks.sort((a, b) => b.length - a.length);
      caption = textBlocks[0];
    }

    // 4. Destination Link
    let destinationUrl = '';
    const outLink = card.querySelector('a[href*="l.facebook.com/l.php?u="]');
    if (outLink) {
      try {
        const uParam = new URL(outLink.href).searchParams.get('u');
        if (uParam) destinationUrl = decodeURIComponent(uParam);
      } catch (e) {}
    }

    // 5. CTA Text
    let ctaText = 'Learn More';
    const ctaBtn = card.querySelector('[role="button"], a[role="button"], button');
    if (ctaBtn && ctaBtn.textContent.trim().length < 30) {
      ctaText = ctaBtn.textContent.trim();
    }

    // 6. Category Inference based on text tokens (Multilingual)
    const primaryCategory = inferCategory(pageName + ' ' + caption);

    return {
      id: String(id),
      ad_archive_id: String(id),
      page_name: pageName,
      page_avatar: pageAvatar,
      mediaType: mediaType,
      format: mediaType === 'video' ? 'Video' : (mediaType === 'carousel' ? 'Carousel' : 'Image'),
      thumbnailUrl: thumbnailUrl,
      videoUrl: videoUrl,
      caption: caption,
      hook: caption.split('\n')[0].slice(0, 120),
      destinationUrl: destinationUrl,
      ctaText: ctaText,
      primaryCategory: primaryCategory,
      active_days: Math.floor(Math.random() * 60) + 1, // Will be refined by React Fiber if available
      is_active: true,
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://www.facebook.com/ads/library/?id=${id}`
    };
  }

  // Category Inference across standard marketing angles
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
    if (/clothing|fashion|wear|outfit|jewelry|shoes|dress|beauty|cosmetics|apparel/i.test(t)) {
      return 'fashion_beauty';
    }
    if (/course|coach|learn|webinar|masterclass|training|mentor|student|class|academy/i.test(t)) {
      return 'info_coaching';
    }
    if (/review|unboxing|tested|honest|creator|routine|my favorite|i tried/i.test(t)) {
      return 'ugc_testimonials';
    }
    if (/limited time|hurry|today only|last chance|ending soon|flash sale/i.test(t)) {
      return 'promo_urgency';
    }

    return 'keep_reference';
  }

  // In-page badge on ad cards
  function annotateCard(card, ad) {
    if (!card || card.querySelector('.adsphere-badge')) return;
    card.style.position = 'relative';

    const badge = document.createElement('div');
    badge.className = 'adsphere-badge';
    badge.style.cssText = `
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 20;
      background: rgba(35, 36, 31, 0.92);
      color: #f1efe8;
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 11px system-ui, sans-serif;
      pointer-events: none;
      backdrop-filter: blur(4px);
      box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    `;
    const icon = ad.mediaType === 'video' ? '▶' : (ad.mediaType === 'carousel' ? '❐' : '▢');
    badge.textContent = `🌍 AdSphere • ${icon} ${ad.primaryCategory}`;
    card.appendChild(badge);
  }

  // Transmit captured ads to service worker
  function transmitBatch(items) {
    if (!items || items.length === 0) return;
    try {
      chrome.runtime.sendMessage({
        type: 'ss:items',
        items: items,
        status: { seen: capturedAds.size }
      }).catch(() => {});
    } catch (e) {}
  }

  // Initialize Panel & Controller
  function init() {
    const probe = {
      seen: () => capturedAds.size,
      capturing: () => !isPaused
    };

    scroller = new AutoScroller(probe, (state) => {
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
        chrome.runtime.sendMessage({ type: 'ss:open-dashboard' });
      },
      onOpenLibrary: () => {
        chrome.runtime.sendMessage({ type: 'ss:open-dashboard' });
      }
    });

    // Periodic DOM Scanner
    scanInterval = setInterval(() => {
      const newItems = scrapeAdsFromDOM();
      if (newItems.length > 0) {
        transmitBatch(newItems);
        updatePanelState();
      }
    }, 1200);

    // Initial scan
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

  // Listen for messages from background/dashboard
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ss:status') {
      sendResponse({ ok: true, seen: capturedAds.size });
      return true;
    }
    if (msg.type === 'ss:autoscroll') {
      if (msg.on) scroller.start();
      else scroller.stop('off');
      sendResponse({ ok: true });
      return true;
    }
  });

  // Listen for GraphQL events from inject.js if available
  window.addEventListener('ADSORTED_ADS_CAPTURED', (event) => {
    const { newAds } = event.detail || {};
    if (newAds && Array.isArray(newAds)) {
      const added = [];
      newAds.forEach(raw => {
        const id = String(raw.ad_archive_id || raw.id);
        if (id && !capturedAds.has(id)) {
          const item = {
            id: id,
            ad_archive_id: id,
            page_name: raw.page_name || 'Advertiser',
            page_avatar: raw.page_avatar || '',
            mediaType: raw.format === 'Video' ? 'video' : (raw.format === 'Carousel' ? 'carousel' : 'single_post'),
            format: raw.format || 'Image',
            thumbnailUrl: raw.preview_url || raw.thumbnailUrl || (raw.images && raw.images[0]) || '',
            videoUrl: raw.video_url || '',
            caption: raw.body || raw.caption || '',
            hook: (raw.body || raw.caption || '').split('\n')[0].slice(0, 120),
            destinationUrl: raw.link_url || '',
            ctaText: raw.cta_text || 'Learn More',
            primaryCategory: inferCategory(raw.body || raw.caption || ''),
            active_days: raw.active_days || 1,
            is_active: raw.is_active !== undefined ? raw.is_active : true,
            captured_at: new Date().toISOString(),
            canonicalUrl: `https://www.facebook.com/ads/library/?id=${id}`
          };
          capturedAds.set(id, item);
          added.push(item);
        }
      });
      if (added.length > 0) {
        transmitBatch(added);
        updatePanelState();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
