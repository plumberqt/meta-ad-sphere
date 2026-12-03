// AdSphere - Premium In-Page Intelligence Engine
// Features: Manual Start/Stop/Reset, Accurate Visual Card Counting (No 10-batch jumps),
// Card Header Right-Side Intel Box (Brand, Dimensions/Format, Longevity Y/M/D),
// Checkbox Ad Selector, "Analyze It" Button below See Ad Details,
// Instant 1-Click Reports (Sheet .xlsx, Executive Doc .doc, Media Asset, All-in-One).

(function () {
  'use strict';

  if (window.__ADSPHERE_CONTENT_LOADED__) return;
  window.__ADSPHERE_CONTENT_LOADED__ = true;

  // State Management
  const IS_GOOGLE_ADS = typeof location !== 'undefined' && location.hostname.includes('adstransparency.google.com');
  let isCapturing = false;
  let isPaused = false;
  let sessionEpoch = 0;
  let lastKnownUrl = location.href;
  const capturedAds = new Map();
  const dismissedIds = new Set();
  const selectedAdIds = new Set();
  const graphqlCatalog = new Map(); // Enrichment cache; does NOT increment count
  const enrichedAttempted = new Set();

  let panel = null;
  let scroller = null;
  let scanInterval = null;
  let routeWatchInterval = null;
  let domObserver = null;
  let observerTimer = null;

  // In-Page Global Styles for Injected Card Elements & Analysis Modal
  function injectInPageStyles() {
    if (document.getElementById('adsphere-inpage-styles')) return;
    const style = document.createElement('style');
    style.id = 'adsphere-inpage-styles';
    style.textContent = `
      /* AdSphere Sleek Capsule Badge on Card Header with integrated selector */
      .adsphere-badge {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 20;
        background: rgba(22, 23, 20, 0.94);
        color: #f1efe8;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 9999px;
        padding: 4px 10px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.2;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
        backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        gap: 6px;
        pointer-events: auto;
        user-select: none;
        transition: border-color 0.2s, background 0.2s;
      }
      .adsphere-badge:hover {
        border-color: rgba(52, 211, 153, 0.5);
      }
      .adsphere-card-checkbox {
        width: 13px;
        height: 13px;
        cursor: pointer;
        accent-color: #10b981;
        margin: 0;
      }
      .adsphere-card-selected {
        outline: 2.5px solid #10b981 !important;
        outline-offset: 2px !important;
      }

      /* Analyze It Button under See Ad Details */
      .adsphere-analyze-wrapper {
        margin-top: 6px;
        margin-bottom: 4px;
        width: 100%;
        box-sizing: border-box;
      }
      .adsphere-btn-analyze {
        width: 100%;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 7px 12px;
        background: #059669;
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12.5px;
        font-weight: 600;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(5, 150, 105, 0.3);
        transition: background 0.15s, transform 0.1s;
      }
      .adsphere-btn-analyze:hover {
        background: #047857;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(5, 150, 105, 0.4);
      }
      .adsphere-btn-analyze:active {
        transform: scale(0.98);
      }

      /* Modal Backdrop & Dossier */
      .adsphere-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.75);
        backdrop-filter: blur(8px);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
        animation: adsphere-fade-in 0.2s ease-out;
      }
      @keyframes adsphere-fade-in {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      .adsphere-modal-card {
        background: #181915;
        color: #f1efe8;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 16px;
        width: 740px;
        max-width: 96vw;
        max-height: 90vh;
        overflow-y: auto;
        box-shadow: 0 25px 60px rgba(0, 0, 0, 0.7);
        padding: 24px;
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .adsphere-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        padding-bottom: 14px;
        margin-bottom: 18px;
      }
      .adsphere-modal-brand-wrap {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .adsphere-modal-avatar {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        object-fit: cover;
        background: #2a2b25;
        border: 1px solid rgba(255, 255, 255, 0.2);
      }
      .adsphere-modal-title {
        font-size: 17px;
        font-weight: 700;
        color: #ffffff;
      }
      .adsphere-modal-sub {
        font-size: 12px;
        color: #94a3b8;
        margin-top: 2px;
      }
      .adsphere-modal-close-btn {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.15);
        color: #f1efe8;
        font-size: 16px;
        width: 32px;
        height: 32px;
        border-radius: 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s;
      }
      .adsphere-modal-close-btn:hover {
        background: rgba(255, 255, 255, 0.2);
      }

      /* Modal Specs Grid */
      .adsphere-specs-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 10px;
        margin-bottom: 20px;
      }
      .adsphere-spec-tile {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 9px 12px;
      }
      .adsphere-spec-label {
        font-size: 10px;
        font-weight: 600;
        color: #94a3b8;
        text-transform: uppercase;
        margin-bottom: 3px;
      }
      .adsphere-spec-val {
        font-size: 13px;
        font-weight: 600;
        color: #f8fafc;
        word-break: break-word;
      }

      /* Modal Media & Copy Split */
      .adsphere-detail-split {
        display: grid;
        grid-template-columns: 280px 1fr;
        gap: 18px;
        margin-bottom: 22px;
      }
      @media (max-width: 640px) {
        .adsphere-detail-split { grid-template-columns: 1fr; }
      }
      .adsphere-media-holder {
        background: #0b0c0a;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 240px;
        max-height: 340px;
      }
      .adsphere-media-holder img,
      .adsphere-media-holder video {
        max-width: 100%;
        max-height: 340px;
        object-fit: contain;
      }
      .adsphere-copy-holder {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .adsphere-copy-block {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 12px;
      }
      .adsphere-copy-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
      }
      .adsphere-copy-title {
        font-size: 11px;
        font-weight: 600;
        color: #6ee7b7;
        text-transform: uppercase;
      }
      .adsphere-btn-copy-sm {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.15);
        color: #e2e8f0;
        font-size: 11px;
        padding: 2px 7px;
        border-radius: 4px;
        cursor: pointer;
        transition: background 0.15s;
      }
      .adsphere-btn-copy-sm:hover {
        background: rgba(255, 255, 255, 0.2);
      }
      .adsphere-copy-content {
        font-size: 12.5px;
        color: #e2e8f0;
        line-height: 1.45;
        white-space: pre-wrap;
        max-height: 120px;
        overflow-y: auto;
      }

      /* 1-Click Action Bar */
      .adsphere-actions-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.12);
        padding-top: 16px;
      }
      .adsphere-btn-action {
        flex: 1;
        min-width: 140px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 9px 14px;
        border-radius: 8px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(255, 255, 255, 0.06);
        color: #f8fafc;
        transition: all 0.15s ease;
      }
      .adsphere-btn-action:hover {
        background: rgba(255, 255, 255, 0.14);
        transform: translateY(-1px);
      }
      .adsphere-btn-action.primary {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
      }
      .adsphere-btn-action.primary:hover {
        background: #047857;
      }
      .adsphere-btn-action.success {
        background: #0284c7;
        border-color: #0284c7;
        color: #ffffff;
      }
      .adsphere-btn-action.success:hover {
        background: #0369a1;
      }
    `;
    document.head.appendChild(style);
  }

  // Exact Shadow DOM CSS for Floating Control Dock
  const PANEL_STYLE = `
    :host { all: initial; }
    .pill {
      position: fixed;
      left: 24px;
      bottom: 24px;
      z-index: 2147483647;
      font: 500 13px/1.35 system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #181915;
      color: #f1efe8;
      border-radius: 16px;
      padding: 12px 14px;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.14);
      width: 300px;
      max-width: calc(100vw - 24px);
      box-sizing: border-box;
      user-select: none;
      backdrop-filter: blur(12px);
      transition: box-shadow 0.2s;
    }
    .pill.dragging {
      opacity: 0.92;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7), 0 0 0 2px #10b981;
      cursor: grabbing !important;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: grab;
      padding-bottom: 4px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      margin-bottom: 6px;
    }
    .drag-handle {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
    }
    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #94a3b8;
      box-shadow: 0 0 0 2px rgba(148, 163, 184, 0.25);
      flex: none;
      transition: background 0.2s, box-shadow 0.2s;
    }
    .dot.active {
      background: #10b981;
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.35);
      animation: adsphere-pulse-dot 2s infinite;
    }
    .dot.paused {
      background: #f59e0b;
      box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.3);
    }
    @keyframes adsphere-pulse-dot {
      0% { transform: scale(0.95); }
      50% { transform: scale(1.1); }
      100% { transform: scale(0.95); }
    }
    .title {
      font-weight: 700;
      letter-spacing: -0.01em;
      color: #fdfcf9;
      font-size: 13.5px;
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
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 4px 0 1px;
      font-variant-numeric: tabular-nums;
      color: #fcfbf7;
    }
    .hint {
      color: #cbd5e1;
      font-size: 11.5px;
      margin: 2px 0 10px;
      line-height: 1.35;
      min-height: 16px;
    }
    .row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
    button.b {
      border: 1px solid #475569;
      background: transparent;
      color: #f1efe8;
      border-radius: 8px;
      padding: 6px 10px;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, transform 0.1s;
    }
    button.b:hover {
      background: rgba(255, 255, 255, 0.12);
      border-color: #64748b;
    }
    button.b:active { transform: scale(0.97); }
    button.b.primary {
      background: #059669;
      border-color: #059669;
      color: #ffffff;
      font-weight: 600;
    }
    button.b.primary:hover { background: #047857; }
    button.b.success {
      background: #0284c7;
      border-color: #0284c7;
      color: #ffffff;
      font-weight: 600;
    }
    button.b.success:hover { background: #0369a1; }
    button.danger {
      color: #f87171;
      border-color: rgba(248, 113, 113, 0.35);
    }
    button.danger:hover {
      background: rgba(248, 113, 113, 0.15);
      border-color: #f87171;
    }

    /* Selected Ads Bar */
    .selection-bar {
      background: rgba(16, 185, 129, 0.18);
      border: 1px solid rgba(16, 185, 129, 0.35);
      border-radius: 8px;
      padding: 6px 9px;
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .selection-count {
      font-size: 11.5px;
      font-weight: 600;
      color: #6ee7b7;
    }
    .selection-actions {
      display: flex;
      gap: 4px;
    }
    .selection-btn {
      background: #059669;
      color: #fff;
      border: 0;
      border-radius: 5px;
      padding: 3px 7px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .selection-btn:hover { background: #047857; }
    .selection-btn.clear { background: rgba(255,255,255,0.12); color: #cbd5e1; }
    .selection-btn.clear:hover { background: rgba(255,255,255,0.2); }

    .pill.collapsed .body { display: none; }

    /* Reset Confirmation Modal inside Shadow DOM */
    .confirm-overlay {
      position: absolute;
      inset: 0;
      background: rgba(18, 19, 15, 0.96);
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
    .confirm-title { font-weight: 700; font-size: 14px; margin-bottom: 6px; color: #f87171; }
    .confirm-desc { font-size: 12px; color: #cbd5e1; margin-bottom: 12px; line-height: 1.4; }
    .confirm-btns { display: flex; gap: 8px; }
  `;

  // Draggable Shadow DOM Floating Panel
  class SavedSortedPanel {
    constructor(handlers) {
      this.handlers = handlers;
      this.host = document.createElement('adsphere-floating-dock');
      this.root = this.host.attachShadow({ mode: 'open' });
      this.collapsed = false;

      this.root.innerHTML = `
        <style>${PANEL_STYLE}</style>
        <div class="pill" id="panel-pill" role="status" aria-live="polite">
          <div class="top" id="drag-header" title="Drag to move panel anywhere">
            <div class="drag-handle">
              <span class="dot" id="status-dot"></span>
              <span class="title">AdSphere</span>
            </div>
            <div class="top-actions">
              <button class="icon-btn" data-a="reset" title="Reset all captured data">↺ Reset</button>
              <button class="icon-btn" data-a="min" title="Collapse / Expand">−</button>
            </div>
          </div>
          <div class="body">
            <div class="count" id="count-display">0 ads captured</div>
            <div class="hint" id="hint-display">Click 'Start Capture' to track ads as you browse.</div>
            <div class="row" id="main-controls-row">
              <button class="b primary" data-a="toggle-capture" type="button" id="btn-toggle-capture">▶ Start Capture</button>
              <button class="b" data-a="auto-scroll" type="button" id="btn-auto-scroll">🔄 Auto-scroll</button>
              <button class="b" data-a="open-dashboard" type="button">📊 Dashboard</button>
            </div>
            <div class="selection-bar" id="selection-bar" style="display: none;">
              <span class="selection-count" id="selection-count-text">0 ads selected</span>
              <div class="selection-actions">
                <button class="selection-btn" data-a="toggle-select-all" id="btn-toggle-select" title="Toggle Select All / Deselect All">☐ Deselect</button>
                <button class="selection-btn" data-a="export-selected-sheet" title="Export Selected to Excel">📊 Sheet</button>
                <button class="selection-btn" data-a="export-selected-doc" title="Export Selected to Word Doc">📑 Doc</button>
              </div>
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
          pill.style.left = `${Math.min(window.innerWidth - 310, Math.max(10, x))}px`;
          pill.style.top = `${Math.min(window.innerHeight - 180, Math.max(10, y))}px`;
          pill.style.bottom = 'auto';
        }
      } catch (e) {}

      let isDragging = false;
      let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;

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
        const newLeft = Math.max(10, Math.min(window.innerWidth - pill.offsetWidth - 10, initialLeft + dx));
        const newTop = Math.max(10, Math.min(window.innerHeight - pill.offsetHeight - 10, initialTop + dy));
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

        if (action === 'toggle-capture') this.handlers.onToggleCapture();
        if (action === 'auto-scroll') this.handlers.onAutoScroll();
        if (action === 'open-dashboard') this.handlers.onOpenDashboard();
        if (action === 'toggle-select-all') this.handlers.onToggleSelectAll();
        if (action === 'export-selected-sheet') this.handlers.onExportSelectedSheet();
        if (action === 'export-selected-doc') this.handlers.onExportSelectedDoc();
        if (action === 'clear-selection') this.handlers.onClearSelection();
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
      const dot = this.root.getElementById('status-dot');
      const countEl = this.root.getElementById('count-display');
      const hintEl = this.root.getElementById('hint-display');
      const toggleBtn = this.root.getElementById('btn-toggle-capture');
      const autoBtn = this.root.getElementById('btn-auto-scroll');
      const selBar = this.root.getElementById('selection-bar');
      const selCountText = this.root.getElementById('selection-count-text');

      if (dot) {
        dot.className = 'dot';
        if (state.isCapturing && !state.isPaused) dot.classList.add('active');
        else if (state.isPaused) dot.classList.add('paused');
      }

      if (countEl) {
        countEl.textContent = `${new Intl.NumberFormat('en-GB').format(state.seen || 0)} ads captured`;
      }

      if (toggleBtn) {
        if (!state.isCapturing) {
          toggleBtn.textContent = '▶ Start Capture';
          toggleBtn.className = 'b primary';
          if (hintEl) hintEl.textContent = 'Click \'Start Capture\' to track ads as you browse.';
        } else if (state.isPaused) {
          toggleBtn.textContent = '▶ Resume';
          toggleBtn.className = 'b success';
          if (hintEl) hintEl.textContent = 'Paused. Click Resume to continue tracking.';
        } else {
          toggleBtn.textContent = '⏸ Pause';
          toggleBtn.className = 'b';
          if (hintEl) {
            if (state.autoScroll === 'on') {
              hintEl.textContent = 'Auto-scrolling and capturing ads...';
            } else if ((state.seen || 0) === 0 && (state.dismissedCount || 0) > 0) {
              hintEl.textContent = 'Fresh session active. Scroll or click Auto-scroll for new ads.';
            } else {
              hintEl.textContent = 'Tracking ads. Scroll gently or click Auto-scroll.';
            }
          }
        }
      }

      if (autoBtn) {
        autoBtn.textContent = state.autoScroll === 'on' ? '⏹ Stop Scroll' : '🔄 Auto-scroll';
      }

      // Selected bar
      const toggleSelBtn = this.root.getElementById('btn-toggle-select');
      if (selBar && selCountText) {
        if ((state.seen && state.seen > 0) || state.selectedCount > 0) {
          selBar.style.display = 'flex';
          selCountText.textContent = `✔ ${state.selectedCount} / ${state.seen || 0} selected`;
          if (toggleSelBtn) {
            toggleSelBtn.textContent = state.selectedCount > 0 ? '☐ Deselect' : '☑ All';
          }
        } else {
          selBar.style.display = 'none';
        }
      }
    }
  }

  // Organic auto-scroller (supports window and internal scrollable SPA containers)
  class AutoScroller {
    constructor(probe, onChange) {
      this.probe = probe;
      this.onChange = onChange;
      this.timer = null;
      this.postTickTimer = null;
      this.idleRounds = 0;
      this.lastHeight = -1;
      this.lastSeen = -1;
      this.lastDomCount = -1;
      this._state = 'off';
    }

    get state() { return this._state; }

    resetIdle() {
      this.idleRounds = 0;
      this.lastHeight = -1;
      this.lastSeen = -1;
      this.lastDomCount = -1;
    }

    start() {
      if (this._state === 'on') return;
      this._state = 'on';
      this.resetIdle();
      this.onChange(this._state);
      this.schedule(250);
    }

    stop(reason = 'off') {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.postTickTimer) {
        clearTimeout(this.postTickTimer);
        this.postTickTimer = null;
      }
      if (this._state !== reason) {
        this._state = reason;
        this.onChange(this._state);
      }
    }

    findScrollContainer() {
      const rootEl = document.scrollingElement || document.documentElement || document.body;
      const winCanScroll = rootEl && (rootEl.scrollHeight - window.innerHeight) > 80;
      let bestEl = null;
      let bestGap = 0;

      const candidates = document.querySelectorAll('main, [role="main"], mat-sidenav-content, div');
      const limit = Math.min(candidates.length, 300);
      for (let i = 0; i < limit; i++) {
        const el = candidates[i];
        const gap = el.scrollHeight - el.clientHeight;
        if (gap <= 120 || el.clientHeight < 250) continue;
        const style = window.getComputedStyle(el);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
          if (gap > bestGap) {
            bestGap = gap;
            bestEl = el;
          }
        }
      }

      if (!winCanScroll && bestEl) return bestEl;
      if (bestEl && bestGap > (rootEl ? rootEl.scrollHeight - window.innerHeight : 0) + 120) {
        return bestEl;
      }
      return null;
    }

    tick() {
      this.timer = null;
      if (this._state !== 'on') return;

      const innerContainer = this.findScrollContainer();
      const scrollHeight = innerContainer
        ? innerContainer.scrollHeight
        : (document.documentElement.scrollHeight || document.body.scrollHeight || 0);
      const scrollPos = innerContainer
        ? innerContainer.scrollTop
        : (window.scrollY || window.pageYOffset || 0);
      const viewportHeight = innerContainer
        ? innerContainer.clientHeight
        : window.innerHeight;
      const isNearBottom = (scrollPos + viewportHeight) >= (scrollHeight - 180);
      const seenCount = this.probe.seen();
      const domCount = this.probe.domCount ? this.probe.domCount() : seenCount;

      if (
        isNearBottom &&
        scrollHeight === this.lastHeight &&
        seenCount === this.lastSeen &&
        domCount === this.lastDomCount
      ) {
        this.idleRounds++;
      } else {
        this.idleRounds = 0;
      }

      this.lastHeight = scrollHeight;
      this.lastSeen = seenCount;
      this.lastDomCount = domCount;

      if (this.idleRounds >= 8) {
        if (this.probe.onScrollStep) this.probe.onScrollStep();
        return this.stop('ended');
      }

      const step = isNearBottom
        ? 260
        : Math.round(viewportHeight * (0.58 + Math.random() * 0.24));

      if (innerContainer) {
        innerContainer.scrollBy({ top: step, behavior: 'smooth' });
      } else {
        window.scrollBy({ top: step, behavior: 'smooth' });
      }

      if (this.probe.onScrollStep) {
        if (this.postTickTimer) clearTimeout(this.postTickTimer);
        this.postTickTimer = setTimeout(() => {
          this.postTickTimer = null;
          if (this._state === 'on' && this.probe.onScrollStep) {
            this.probe.onScrollStep();
          }
        }, 480);
      }

      const delay = Math.round(1150 + Math.random() * 750);
      this.schedule(delay);
    }

    schedule(ms) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.tick(), ms);
    }
  }

  // Running Duration Calculation Breakdown (Years, Months, Days)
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
    if (days > 0 || parts.length === 0) parts.push(`${days} d`);

    const durationDetailed = years > 0
      ? `${years} yr${years > 1 ? 's' : ''}, ${months} mo, ${days} d (${totalDays}d)`
      : (months > 0 ? `${months} mo, ${days} d (${totalDays}d)` : `${days} days (${totalDays}d)`);

    return {
      active_days: totalDays,
      duration_years: years,
      duration_months: months,
      duration_days: days,
      duration_formatted: `${totalDays} days (${parts.join(', ')})`,
      duration_detailed: durationDetailed,
      duration_short: `${totalDays}d`
    };
  }

  // GraphQL Sniffer Listener (Caches enrichments only; DOES NOT bump count)
  function cacheGraphqlAds(ads) {
    if (!ads || !Array.isArray(ads)) return;
    ads.forEach(ad => {
      if (!ad || !ad.ad_archive_id) return;
      const id = String(ad.ad_archive_id);
      graphqlCatalog.set(id, ad);
    });
  }

  window.addEventListener('message', (e) => {
    if (e.data && (e.data.type === 'ADSPHERE_ADS_CAPTURED' || e.data.type === 'ADSORTED_ADS_CAPTURED' || e.data.type === 'AD_SNIFFER_CAPTURED') && e.data.newAds) {
      cacheGraphqlAds(e.data.newAds);
    }
  });

  window.addEventListener('ADSPHERE_ADS_CAPTURED', (e) => {
    if (e.detail && e.detail.newAds) {
      cacheGraphqlAds(e.detail.newAds);
    }
  });

  window.addEventListener('AD_SNIFFER_CAPTURED', (e) => {
    if (e.detail && e.detail.newAds) {
      cacheGraphqlAds(e.detail.newAds);
    }
  });

  function findMetaCandidateNodes() {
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

    return candidateNodes;
  }

  function findGoogleCandidateNodes() {
    const candidateNodes = new Map();

    // 1. Anchors pointing to /creative/CR...
    document.querySelectorAll('a[href*="/creative/CR"]').forEach(link => {
      const href = link.getAttribute('href') || '';
      const match = href.match(/\/creative\/(CR\w+)/);
      if (match && match[1]) {
        candidateNodes.set(match[1], link);
      }
    });

    // 2. Custom components / data attributes inside Google Ads Transparency grids
    document.querySelectorAll('creative-preview, [data-creative-id], priority-creative-grid creative, [role="listitem"]').forEach(el => {
      let id = el.getAttribute('data-creative-id') || '';
      if (!id) {
        const innerLink = el.querySelector('a[href*="/creative/CR"]') || el.closest('a[href*="/creative/CR"]');
        const m = (innerLink?.getAttribute('href') || '').match(/\/creative\/(CR\w+)/);
        if (m && m[1]) id = m[1];
      }
      if (!id) {
        const html = el.innerHTML || '';
        for (const [rpcId, rpcAd] of graphqlCatalog.entries()) {
          if (candidateNodes.has(rpcId) || rpcAd.source !== 'google') continue;
          const imgToken = (rpcAd.thumbnailUrl || '').match(/simgad\/(\d+)|ytimg\.com\/vi\/([\w-]{6,})/);
          if (imgToken && html.includes(imgToken[1] || imgToken[2])) {
            id = rpcId;
            break;
          }
          if (rpcAd.google_preview_url && html.includes(rpcAd.google_preview_url.slice(0, 60))) {
            id = rpcId;
            break;
          }
        }
      }
      if (id && !candidateNodes.has(id)) {
        candidateNodes.set(id, el);
      }
    });

    return candidateNodes;
  }

  function findCandidateNodes() {
    return IS_GOOGLE_ADS ? findGoogleCandidateNodes() : findMetaCandidateNodes();
  }

  function collectVisibleDomIds() {
    return Array.from(findCandidateNodes().keys());
  }

  function requestGoogleEnrichment(adData, targetCard) {
    if (!adData || !adData.id || enrichedAttempted.has(adData.id)) return;
    if (!adData.google_preview_url && !/simgad/.test(adData.thumbnailUrl || '')) return;
    enrichedAttempted.add(adData.id);
    const activeEpoch = sessionEpoch;

    try {
      chrome.runtime.sendMessage({
        type: 'FETCH_GOOGLE_PREVIEW',
        url: adData.google_preview_url || '',
        image: adData.thumbnailUrl || ''
      }, (res) => {
        if (!res || !res.ok || activeEpoch !== sessionEpoch) return;
        let changed = false;
        const applyFields = (obj) => {
          if (!obj) return;
          if (res.headline && (!obj.headline || obj.headline === obj.page_name || obj.headline.includes(obj.domain || '___'))) {
            obj.headline = res.headline;
            obj.hook = res.headline.slice(0, 150);
            changed = true;
          }
          if (res.description && (!obj.body || res.body.length < res.description.length)) {
            obj.body = res.description;
            changed = true;
          }
          if (res.visurl && !obj.domain) {
            obj.domain = res.visurl;
            obj.destinationUrl = res.visurl.startsWith('http') ? res.visurl : `https://${res.visurl}`;
            obj.link_url = obj.destinationUrl;
            changed = true;
          }
          if (res.cta && (!obj.cta_text || obj.cta_text === 'Learn More')) {
            obj.cta_text = res.cta;
            changed = true;
          }
          if (res.videoId && !obj.videoId) {
            obj.videoId = res.videoId;
            obj.youtubeUrl = `https://www.youtube.com/watch?v=${res.videoId}`;
            obj.format = 'Video';
            obj.mediaType = 'video';
            if (!obj.platforms.includes('youtube')) obj.platforms.push('youtube');
            if (!obj.thumbnailUrl) obj.thumbnailUrl = `https://i.ytimg.com/vi/${res.videoId}/hqdefault.jpg`;
            changed = true;
          }
          if (res.image && !obj.thumbnailUrl) {
            obj.thumbnailUrl = res.image;
            obj.preview_url = res.image;
            if (!obj.images.includes(res.image)) obj.images.unshift(res.image);
            if (obj.format === 'Text') {
              obj.format = 'Image';
              obj.mediaType = 'single_post';
            }
            changed = true;
          }
        };

        applyFields(adData);
        const existing = capturedAds.get(adData.id);
        if (existing) {
          applyFields(existing);
          if (changed) {
            capturedAds.set(adData.id, existing);
            transmitBatch([existing]);
          }
        }
        if (changed && targetCard && targetCard.isConnected) {
          annotateCard(targetCard, existing || adData);
        }
      });
    } catch (_) {}
  }

  function extractDataFromGoogleCard(id, card) {
    const rpc = graphqlCatalog.get(id);
    const linkEl = card.matches?.('a[href*="/advertiser/"]') ? card : card.querySelector('a[href*="/advertiser/"]');
    const advMatch = (linkEl?.getAttribute('href') || location.pathname).match(/\/advertiser\/(AR\w+)/);
    const advId = (advMatch && advMatch[1]) || rpc?.page_id || '';
    const reg = new URLSearchParams(location.search).get('region') || '';
    const regQ = reg && reg !== 'anywhere' ? `?region=${encodeURIComponent(reg)}` : '';

    const pageHeader = document.querySelector('advertiser-page .advertiser-name, .advertiser-header h1, main h1, [data-testid="advertiser-name"]');
    let pageName = (rpc?.page_name && rpc.page_name !== advId) ? rpc.page_name : '';
    if (!pageName && pageHeader) pageName = pageHeader.textContent.trim();
    if (!pageName) pageName = new URLSearchParams(location.search).get('domain') || rpc?.domain || 'Google Advertiser';

    const imgEl = Array.from(card.querySelectorAll('img')).find(im => {
      const src = im.currentSrc || im.src || '';
      return src && !src.startsWith('data:image/svg') && (im.clientWidth === 0 || im.clientWidth > 40);
    });
    const vidEl = card.querySelector('video');
    const iframeEl = card.querySelector('iframe[src]');
    const iframeSrc = iframeEl ? iframeEl.getAttribute('src') || '' : '';

    let format = rpc?.format || (vidEl ? 'Video' : (imgEl ? 'Image' : 'Text'));
    let mediaType = format === 'Video' ? 'video' : (format === 'Text' ? 'text' : 'single_post');
    let thumbnailUrl = rpc?.thumbnailUrl || (imgEl ? (imgEl.currentSrc || imgEl.src) : '') || (vidEl?.poster || '');
    let videoUrl = rpc?.videoUrl || (vidEl ? (vidEl.currentSrc || vidEl.src || '') : '');

    let width = imgEl ? (imgEl.naturalWidth || imgEl.clientWidth || 1080) : (format === 'Video' ? 1280 : 1080);
    let height = imgEl ? (imgEl.naturalHeight || imgEl.clientHeight || 1080) : (format === 'Video' ? 720 : 1080);
    if (!width || !height) { width = 1080; height = 1080; }
    const ratioVal = width / height;
    const aspectRatio = Math.abs(ratioVal - 16 / 9) < 0.2 ? '16:9' : (Math.abs(ratioVal - 9 / 16) < 0.2 ? '9:16' : (Math.abs(ratioVal - 4 / 5) < 0.15 ? '4:5' : '1:1'));
    const aspectLabel = format === 'Video' ? `${aspectRatio} Video` : (format === 'Text' ? 'Search Text Ad' : `${aspectRatio} Display`);

    const textLines = Array.from(card.querySelectorAll('span, div, p'))
      .filter(el => el.children.length === 0)
      .map(el => el.textContent.trim())
      .filter(t => t && t.length > 3 && !/^(Shown on|Last shown|Format|Verified|Report ad|Sponsored)/i.test(t));

    const domain = rpc?.domain || (textLines.find(t => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(t)) || '').toLowerCase();
    const headline = rpc?.headline || textLines[0] || (domain ? `${pageName} — ${domain}` : pageName);
    const bodyText = rpc?.body || textLines.slice(0, 4).join(' • ') || '';
    const googlePreviewUrl = rpc?.google_preview_url || (/content\.js|displayads-formats|\/ads\/preview\//i.test(iframeSrc) ? iframeSrc : '');

    const activeDays = rpc?.active_days || 1;
    const startDate = rpc?.start_date || new Date().toISOString();
    const isActive = rpc?.is_active !== undefined ? rpc.is_active : true;
    const durationInfo = parseDuration(startDate, rpc?.end_date || null, isActive);

    return {
      source: 'google',
      channel: 'Google Ads',
      ad_archive_id: String(id),
      id: String(id),
      page_name: pageName,
      page_id: advId,
      domain,
      page_avatar: '',
      page_profile_picture_url: '',
      instagram_actor: domain || '',
      facebook_page_url: advId ? `https://adstransparency.google.com/advertiser/${advId}${regQ}` : location.href,
      advertiser_url: advId ? `https://adstransparency.google.com/advertiser/${advId}${regQ}` : location.href,
      format,
      mediaType,
      dimensions: { width, height },
      dimension_str: format === 'Text' ? 'Text Search' : `${width}x${height}`,
      aspect_ratio: aspectRatio,
      aspect_label: aspectLabel,
      platforms: rpc?.platforms || (format === 'Video' ? ['google', 'youtube'] : ['google']),
      publisher_platforms: rpc?.publisher_platforms || ['google'],
      thumbnailUrl,
      preview_url: thumbnailUrl,
      google_preview_url: googlePreviewUrl,
      videoUrl,
      videoId: rpc?.videoId || '',
      youtubeUrl: rpc?.youtubeUrl || '',
      images: thumbnailUrl ? [thumbnailUrl] : (rpc?.images || []),
      videos: [],
      cards: [],
      headline,
      body: bodyText,
      caption: domain || headline,
      hook: (headline || bodyText || pageName).slice(0, 140),
      link_url: domain ? `https://${domain}` : '',
      destinationUrl: domain ? `https://${domain}` : '',
      cta_text: rpc?.cta_text || 'Learn More',
      start_date: startDate,
      end_date: rpc?.end_date || null,
      is_active: isActive,
      ...durationInfo,
      active_days: Math.max(activeDays, durationInfo.active_days),
      captured_at: new Date().toISOString(),
      canonicalUrl: rpc?.canonicalUrl || `https://adstransparency.google.com/advertiser/${advId}/creative/${id}${regQ}`
    };
  }

  // DOM Scraper: Identifies real cards rendered in Meta or Google Ads grids
  function scrapeAdsFromDOM() {
    const newAds = [];
    const updatedAds = [];
    const candidateNodes = findCandidateNodes();

    candidateNodes.forEach((linkEl, id) => {
      let targetCard = null;

      if (IS_GOOGLE_ADS) {
        targetCard = linkEl.closest('creative-preview, [data-creative-id], priority-creative-grid creative, [role="listitem"]') || linkEl;
        if (targetCard === linkEl && linkEl.tagName === 'A') {
          let p = linkEl;
          for (let d = 0; p && d < 5; d++) {
            const rect = p.getBoundingClientRect();
            if (rect.height > 100 && rect.width > 120) {
              targetCard = p;
              if (p.parentElement && p.parentElement.children.length > 1) break;
            }
            p = p.parentElement;
          }
        }
      } else {
        let card = linkEl;
        let bestCard = null;

        for (let depth = 0; card && depth < 10; depth++) {
          card = card.parentElement;
          if (!card) break;

          const hasMedia = card.querySelector('img, video, [role="img"]');
          const hasText = card.querySelectorAll('span, div, p').length > 5;
          const rect = card.getBoundingClientRect();

          if (hasMedia && hasText && rect.height > 240 && rect.width > 200) {
            bestCard = card;
            if (card.parentElement && (card.parentElement.children.length > 1)) {
              break;
            }
          }
        }
        targetCard = bestCard || card;
      }

      if (!targetCard) return;

      const adData = IS_GOOGLE_ADS ? extractDataFromGoogleCard(id, targetCard) : extractDataFromCard(id, targetCard);
      if (adData) {
        const gql = graphqlCatalog.get(id);
        if (gql) {
          if (gql.videoUrl) { adData.videoUrl = gql.videoUrl; adData.format = 'Video'; adData.mediaType = 'video'; }
          if (gql.thumbnailUrl && (!adData.thumbnailUrl || adData.thumbnailUrl === adData.page_avatar)) {
            adData.thumbnailUrl = gql.thumbnailUrl;
            adData.preview_url = gql.thumbnailUrl;
          }
          if (gql.body && gql.body.length > (adData.body || '').length) {
            adData.body = gql.body;
          }
          if (gql.headline && (!adData.headline || adData.headline === adData.page_name)) {
            adData.headline = gql.headline;
          }
          if (gql.cards && Array.isArray(gql.cards) && gql.cards.length > 0) {
            adData.cards = gql.cards;
            if (gql.cards.length > 1) {
              adData.format = 'Carousel';
              adData.mediaType = 'carousel';
            }
          }
        }

        if (IS_GOOGLE_ADS) {
          requestGoogleEnrichment(adData, targetCard);
        }

        // Count and default select if capturing is active & card was not dismissed by Reset
        if (isCapturing && !isPaused && !dismissedIds.has(id)) {
          const existing = capturedAds.get(id);
          if (!existing) {
            capturedAds.set(id, adData);
            selectedAdIds.add(id); // Selected by default
            newAds.push(adData);
          } else {
            let updated = false;
            if (!existing.videoUrl && adData.videoUrl) {
              existing.videoUrl = adData.videoUrl;
              existing.format = 'Video';
              existing.mediaType = 'video';
              updated = true;
            }
            if ((!existing.thumbnailUrl || existing.thumbnailUrl === existing.page_avatar) && adData.thumbnailUrl && adData.thumbnailUrl !== adData.page_avatar) {
              existing.thumbnailUrl = adData.thumbnailUrl;
              existing.preview_url = adData.thumbnailUrl;
              updated = true;
            }
            if ((!existing.body || existing.body.length < (adData.body || '').length) && adData.body) {
              existing.body = adData.body;
              updated = true;
            }
            if ((!existing.headline || existing.headline === existing.page_name) && adData.headline) {
              existing.headline = adData.headline;
              updated = true;
            }
            if (updated) {
              capturedAds.set(id, existing);
              updatedAds.push(existing);
            }
          }
        }

        annotateCard(targetCard, adData);
      }
    });

    if (updatedAds.length > 0 && newAds.length === 0 && isCapturing && !isPaused) {
      transmitBatch(updatedAds);
    }

    return newAds;
  }

  // Extract structured data from card DOM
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

    const carouselIndicators = card.querySelectorAll('[aria-label*="next" i], [aria-label*="slide" i], [role="tablist"], [aria-roledescription="slide" i]');
    if (carouselIndicators.length > 0 || allImages.length >= 2) {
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
      aspectRatio = '1:1'; aspectLabel = '1:1 Square (Feed)';
    } else if (Math.abs(ratioVal - (9 / 16)) < 0.15) {
      aspectRatio = '9:16'; aspectLabel = '9:16 Vertical (Story / Reel)';
    } else if (Math.abs(ratioVal - (16 / 9)) < 0.18) {
      aspectRatio = '16:9'; aspectLabel = '16:9 Landscape (Video)';
    } else if (Math.abs(ratioVal - (4 / 5)) < 0.12) {
      aspectRatio = '4:5'; aspectLabel = '4:5 Portrait (Feed)';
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
    const boldTexts = Array.from(card.querySelectorAll('strong[dir="auto"], h4[dir="auto"], [style*="font-weight: 600"], [style*="font-weight: 700"], div[class*="x1iorvi4"]'));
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
    });
    if (platforms.size === 0) {
      if (cardText.includes('instagram')) platforms.add('instagram');
      if (cardText.includes('facebook')) platforms.add('facebook');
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

    return {
      source: 'meta',
      channel: 'Meta Ads',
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
      caption: destinationUrl,
      hook: bodyText.split('\n')[0].slice(0, 120) || headline,
      link_url: destinationUrl,
      destinationUrl: destinationUrl,
      cta_text: ctaText,
      start_date: startDate,
      end_date: null,
      is_active: isActive,
      ...durationInfo,
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://www.facebook.com/ads/library/?id=${id}`
    };
  }

  // Annotate DOM Card: Places Sleek Capsule Badge on Top Right & Adds Analyze It Button
  function annotateCard(card, ad) {
    if (!card) return;
    card.style.position = 'relative';

    // 1. Sleek Right-Side Pill Capsule Badge with Selector
    let badge = card.querySelector('.adsphere-badge');
    const isSelected = selectedAdIds.has(ad.id);
    const icon = ad.format === 'Video' ? '▶' : (ad.format === 'Carousel' ? '❐' : (ad.format === 'Text' ? 'Aa' : '▢'));
    const channelPrefix = ad.source === 'google' ? 'G' : '⚡';

    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'adsphere-badge';
      badge.title = 'Select ad / Quick specs';
      badge.innerHTML = `
        <input type="checkbox" class="adsphere-card-checkbox" data-ad-id="${ad.id}" ${isSelected ? 'checked' : ''} title="Select / Deselect this ad">
        <span class="badge-brand">${channelPrefix} ${ad.page_name.slice(0, 16)}</span>
        <span style="opacity: 0.5;">•</span>
        <span class="badge-ratio">${icon} ${ad.aspect_ratio}</span>
        <span class="badge-dur" style="color: #34d399; font-weight: 600;">${ad.duration_short}</span>
      `;

      // Checkbox Event Listener
      const chk = badge.querySelector('.adsphere-card-checkbox');
      chk.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      chk.addEventListener('change', (e) => {
        const checked = e.target.checked;
        if (checked) {
          selectedAdIds.add(ad.id);
          card.classList.add('adsphere-card-selected');
        } else {
          selectedAdIds.delete(ad.id);
          card.classList.remove('adsphere-card-selected');
        }
        updatePanelState();
      });

      card.appendChild(badge);
    } else {
      const chk = badge.querySelector('.adsphere-card-checkbox');
      if (chk) chk.checked = isSelected;
    }

    if (isSelected) {
      card.classList.add('adsphere-card-selected');
    } else {
      card.classList.remove('adsphere-card-selected');
    }

    // 2. "Analyze It" Button below See Ad Details
    if (!card.querySelector('.adsphere-analyze-wrapper')) {
      const detailsBtn = Array.from(card.querySelectorAll('div[role="button"], a[role="button"], button')).find(b => {
        const txt = (b.textContent || '').trim().toLowerCase();
        return txt.includes('see ad details') || txt.includes('see summary details') || txt.includes('details') || txt.includes('detalles') || txt.includes('détails');
      });

      const analyzeWrap = document.createElement('div');
      analyzeWrap.className = 'adsphere-analyze-wrapper';
      analyzeWrap.innerHTML = `
        <button type="button" class="adsphere-btn-analyze" data-ad-id="${ad.id}">
          <span style="font-size: 13px;">⚡</span>
          <span>Analyze It</span>
        </button>
      `;

      const btn = analyzeWrap.querySelector('.adsphere-btn-analyze');
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openAdAnalysisModal(ad);
      });

      if (detailsBtn && detailsBtn.parentElement) {
        detailsBtn.parentElement.insertAdjacentElement('afterend', analyzeWrap);
      } else {
        const firstMedia = card.querySelector('img, video');
        if (firstMedia && firstMedia.parentElement) {
          firstMedia.parentElement.insertAdjacentElement('beforebegin', analyzeWrap);
        } else {
          card.appendChild(analyzeWrap);
        }
      }
    }
  }

  // Open Full Screen Ad Analysis Modal with 1-Click Downloads
  function openAdAnalysisModal(ad) {
    document.querySelectorAll('.adsphere-modal-backdrop').forEach(m => m.remove());

    const modal = document.createElement('div');
    modal.className = 'adsphere-modal-backdrop';

    const isVideo = ad.format === 'Video' && ad.videoUrl;
    const mediaHtml = isVideo
      ? `<video src="${ad.videoUrl}" poster="${ad.thumbnailUrl || ''}" controls autoplay muted playsinline></video>`
      : (ad.thumbnailUrl || ad.preview_url)
        ? `<img src="${ad.thumbnailUrl || ad.preview_url}" alt="Ad Creative">`
        : `<div style="padding:20px;text-align:center;color:#94a3b8;font-size:12.5px;line-height:1.5;"><div style="font-weight:700;color:#fff;margin-bottom:6px;">${ad.source === 'google' ? 'Google Text / Search Ad' : 'No Visual Preview'}</div>${ad.headline || ad.body || ad.domain || ''}</div>`;

    modal.innerHTML = `
      <div class="adsphere-modal-card">
        <div class="adsphere-modal-header">
          <div class="adsphere-modal-brand-wrap">
            <img class="adsphere-modal-avatar" src="${ad.page_avatar || '../icons/icon-32.png'}" alt="${ad.page_name}">
            <div>
              <div class="adsphere-modal-title">${ad.page_name || 'Advertiser'} <span style="font-size:11px;font-weight:600;padding:2px 7px;border-radius:9999px;background:${ad.source === 'google' ? '#0284c7' : '#059669'};color:#fff;margin-left:6px;">${ad.channel || 'Meta Ads'}</span></div>
              <div class="adsphere-modal-sub">${ad.instagram_actor || ad.domain || ''} • Library ID: ${ad.id}</div>
            </div>
          </div>
          <button class="adsphere-modal-close-btn" id="modal-btn-close" title="Close">✕</button>
        </div>

        <div class="adsphere-specs-grid">
          <div class="adsphere-spec-tile">
            <div class="adsphere-spec-label">Running Longevity</div>
            <div class="adsphere-spec-val" style="color: #34d399;">⏳ ${ad.duration_detailed}</div>
          </div>
          <div class="adsphere-spec-tile">
            <div class="adsphere-spec-label">Creative Format</div>
            <div class="adsphere-spec-val">${ad.format} • ${ad.dimension_str} (${ad.aspect_ratio})</div>
          </div>
          <div class="adsphere-spec-tile">
            <div class="adsphere-spec-label">Status &amp; Start Date</div>
            <div class="adsphere-spec-val">Active • ${ad.start_date ? ad.start_date.split('T')[0] : 'N/A'}</div>
          </div>
          <div class="adsphere-spec-tile">
            <div class="adsphere-spec-label">Delivery Platforms</div>
            <div class="adsphere-spec-val">${(ad.platforms || []).join(', ')}</div>
          </div>
        </div>

        <div class="adsphere-detail-split">
          <div class="adsphere-media-holder">
            ${mediaHtml}
          </div>
          <div class="adsphere-copy-holder">
            <div class="adsphere-copy-block">
              <div class="adsphere-copy-header">
                <span class="adsphere-copy-title">Headline / Hook</span>
                <button class="adsphere-btn-copy-sm" id="btn-copy-headline">📋 Copy</button>
              </div>
              <div class="adsphere-copy-content" style="font-weight: 600;">${ad.headline || 'No Headline Provided'}</div>
            </div>

            <div class="adsphere-copy-block">
              <div class="adsphere-copy-header">
                <span class="adsphere-copy-title">Primary Ad Copy</span>
                <button class="adsphere-btn-copy-sm" id="btn-copy-body">📋 Copy</button>
              </div>
              <div class="adsphere-copy-content">${ad.body || 'No Primary Text Provided'}</div>
            </div>

            <div class="adsphere-copy-block">
              <div class="adsphere-copy-header">
                <span class="adsphere-copy-title">CTA &amp; Redirection Link</span>
              </div>
              <div style="font-size: 12px; color: #a7f3d0; word-break: break-all;">
                <strong>CTA:</strong> ${ad.cta_text || 'Learn More'}<br>
                <strong>URL:</strong> <a href="${ad.destinationUrl || '#'}" target="_blank" style="color: #34d399;">${ad.destinationUrl || 'Not available'}</a>
              </div>
            </div>
          </div>
        </div>

        <div class="adsphere-actions-bar">
          <button class="adsphere-btn-action primary" id="btn-dl-sheet">📊 Download Sheet (.xlsx)</button>
          <button class="adsphere-btn-action" id="btn-dl-doc">📑 Download Doc (.doc)</button>
          <button class="adsphere-btn-action" id="btn-dl-media">🎬 Download Media (${ad.format})</button>
          <button class="adsphere-btn-action success" id="btn-dl-bundle">📦 Download All in One</button>
        </div>
      </div>
    `;

    modal.querySelector('#modal-btn-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    const copyBtnH = modal.querySelector('#btn-copy-headline');
    copyBtnH.addEventListener('click', () => {
      navigator.clipboard.writeText(ad.headline || '');
      copyBtnH.textContent = '✔ Copied!';
      setTimeout(() => copyBtnH.textContent = '📋 Copy', 1800);
    });

    const copyBtnB = modal.querySelector('#btn-copy-body');
    copyBtnB.addEventListener('click', () => {
      navigator.clipboard.writeText(ad.body || '');
      copyBtnB.textContent = '✔ Copied!';
      setTimeout(() => copyBtnB.textContent = '📋 Copy', 1800);
    });

    modal.querySelector('#btn-dl-sheet').addEventListener('click', () => exportSingleAdExcel(ad));
    modal.querySelector('#btn-dl-doc').addEventListener('click', () => exportSingleAdDoc(ad));
    modal.querySelector('#btn-dl-media').addEventListener('click', () => downloadSingleAdMedia(ad));
    modal.querySelector('#btn-dl-bundle').addEventListener('click', () => {
      exportSingleAdExcel(ad);
      setTimeout(() => exportSingleAdDoc(ad), 400);
      setTimeout(() => downloadSingleAdMedia(ad), 800);
    });

    const mImg = modal.querySelector('img');
    if (mImg) {
      mImg.addEventListener('error', () => { mImg.src = '../icons/icon-48.png'; }, { once: true });
    }

    document.body.appendChild(modal);
  }

  // Export 1 Ad to Excel (.xlsx)
  function exportSingleAdExcel(ad) {
    const brand = ad.page_name || 'Advertiser';
    const id = ad.id || ad.ad_archive_id;
    const media = ad.videoUrl || ad.thumbnailUrl || '';
    const platforms = Array.isArray(ad.platforms) ? ad.platforms.join(', ') : '';

    const row = {
      'Ad Library ID': id,
      'Advertiser / Brand': brand,
      'Instagram Handle': ad.instagram_actor || '',
      'Facebook Page Link': ad.facebook_page_url || '',
      'Format': ad.format || 'Image',
      'Dimensions': ad.dimension_str || '1080x1080',
      'Aspect Ratio': ad.aspect_ratio || '1:1',
      'Running Duration (Detail)': ad.duration_detailed || `${ad.active_days || 1} days`,
      'Running Duration (Days)': ad.active_days || 1,
      'Duration (Years)': ad.duration_years || 0,
      'Duration (Months)': ad.duration_months || 0,
      'Duration (Days)': ad.duration_days || (ad.active_days || 1),
      'Status': ad.is_active ? 'Active' : 'Inactive',
      'Start Date': ad.start_date ? ad.start_date.split('T')[0] : '',
      'Delivery Platforms': platforms,
      'Headline': ad.headline || '',
      'Primary Copy': ad.body || '',
      'Call to Action (CTA)': ad.cta_text || 'Learn More',
      'Destination Landing Page': ad.destinationUrl || '',
      'Media Asset Link': media,
      'Meta Ad Library Link': ad.canonicalUrl || `https://www.facebook.com/ads/library/?id=${id}`,
      'Captured Date': (ad.captured_at || new Date().toISOString()).split('T')[0]
    };

    if (window.XLSX) {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet([row]);
      XLSX.utils.book_append_sheet(wb, ws, 'Ad_Analysis');
      XLSX.writeFile(wb, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Analysis.xlsx`);
    } else {
      const headers = Object.keys(row);
      const values = headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`);
      const csv = '\uFEFF' + headers.join(',') + '\n' + values.join(',');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      triggerBrowserDownload(blob, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Analysis.csv`);
    }
  }

  // Export 1 Ad to Executive Word Doc (.doc)
  function exportSingleAdDoc(ad) {
    const brand = ad.page_name || 'Advertiser';
    const id = ad.id || ad.ad_archive_id;
    const media = ad.videoUrl || ad.thumbnailUrl || '';
    const platforms = Array.isArray(ad.platforms) ? ad.platforms.join(', ') : '';

    const docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8">
        <title>Ad Intelligence Dossier - ${brand} (${id})</title>
        <style>
          body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; margin: 36px; color: #1e293b; background: #ffffff; line-height: 1.5; }
          .header { border-bottom: 3px solid #059669; padding-bottom: 14px; margin-bottom: 24px; }
          .title { font-size: 24px; font-weight: bold; color: #0f172a; margin: 0; }
          .sub { font-size: 13px; color: #64748b; margin-top: 4px; }
          .spec-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
          .spec-table th, .spec-table td { border: 1px solid #cbd5e1; padding: 10px 12px; font-size: 13px; text-align: left; }
          .spec-table th { background-color: #f8fafc; font-weight: 600; color: #334155; width: 28%; }
          .spec-table td { background-color: #ffffff; color: #0f172a; }
          .section-hdr { font-size: 16px; font-weight: bold; color: #1e293b; margin: 24px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
          .copy-box { background: #f8fafc; border-left: 4px solid #059669; padding: 14px 18px; border-radius: 4px; font-size: 13px; white-space: pre-wrap; margin-bottom: 18px; }
          .highlight { color: #059669; font-weight: bold; }
          .footer { margin-top: 40px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">Meta Ads Intelligence Dossier</div>
          <div class="sub">Advertiser: <strong>${brand}</strong> | Library ID: <strong>${id}</strong> | Generated: ${new Date().toLocaleDateString()}</div>
        </div>

        <div class="section-hdr">1. Executive Overview &amp; Delivery Parameters</div>
        <table class="spec-table">
          <tr><th>Brand / Advertiser</th><td>${brand}</td></tr>
          <tr><th>Instagram Handle</th><td>${ad.instagram_actor || 'Not specified'}</td></tr>
          <tr><th>Meta Ad Library ID</th><td>${id} (<a href="${ad.canonicalUrl}">View Live in Meta Ad Library</a>)</td></tr>
          <tr><th>Status</th><td>${ad.is_active ? 'Active' : 'Inactive'}</td></tr>
          <tr><th>Running Longevity</th><td class="highlight">${ad.duration_detailed}</td></tr>
          <tr><th>Start Date</th><td>${ad.start_date ? ad.start_date.split('T')[0] : 'N/A'}</td></tr>
          <tr><th>Delivery Platforms</th><td>${platforms}</td></tr>
          <tr><th>Creative Format</th><td>${ad.format}</td></tr>
          <tr><th>Dimensions &amp; Ratio</th><td>${ad.dimension_str || '1080x1080'} (${ad.aspect_ratio || '1:1'})</td></tr>
          <tr><th>Call to Action (CTA)</th><td>${ad.cta_text || 'Learn More'}</td></tr>
          <tr><th>Destination Link</th><td><a href="${ad.destinationUrl || '#'}">${ad.destinationUrl || 'Not available'}</a></td></tr>
          <tr><th>Media Asset URL</th><td><a href="${media}">Direct Media Link</a></td></tr>
        </table>

        <div class="section-hdr">2. Creative Ad Copy &amp; Hook Analysis</div>
        <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px; color: #475569;">Headline / Hook:</div>
        <div class="copy-box"><strong>${ad.headline || 'No Headline Provided'}</strong></div>

        <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px; color: #475569;">Primary Ad Body Copy:</div>
        <div class="copy-box">${ad.body || 'No Primary Text Provided'}</div>

        <div class="footer">Generated by AdSphere Intelligence Engine • 100% Local &amp; Private</div>
      </body>
      </html>
    `;

    const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
    triggerBrowserDownload(blob, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Intelligence_Report.doc`);
  }

  // Download Media Asset
  function downloadSingleAdMedia(ad) {
    const brand = ad.page_name || 'Brand';
    const id = ad.id || ad.ad_archive_id;
    const isVideo = ad.format === 'Video' && ad.videoUrl;
    const targetUrl = isVideo ? ad.videoUrl : (ad.thumbnailUrl || '');
    if (!targetUrl) {
      alert('No media asset URL available for download.');
      return;
    }
    const ext = isVideo ? 'mp4' : 'jpg';
    const filename = `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_creative.${ext}`;

    try {
      chrome.runtime.sendMessage({
        type: 'DOWNLOAD_MEDIA',
        url: targetUrl,
        filename: filename
      }, (res) => {
        if (chrome.runtime.lastError || (res && !res.success)) {
          triggerAnchorDownload(targetUrl, filename);
        }
      });
    } catch (e) {
      triggerAnchorDownload(targetUrl, filename);
    }
  }

  function triggerAnchorDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 1000);
  }

  function triggerBrowserDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1200);
  }

  function transmitBatch(items) {
    if (!items || items.length === 0) return;
    try {
      chrome.runtime.sendMessage({
        type: 'ss:items',
        items: items,
        status: { seen: capturedAds.size },
        epoch: sessionEpoch
      }).catch(() => {});
    } catch (e) {}
  }

  function updatePanelState() {
    if (!panel) return;
    panel.update({
      seen: capturedAds.size,
      selectedCount: selectedAdIds.size,
      dismissedCount: dismissedIds.size,
      isCapturing: isCapturing,
      isPaused: isPaused,
      autoScroll: scroller ? scroller.state : 'off'
    });
  }

  function scanAndTransmit() {
    if (!isCapturing || isPaused) {
      scrapeAdsFromDOM();
      return;
    }
    const items = scrapeAdsFromDOM();
    if (items.length > 0) {
      transmitBatch(items);
    }
    updatePanelState();
  }

  function ensureCaptureLoopRunning() {
    if (!scanInterval) {
      scanInterval = setInterval(() => {
        if (isCapturing && !isPaused) {
          scanAndTransmit();
        }
      }, 900);
    }
    scanAndTransmit();
  }

  function performReset({ syncBackground = true, nextEpoch = null } = {}) {
    isCapturing = false;
    isPaused = false;
    if (scroller) {
      scroller.stop('off');
      scroller.resetIdle();
    }
    if (scanInterval) {
      clearInterval(scanInterval);
      scanInterval = null;
    }

    // Snapshot pre-reset captured + currently visible DOM IDs so next Start Capture starts at 0 cleanly
    capturedAds.forEach((_, id) => dismissedIds.add(String(id)));
    collectVisibleDomIds().forEach((id) => dismissedIds.add(String(id)));

    capturedAds.clear();
    selectedAdIds.clear();
    graphqlCatalog.clear();
    enrichedAttempted.clear();

    window.postMessage({ type: 'AD_SNIFFER_RESET' }, '*');

    document.querySelectorAll('.adsphere-card-checkbox').forEach(c => { c.checked = false; });
    document.querySelectorAll('.adsphere-card-selected').forEach(c => c.classList.remove('adsphere-card-selected'));

    if (typeof nextEpoch === 'number' && nextEpoch > sessionEpoch) {
      sessionEpoch = nextEpoch;
    } else {
      sessionEpoch += 1;
    }

    if (syncBackground) {
      try {
        chrome.runtime.sendMessage({ type: 'ss:clear', epoch: sessionEpoch }, (res) => {
          if (res && typeof res.epoch === 'number' && res.epoch > sessionEpoch) {
            sessionEpoch = res.epoch;
          }
        });
      } catch (_) {}
    }

    updatePanelState();
  }

  function exportSelectedAds(format) {
    if (selectedAdIds.size === 0) {
      alert('Please select at least 1 ad using the card checkboxes first.');
      return;
    }

    const selectedAds = [];
    selectedAdIds.forEach(id => {
      const ad = capturedAds.get(id);
      if (ad) selectedAds.push(ad);
    });

    if (selectedAds.length === 0) {
      alert('Selected ads data is not loaded.');
      return;
    }

    if (format === 'sheet') {
      const rows = selectedAds.map(ad => ({
        'Ad Library ID': ad.id,
        'Brand': ad.page_name,
        'Format': ad.format,
        'Dimensions': ad.dimension_str,
        'Running Duration': ad.duration_detailed,
        'Days Active': ad.active_days,
        'Headline': ad.headline,
        'Primary Copy': ad.body,
        'CTA': ad.cta_text,
        'Destination URL': ad.destinationUrl,
        'Media Link': ad.videoUrl || ad.thumbnailUrl,
        'Meta Ad Link': ad.canonicalUrl
      }));

      if (window.XLSX) {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Selected_Ads');
        XLSX.writeFile(wb, `AdSphere_Selected_${selectedAds.length}_Ads.xlsx`);
      } else {
        const headers = Object.keys(rows[0]);
        const csv = '\uFEFF' + headers.join(',') + '\n' + rows.map(r => headers.map(h => `"${String(r[h] || '').replace(/"/g, '""')}"`).join(',')).join('\n');
        triggerBrowserDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `AdSphere_Selected_${selectedAds.length}_Ads.csv`);
      }
    } else if (format === 'doc') {
      selectedAds.forEach((ad, idx) => {
        setTimeout(() => exportSingleAdDoc(ad), idx * 300);
      });
    }
  }

  function init() {
    injectInPageStyles();

    try {
      chrome.runtime.sendMessage({ type: 'ss:get-epoch' }, (res) => {
        if (res && typeof res.epoch === 'number' && res.epoch > sessionEpoch) {
          sessionEpoch = res.epoch;
        }
      });
    } catch (_) {}

    const probe = {
      seen: () => capturedAds.size,
      domCount: () => collectVisibleDomIds().length,
      capturing: () => isCapturing && !isPaused,
      onScrollStep: () => {
        if (isCapturing && !isPaused) {
          scanAndTransmit();
        }
      }
    };

    scroller = new AutoScroller(probe, () => {
      updatePanelState();
    });

    panel = new SavedSortedPanel({
      onToggleCapture: () => {
        if (!isCapturing) {
          isCapturing = true;
          isPaused = false;
          ensureCaptureLoopRunning();
        } else if (isPaused) {
          isPaused = false;
          ensureCaptureLoopRunning();
        } else {
          isPaused = true;
          scroller.stop('off');
        }
        updatePanelState();
      },
      onAutoScroll: () => {
        if (scroller.state === 'on') {
          scroller.stop('off');
        } else {
          isCapturing = true;
          isPaused = false;
          ensureCaptureLoopRunning();
          scroller.start();
        }
        updatePanelState();
      },
      onOpenDashboard: () => {
        chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
      },
      onToggleSelectAll: () => {
        if (selectedAdIds.size > 0) {
          selectedAdIds.clear();
          document.querySelectorAll('.adsphere-card-checkbox').forEach(c => c.checked = false);
          document.querySelectorAll('.adsphere-card-selected').forEach(c => c.classList.remove('adsphere-card-selected'));
        } else {
          capturedAds.forEach(a => selectedAdIds.add(a.id));
          document.querySelectorAll('.adsphere-card-checkbox').forEach(c => c.checked = true);
          document.querySelectorAll('.adsphere-badge').forEach(b => {
            const card = b.closest('[data-testid], [class*="x1lliihq"]') || b.parentElement;
            if (card) card.classList.add('adsphere-card-selected');
          });
        }
        updatePanelState();
      },
      onExportSelectedSheet: () => exportSelectedAds('sheet'),
      onExportSelectedDoc: () => exportSelectedAds('doc'),
      onClearSelection: () => {
        selectedAdIds.clear();
        document.querySelectorAll('.adsphere-card-checkbox').forEach(c => c.checked = false);
        document.querySelectorAll('.adsphere-card-selected').forEach(c => c.classList.remove('adsphere-card-selected'));
        updatePanelState();
      },
      onReset: () => {
        performReset({ syncBackground: true });
      }
    });

    setTimeout(() => {
      scrapeAdsFromDOM();
      updatePanelState();
    }, 1000);

    if (typeof MutationObserver !== 'undefined' && document.body) {
      domObserver = new MutationObserver(() => {
        if (observerTimer) return;
        observerTimer = setTimeout(() => {
          observerTimer = null;
          if (isCapturing && !isPaused) {
            scanAndTransmit();
          } else {
            scrapeAdsFromDOM();
          }
        }, 260);
      });
      domObserver.observe(document.body, { childList: true, subtree: true });
    }

    routeWatchInterval = setInterval(() => {
      if (location.href !== lastKnownUrl) {
        lastKnownUrl = location.href;
        dismissedIds.clear();
        if (scroller) scroller.resetIdle();
        updatePanelState();
      }
    }, 650);

    document.addEventListener('scroll', () => {
      if (isCapturing && !isPaused) {
        scanAndTransmit();
      } else {
        scrapeAdsFromDOM();
      }
    }, { passive: true, capture: true });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ss:status') {
      sendResponse({ ok: true, seen: capturedAds.size, epoch: sessionEpoch });
      return true;
    }
    if (msg.type === 'ss:reset-session' || msg.type === 'CLEAR_STORED_ADS') {
      performReset({ syncBackground: false, nextEpoch: msg.epoch });
      sendResponse({ ok: true, epoch: sessionEpoch });
      return true;
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
