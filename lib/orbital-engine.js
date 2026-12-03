// AdSphere - High-Performance 3D Fibonacci Orbital Sphere Engine
// Consistent with AdSorted OrbitalSphere: True 3D Matrix Projection, Image/Video/Text Previews,
// Stratified Sampling for Large Libraries (60fps), Drag Inertia, and Bezier Click-to-Sort.

(function (global) {
  'use strict';

  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const MAX_VISIBLE_TILES = 72;

  function isLikelyVideoUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || /\/v\/t\d+\.\d+.*\.mp4/i.test(url);
  }

  function resolveTileMedia(ad) {
    if (!ad) return { imgUrl: '', videoUrl: '' };
    const avatar = ad.page_avatar || ad.page_profile_picture_url || '';
    const candidates = [
      ad.thumbnailUrl,
      ad.preview_url,
      ad.image,
      Array.isArray(ad.images) ? ad.images[0] : '',
      Array.isArray(ad.cards) && ad.cards[0] ? (ad.cards[0].image_url || ad.cards[0].original_image_url) : '',
      Array.isArray(ad.videos) && ad.videos[0] ? ad.videos[0].preview_url : '',
      ad.videoId ? `https://i.ytimg.com/vi/${ad.videoId}/hqdefault.jpg` : '',
      ad.video_id ? `https://i.ytimg.com/vi/${ad.video_id}/hqdefault.jpg` : ''
    ];

    let imgUrl = '';
    for (const c of candidates) {
      if (c && typeof c === 'string' && c !== avatar && !isLikelyVideoUrl(c)) {
        imgUrl = c;
        break;
      }
    }

    const vidCandidates = [
      ad.videoUrl,
      Array.isArray(ad.videos) && ad.videos[0] ? (ad.videos[0].hd_url || ad.videos[0].sd_url || ad.videos[0].url) : '',
      Array.isArray(ad.cards) && ad.cards[0] ? ad.cards[0].video_url : ''
    ];
    const videoUrl = vidCandidates.find(v => v && typeof v === 'string') || '';

    return { imgUrl, videoUrl };
  }

  function sampleRepresentativeAds(ads, maxTiles = MAX_VISIBLE_TILES) {
    if (!Array.isArray(ads)) return [];
    if (ads.length <= maxTiles) return ads.slice();

    const buckets = new Map();
    ads.forEach(ad => {
      const key = `${ad.source || 'meta'}::${ad.page_name || 'Advertiser'}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(ad);
    });

    buckets.forEach(list => {
      list.sort((a, b) => (b.active_days || 1) - (a.active_days || 1));
    });

    const selected = [];
    const queues = Array.from(buckets.values());
    let round = 0;
    while (selected.length < maxTiles && queues.some(q => round < q.length)) {
      for (const q of queues) {
        if (round < q.length) {
          selected.push(q[round]);
          if (selected.length >= maxTiles) break;
        }
      }
      round++;
    }
    return selected;
  }

  function computeFibonacciUnitPoints(count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const y = count === 1 ? 0 : 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * GOLDEN_ANGLE;
      pts.push({
        ux: Math.cos(theta) * r,
        uy: y,
        uz: Math.sin(theta) * r
      });
    }
    return pts;
  }

  function computeAdaptiveTileSize(count, radius) {
    if (count <= 0) return 68;
    const base = (radius * 2.15) / Math.sqrt(Math.max(count, 6));
    return Math.round(Math.max(46, Math.min(76, base)));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class OrbitalSphere {
    constructor(containerEl, options = {}) {
      this.container = containerEl;
      this.baseRadius = options.radius || 0;
      this.autoRotateSpeed = options.speed || 0.28;
      this.accentColor = options.accentColor || '#10B981';
      this.coreTheme = options.coreTheme || 'emerald';
      this.onTileClick = options.onTileClick || null;
      this.onCoreClick = options.onCoreClick || null;

      this.allAds = [];
      this.tiles = [];
      this.radius = this.baseRadius || 168;
      this.tileSize = 62;
      this.angleY = 0;
      this.angleX = 0.22;
      this.velY = 0;
      this.velX = 0;

      this.isSpinning = false;
      this.isPaused = false;
      this.isSorting = false;
      this.isHovered = false;
      this.animFrameId = null;
      this.flightFrameId = null;

      this.isDragging = false;
      this.dragMoved = false;
      this.dragStartX = 0;
      this.dragStartY = 0;
      this.lastMouseX = 0;
      this.lastMouseY = 0;

      this._onMouseMove = this._handleMouseMove.bind(this);
      this._onMouseUp = this._handleMouseUp.bind(this);

      this.initDOM();
      this.attachEvents();
      this.measure();
    }

    initDOM() {
      let stageWrap = this.container.querySelector('.orbital-viewport');
      if (!stageWrap) {
        stageWrap = document.createElement('div');
        stageWrap.className = 'orbital-viewport';
        stageWrap.style.cssText = [
          'position:absolute',
          'inset:0',
          'overflow:hidden',
          'display:flex',
          'align-items:center',
          'justify-content:center',
          'pointer-events:auto',
          'cursor:grab',
          'user-select:none'
        ].join(';');
        this.container.appendChild(stageWrap);
      } else {
        stageWrap.innerHTML = '';
      }
      this.stageWrap = stageWrap;

      this.ringOuter = document.createElement('div');
      this.ringOuter.className = 'orbital-ring-guide';
      this.ringOuter.style.cssText = [
        'position:absolute',
        'left:50%',
        'top:50%',
        'transform:translate(-50%,-50%)',
        'border-radius:50%',
        'border:1px dashed rgba(148,163,184,0.22)',
        'pointer-events:none'
      ].join(';');
      this.stageWrap.appendChild(this.ringOuter);

      this.stage = document.createElement('div');
      this.stage.className = 'orbital-stage';
      this.stage.style.cssText = 'position:relative;width:0;height:0;perspective:1100px;';

      const coreBg = this.coreTheme === 'emerald'
        ? 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(5,150,105,0.12) 55%, rgba(16,185,129,0.02) 78%, transparent 100%)'
        : 'radial-gradient(circle, rgba(59,130,246,0.34) 0%, rgba(37,99,235,0.12) 55%, rgba(59,130,246,0.02) 78%, transparent 100%)';

      const coreBorder = this.coreTheme === 'emerald'
        ? 'rgba(111,191,142,0.38)'
        : 'rgba(96,165,250,0.38)';

      this.glowCore = document.createElement('button');
      this.glowCore.type = 'button';
      this.glowCore.className = 'orbital-earth-core';
      this.glowCore.title = 'Click sphere core to organize & sort captured ads';
      this.glowCore.style.cssText = [
        'position:absolute',
        'border-radius:50%',
        `background:${coreBg}`,
        `border:1px solid ${coreBorder}`,
        'box-shadow:0 0 55px rgba(16,185,129,0.2), inset 0 0 28px rgba(255,255,255,0.08)',
        'display:flex',
        'flex-direction:column',
        'align-items:center',
        'justify-content:center',
        'color:#f8fafc',
        'cursor:pointer',
        'z-index:50',
        'transition:transform 0.25s ease, box-shadow 0.25s ease',
        'padding:8px',
        'text-align:center'
      ].join(';');
      this.glowCore.innerHTML = `
        <span class="core-count" style="font-size:20px;font-weight:700;line-height:1.1;">0</span>
        <span class="core-cta" style="font-size:10px;opacity:0.85;margin-top:3px;letter-spacing:0.03em;text-transform:uppercase;">Click to Sort</span>
      `;
      this.glowCore.addEventListener('mouseenter', () => {
        this.glowCore.style.transform = 'scale(1.08)';
      });
      this.glowCore.addEventListener('mouseleave', () => {
        this.glowCore.style.transform = 'scale(1)';
      });
      this.glowCore.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.dragMoved || this.isSorting) return;
        if (this.onCoreClick) {
          this.onCoreClick();
        } else {
          this.flyToSort();
        }
      });

      this.stage.appendChild(this.glowCore);

      this.spinLayer = document.createElement('div');
      this.spinLayer.className = 'pile-spin-layer';
      this.spinLayer.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:auto;';
      this.stage.appendChild(this.spinLayer);

      this.hudBadge = document.createElement('div');
      this.hudBadge.className = 'orbital-hud-pill';
      this.hudBadge.style.cssText = [
        'position:absolute',
        'bottom:12px',
        'left:50%',
        'transform:translateX(-50%)',
        'z-index:1300',
        'display:flex',
        'align-items:center',
        'gap:8px',
        'padding:6px 12px',
        'border-radius:9999px',
        'background:rgba(15,23,42,0.8)',
        'backdrop-filter:blur(8px)',
        'border:1px solid rgba(255,255,255,0.14)',
        'color:#e2e8f0',
        'font-size:11.5px',
        'white-space:nowrap',
        'box-shadow:0 8px 24px rgba(0,0,0,0.35)'
      ].join(';');
      this.hudBadge.innerHTML = `
        <span class="hud-sample-note">0 ads in orbit</span>
        <span style="opacity:0.35;">|</span>
        <button type="button" data-orb-act="toggle-spin" style="background:none;border:none;color:#6ee7b7;cursor:pointer;font:inherit;font-weight:600;padding:0;">⏸ Pause</button>
        <button type="button" data-orb-act="reset-cam" style="background:none;border:none;color:#cbd5e1;cursor:pointer;font:inherit;padding:0;">↺ Reset View</button>
        <button type="button" data-orb-act="sort-now" style="background:${this.accentColor};border:none;color:#fff;cursor:pointer;font:inherit;font-weight:600;padding:3px 10px;border-radius:9999px;">✨ Sort</button>
      `;
      this.hudBadge.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-orb-act]');
        if (!btn) return;
        e.stopPropagation();
        const act = btn.dataset.orbAct;
        if (act === 'toggle-spin') {
          this.isPaused = !this.isPaused;
          btn.textContent = this.isPaused ? '▶ Spin' : '⏸ Pause';
        } else if (act === 'reset-cam') {
          this.angleX = 0.22;
          this.angleY = 0;
          this.velX = 0;
          this.velY = 0;
          this.projectAllTiles();
        } else if (act === 'sort-now') {
          if (this.onCoreClick) this.onCoreClick();
          else this.flyToSort();
        }
      });

      this.stageWrap.appendChild(this.stage);
      this.stageWrap.appendChild(this.hudBadge);

      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => {
          if (!this.isSorting) this.measure();
        });
        this._ro.observe(this.stageWrap);
      }
    }

    measure() {
      const rect = this.stageWrap ? this.stageWrap.getBoundingClientRect() : this.container.getBoundingClientRect();
      const w = rect.width || 560;
      const h = rect.height || 460;
      const autoR = Math.round(Math.max(120, Math.min(220, Math.min(w, h) * 0.34)));
      this.radius = this.baseRadius > 0 ? Math.min(this.baseRadius, autoR + 20) : autoR;
      this.tileSize = computeAdaptiveTileSize(this.tiles.length, this.radius);

      const coreSize = Math.round(this.radius * 0.62);
      if (this.glowCore) {
        this.glowCore.style.width = `${coreSize}px`;
        this.glowCore.style.height = `${coreSize}px`;
        this.glowCore.style.left = `${-coreSize / 2}px`;
        this.glowCore.style.top = `${-coreSize / 2}px`;
      }
      if (this.ringOuter) {
        const ringD = this.radius * 2 + this.tileSize * 0.8;
        this.ringOuter.style.width = `${ringD}px`;
        this.ringOuter.style.height = `${ringD}px`;
      }

      this.tiles.forEach((t) => {
        t.el.style.width = `${this.tileSize}px`;
        t.el.style.height = `${this.tileSize}px`;
        t.el.style.marginLeft = `${-this.tileSize / 2}px`;
        t.el.style.marginTop = `${-this.tileSize / 2}px`;
      });

      if (this.tiles.length && !this.isSorting) {
        this.projectAllTiles();
      }
    }

    attachEvents() {
      const target = this.stageWrap || this.container;

      target.addEventListener('mouseenter', () => { this.isHovered = true; });
      target.addEventListener('mouseleave', () => { this.isHovered = false; });

      target.addEventListener('mousedown', (e) => {
        if (e.target.closest('button') || e.target.closest('.orbital-hud-pill')) return;
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.velX = 0;
        this.velY = 0;
        target.style.cursor = 'grabbing';
      });

      window.addEventListener('mousemove', this._onMouseMove);
      window.addEventListener('mouseup', this._onMouseUp);
    }

    _handleMouseMove(e) {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > 5) {
        this.dragMoved = true;
      }

      const dYaw = dx * 0.008;
      const dPitch = -dy * 0.008;
      this.angleY += dYaw;
      this.angleX = Math.max(-1.05, Math.min(1.05, this.angleX + dPitch));
      this.velY = dYaw * 0.8;
      this.velX = dPitch * 0.5;

      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (!this.isSorting) this.projectAllTiles();
    }

    _handleMouseUp() {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (this.stageWrap) this.stageWrap.style.cursor = 'grab';
      setTimeout(() => { this.dragMoved = false; }, 60);
    }

    setAds(ads) {
      this.clear();
      this.allAds = Array.isArray(ads) ? ads.slice() : [];
      if (this.allAds.length === 0) {
        this.updateHud();
        return;
      }

      const sampled = sampleRepresentativeAds(this.allAds, MAX_VISIBLE_TILES);
      const pts = computeFibonacciUnitPoints(sampled.length);
      this.tileSize = computeAdaptiveTileSize(sampled.length, this.radius);

      const frag = document.createDocumentFragment();
      sampled.forEach((ad, i) => {
        const tile = this.createTile(ad, pts[i]);
        this.tiles.push(tile);
        frag.appendChild(tile.el);
      });
      this.spinLayer.appendChild(frag);
      this.measure();
      this.updateHud();
      this.projectAllTiles();
      this.startSpin();
    }

    addAds(newAds) {
      const merged = [...this.allAds, ...(Array.isArray(newAds) ? newAds : [])];
      this.setAds(merged);
    }

    updateHud() {
      const total = this.allAds.length;
      const shown = this.tiles.length;
      const countEl = this.glowCore?.querySelector('.core-count');
      if (countEl) countEl.textContent = total.toLocaleString();
      const noteEl = this.hudBadge?.querySelector('.hud-sample-note');
      if (noteEl) {
        noteEl.textContent = total > shown
          ? `Showing ${shown} of ${total.toLocaleString()} ads (click sphere to sort all)`
          : `${total.toLocaleString()} ${total === 1 ? 'ad' : 'ads'} in 3D orbit`;
      }
    }

    buildCreativeFallbackMarkup(ad) {
      const channel = ad.source === 'google' ? 'G' : 'M';
      const channelBg = ad.source === 'google' ? '#0ea5e9' : '#059669';
      const brand = (ad.page_name || ad.domain || 'Ad').slice(0, 14);
      const headline = (ad.headline || ad.hook || ad.body || 'Sponsored Ad').slice(0, 38);
      return `
        <div class="orb-text-card" style="width:100%;height:100%;padding:6px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);color:#f8fafc;text-align:left;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:3px;">
            <span style="font-size:8px;font-weight:700;padding:1px 4px;border-radius:4px;background:${channelBg};color:#fff;">${channel}</span>
            <span style="font-size:8px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(brand)}</span>
          </div>
          <div style="font-size:9px;line-height:1.22;font-weight:600;color:#e2e8f0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;">${escapeHtml(headline)}</div>
        </div>
      `;
    }

    createTile(ad, unitPt) {
      const tileEl = document.createElement('div');
      tileEl.className = 'orbital-tile';
      tileEl.title = `${ad.page_name || 'Advertiser'} • ${ad.format || 'Ad'} • ${ad.active_days || 1}d`;
      tileEl.style.cssText = [
        'position:absolute',
        'left:0',
        'top:0',
        `width:${this.tileSize}px`,
        `height:${this.tileSize}px`,
        `margin-left:${-this.tileSize / 2}px`,
        `margin-top:${-this.tileSize / 2}px`,
        'border-radius:12px',
        'background:#0f172a',
        'border:1.5px solid rgba(255,255,255,0.85)',
        'box-shadow:0 8px 20px rgba(0,0,0,0.32)',
        'overflow:hidden',
        'cursor:pointer',
        'will-change:transform,opacity',
        'transition:box-shadow 0.18s ease, border-color 0.18s ease'
      ].join(';');

      const { imgUrl, videoUrl } = resolveTileMedia(ad);
      const isWin = (ad.active_days || 1) >= 30;
      const isGoogle = ad.source === 'google';
      const fmtBadge = ad.format === 'Video' ? '▶' : (ad.format === 'Carousel' ? '❐' : (ad.format === 'Text' ? 'Aa' : ''));

      const mediaContainer = document.createElement('div');
      mediaContainer.style.cssText = 'width:100%;height:100%;position:relative;';

      const renderFallback = () => {
        mediaContainer.innerHTML = this.buildCreativeFallbackMarkup(ad);
      };

      const renderVideoEl = () => {
        mediaContainer.innerHTML = '';
        const vid = document.createElement('video');
        vid.src = videoUrl;
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'metadata';
        vid.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;background:#020617;';
        vid.addEventListener('loadedmetadata', () => {
          try { vid.currentTime = Math.min(0.15, (vid.duration || 1) * 0.1); } catch (_) {}
        }, { once: true });
        vid.addEventListener('error', renderFallback, { once: true });
        mediaContainer.appendChild(vid);
      };

      if (imgUrl) {
        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = ad.page_name || 'Ad Creative';
        img.referrerPolicy = 'no-referrer';
        img.draggable = false;
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;background:#0f172a;';
        img.addEventListener('error', () => {
          if (videoUrl) renderVideoEl();
          else renderFallback();
        }, { once: true });
        mediaContainer.appendChild(img);
      } else if (videoUrl) {
        renderVideoEl();
      } else {
        renderFallback();
      }

      tileEl.appendChild(mediaContainer);

      const badgeOverlay = document.createElement('div');
      badgeOverlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      badgeOverlay.innerHTML = `
        <span style="position:absolute;top:3px;left:3px;font-size:8px;font-weight:700;padding:1px 4px;border-radius:4px;background:${isGoogle ? 'rgba(14,165,233,0.92)' : 'rgba(5,150,105,0.9)'};color:#fff;line-height:1.2;">${isGoogle ? 'G' : 'M'}</span>
        ${fmtBadge ? `<span style="position:absolute;bottom:3px;left:3px;font-size:9px;font-weight:700;padding:1px 5px;border-radius:4px;background:rgba(15,23,42,0.82);color:#fff;line-height:1.2;">${fmtBadge}</span>` : ''}
        ${isWin ? `<span style="position:absolute;top:3px;right:3px;font-size:8px;font-weight:700;padding:1px 4px;border-radius:9999px;background:#dc2626;color:#fff;line-height:1.2;">🔥</span>` : ''}
      `;
      tileEl.appendChild(badgeOverlay);

      tileEl.addEventListener('mouseenter', () => {
        tileEl.style.borderColor = '#6ee7b7';
        tileEl.style.boxShadow = '0 12px 28px rgba(16,185,129,0.45)';
      });
      tileEl.addEventListener('mouseleave', () => {
        tileEl.style.borderColor = 'rgba(255,255,255,0.85)';
        tileEl.style.boxShadow = '0 8px 20px rgba(0,0,0,0.32)';
      });
      tileEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.dragMoved || this.isSorting) return;
        if (this.onTileClick) this.onTileClick(ad);
      });

      return {
        el: tileEl,
        ad: ad,
        ux: unitPt.ux,
        uy: unitPt.uy,
        uz: unitPt.uz,
        x: 0,
        y: 0,
        z: 0
      };
    }

    projectAllTiles() {
      const cosX = Math.cos(this.angleX);
      const sinX = Math.sin(this.angleX);
      const cosY = Math.cos(this.angleY);
      const sinY = Math.sin(this.angleY);
      const R = this.radius;

      for (let i = 0; i < this.tiles.length; i++) {
        const t = this.tiles[i];

        const y1 = t.uy * cosX - t.uz * sinX;
        const z1 = t.uy * sinX + t.uz * cosX;
        const x1 = t.ux;

        const rx = x1 * cosY + z1 * sinY;
        const rz = -x1 * sinY + z1 * cosY;
        const ry = y1;

        t.x = rx * R;
        t.y = ry * R;
        t.z = rz * R;

        const depth01 = (rz + 1) * 0.5;
        const scale = 0.56 + depth01 * 0.56;
        const opacity = rz < -0.55 ? 0.2 : (0.28 + depth01 * 0.72);
        const tiltY = rx * 14;
        const tiltX = -ry * 14;

        t.el.style.zIndex = String(100 + Math.round(depth01 * 900));
        t.el.style.opacity = opacity.toFixed(2);
        t.el.style.pointerEvents = rz < -0.18 ? 'none' : 'auto';
        t.el.style.transform = `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, ${t.z.toFixed(1)}px) rotateY(${tiltY.toFixed(1)}deg) rotateX(${tiltX.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }
    }

    startSpin() {
      if (this.isSpinning) return;
      this.isSpinning = true;
      let lastTime = performance.now();

      const frame = (now) => {
        if (!this.isSpinning) return;
        const dt = Math.min(40, Math.max(1, now - lastTime));
        lastTime = now;

        if (!this.isDragging && !this.isSorting) {
          if (Math.abs(this.velY) > 0.0005 || Math.abs(this.velX) > 0.0005) {
            this.angleY += this.velY * (dt / 16);
            this.angleX = Math.max(-1.05, Math.min(1.05, this.angleX + this.velX * (dt / 16)));
            this.velY *= 0.92;
            this.velX *= 0.92;
            this.projectAllTiles();
          } else if (!this.isPaused) {
            const speedFactor = this.isHovered ? 0.25 : 1;
            this.angleY += (this.autoRotateSpeed * 0.014) * (dt / 16) * speedFactor;
            this.projectAllTiles();
          }
        }

        this.animFrameId = requestAnimationFrame(frame);
      };

      this.animFrameId = requestAnimationFrame(frame);
    }

    stopSpin() {
      this.isSpinning = false;
      if (this.animFrameId) {
        cancelAnimationFrame(this.animFrameId);
        this.animFrameId = null;
      }
    }

    flyToSort(getTargetPointOrDone, maybeCallbacks) {
      let getTargetPoint = null;
      let callbacks = {};

      if (typeof getTargetPointOrDone === 'function' && maybeCallbacks === undefined) {
        callbacks = { onComplete: getTargetPointOrDone };
      } else {
        getTargetPoint = typeof getTargetPointOrDone === 'function' ? getTargetPointOrDone : null;
        callbacks = maybeCallbacks || {};
      }

      this.stopSpin();
      if (this.flightFrameId) {
        cancelAnimationFrame(this.flightFrameId);
        this.flightFrameId = null;
      }

      const count = this.tiles.length;
      if (count === 0) {
        if (callbacks.onComplete) callbacks.onComplete();
        return Promise.resolve();
      }

      this.isSorting = true;
      const stageRect = this.stage.getBoundingClientRect();
      const stageCenterX = stageRect.left;
      const stageCenterY = stageRect.top;

      return new Promise((resolve) => {
        const startTime = performance.now();
        const flightDuration = 780;
        const maxStagger = 380;

        const flights = this.tiles.map((t, idx) => {
          let endX = 0;
          let endY = 0;

          if (getTargetPoint) {
            const target = getTargetPoint(t.ad, idx);
            if (target && typeof target.x === 'number' && typeof target.y === 'number') {
              endX = target.x - stageCenterX;
              endY = target.y - stageCenterY;
            }
          }

          if (endX === 0 && endY === 0) {
            const angle = (idx / Math.max(1, count)) * Math.PI * 2;
            const dist = this.radius * 1.8 + ((idx % 5) * 32);
            endX = Math.cos(angle) * dist;
            endY = Math.sin(angle) * dist;
          }

          const midX = (t.x + endX) * 0.5;
          const midY = (t.y + endY) * 0.5;
          const dx = endX - t.x;
          const dy = endY - t.y;
          const dist = Math.hypot(dx, dy) || 1;
          const curveDir = idx % 2 === 0 ? 1 : -1;
          const arc = curveDir * Math.min(130, dist * 0.25);

          return {
            tile: t,
            startX: t.x,
            startY: t.y,
            ctrlX: midX - (dy / dist) * arc,
            ctrlY: midY + (dx / dist) * arc - 45,
            endX,
            endY,
            stagger: count > 1 ? (idx / (count - 1)) * maxStagger : 0,
            landed: false
          };
        });

        let landedCount = 0;

        const step = (now) => {
          const elapsed = now - startTime;
          let remaining = 0;

          for (let i = 0; i < flights.length; i++) {
            const f = flights[i];
            if (f.landed) continue;

            const p = (elapsed - f.stagger) / flightDuration;
            if (p < 0) {
              remaining++;
              continue;
            }

            if (p >= 1) {
              f.landed = true;
              landedCount++;
              f.tile.el.style.opacity = '0';
              f.tile.el.style.transform = `translate3d(${f.endX.toFixed(1)}px, ${f.endY.toFixed(1)}px, 0) scale(0.28)`;
              if (callbacks.onLand) callbacks.onLand(f.tile.ad, i);
              if (callbacks.onProgress) callbacks.onProgress(landedCount, count);
              continue;
            }

            remaining++;
            const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            const inv = 1 - ease;
            const curX = inv * inv * f.startX + 2 * inv * ease * f.ctrlX + ease * ease * f.endX;
            const curY = inv * inv * f.startY + 2 * inv * ease * f.ctrlY + ease * ease * f.endY;
            const scale = p < 0.2 ? 1 + (p / 0.2) * 0.14 : 1.14 - ((p - 0.2) / 0.8) * 0.86;
            const op = p > 0.78 ? (1 - (p - 0.78) / 0.22) : 1;

            f.tile.el.style.zIndex = '1500';
            f.tile.el.style.opacity = Math.max(0, op).toFixed(2);
            f.tile.el.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
          }

          if (remaining > 0 && elapsed < flightDuration + maxStagger + 300) {
            this.flightFrameId = requestAnimationFrame(step);
          } else {
            this.isSorting = false;
            this.flightFrameId = null;
            if (callbacks.onComplete) callbacks.onComplete();
            resolve();
          }
        };

        this.flightFrameId = requestAnimationFrame(step);
      });
    }

    clear() {
      this.stopSpin();
      if (this.flightFrameId) {
        cancelAnimationFrame(this.flightFrameId);
        this.flightFrameId = null;
      }
      this.isSorting = false;
      this.tiles = [];
      if (this.spinLayer) {
        this.spinLayer.innerHTML = '';
      }
      this.updateHud();
    }

    destroy() {
      this.clear();
      if (this._ro) this._ro.disconnect();
      window.removeEventListener('mousemove', this._onMouseMove);
      window.removeEventListener('mouseup', this._onMouseUp);
    }
  }

  OrbitalSphere.resolveTileMedia = resolveTileMedia;
  OrbitalSphere.sampleRepresentativeAds = sampleRepresentativeAds;
  OrbitalSphere.computeFibonacciUnitPoints = computeFibonacciUnitPoints;

  global.OrbitalSphere = OrbitalSphere;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = OrbitalSphere;
  }
})(typeof window !== 'undefined' ? window : globalThis);
