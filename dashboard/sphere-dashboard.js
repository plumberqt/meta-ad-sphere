// AdSphere - Interactive Dashboard Controller with CRM-Style Multi-Layer Filters
// Features: Brand/Advertiser Segmentation, Instagram Handle & Platform Filters,
// True Active-Date Interval Overlap Engine, Exact Duration Math (Days/Months/Years),
// Fermat Phyllotaxis Spiral Pile, Curved Bezier Flight Sort Physics, and Complete Reset.

(function () {
  'use strict';

  // Mulberry32 PRNG
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t = (t + 1831565813) >>> 0;
      let e = t;
      e = Math.imul(e ^ (e >>> 15), e | 1);
      e ^= e + Math.imul(e ^ (e >>> 7), e | 61);
      return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Golden angle phyllotaxis constant (Fermat spiral)
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.50776 deg

  function computePhyllotaxis(count, radius, seed = 7) {
    const rng = mulberry32(seed);
    const spacing = count > 0 ? radius / Math.sqrt(count) : 0;
    const points = [];

    for (let i = 0; i < count; i++) {
      const r = spacing * Math.sqrt(i + 0.5);
      const theta = i * GOLDEN_ANGLE;
      points.push({
        x: r * Math.cos(theta) + (rng() - 0.5) * spacing * 0.35,
        y: r * Math.sin(theta) + (rng() - 0.5) * spacing * 0.35,
        rot: (rng() - 0.5) * 18
      });
    }
    return points;
  }

  function computeTileSize(count, radius) {
    if (count <= 0) return 64;
    const optimal = (radius * 2) / Math.sqrt(count);
    return Math.round(Math.max(24, Math.min(78, optimal * 1.25)));
  }

  function computeFlightSchedule(count, totalTime = 4200, seed = 11) {
    const rng = mulberry32(seed);
    const indices = Array.from({ length: count }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    return indices.map((origIdx, pos) => {
      const progress = count <= 1 ? 0 : pos / (count - 1);
      return {
        index: origIdx,
        departAt: totalTime * Math.pow(progress, 0.62),
        duration: 1300 - 600 * progress
      };
    });
  }

  // Easing & Bezier
  const springPop = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function bezierPoint(p0, p1, p2, t) {
    const inv = 1 - t;
    return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
  }

  // Categories Definition with warm editorial colors
  const CATEGORIES = [
    { id: 'ecommerce', label: 'E-commerce & D2C', sheetName: 'E-commerce', purpose: 'Products, offers, DTC brands', color: '#4f6fa8', soft: '#e7ecf5' },
    { id: 'saas_tech', label: 'Software & AI', sheetName: 'Software & AI', purpose: 'Apps, SaaS, AI tools', color: '#3d6fd1', soft: '#e3ebfa' },
    { id: 'lead_gen', label: 'B2B & Lead Gen', sheetName: 'Lead Gen', purpose: 'Client acquisition, consulting', color: '#7d5a2e', soft: '#f1e9de' },
    { id: 'creative_hooks', label: 'Hooks & Angles', sheetName: 'Hooks', purpose: 'Scroll-stopping hooks & angles', color: '#c4469a', soft: '#f8e3f0' },
    { id: 'finance_realestate', label: 'Finance & Wealth', sheetName: 'Finance', purpose: 'Investing, real estate, wealth', color: '#2e8b57', soft: '#e2f2e8' },
    { id: 'info_coaching', label: 'Coaching & Info', sheetName: 'Coaching', purpose: 'Courses, workshops, mentorship', color: '#c9783d', soft: '#f7ebe1' },
    { id: 'health_wellness', label: 'Health & Fitness', sheetName: 'Health', purpose: 'Supplements, workout, nutrition', color: '#3f8a7a', soft: '#e2f0ec' },
    { id: 'fashion_beauty', label: 'Fashion & Beauty', sheetName: 'Fashion', purpose: 'Apparel, skincare, cosmetics', color: '#b65c74', soft: '#f5e5ea' },
    { id: 'ugc_testimonials', label: 'UGC & Testimonials', sheetName: 'UGC', purpose: 'Creator reviews, unboxings', color: '#a68a3c', soft: '#f3eedd' },
    { id: 'promo_urgency', label: 'Flash Sales & Offers', sheetName: 'Offers', purpose: 'Discounts, limited time deals', color: '#7a68a8', soft: '#ece8f4' },
    { id: 'agency_growth', label: 'Agency & Scaling', sheetName: 'Agency', purpose: 'Media buying, ad strategy', color: '#4a9a8c', soft: '#e1f1ee' },
    { id: 'winning_longevity', label: '30d+ Scaled Winners', sheetName: 'Winners 30d+', purpose: 'Continuous scale winners', color: '#c06a52', soft: '#f6e6e1' },
    { id: 'keep_reference', label: 'Swipe File Reference', sheetName: 'Reference', purpose: 'High-converting reference', color: '#6f6d64', soft: '#ecebe6' }
  ];

  const FORMATS = [
    { id: 'video', label: 'Videos & Reels', icon: '▶' },
    { id: 'carousel', label: 'Carousels', icon: '❐' },
    { id: 'single_post', label: 'Single images', icon: '▢' },
    { id: 'text', label: 'Text / Search Ads', icon: 'Aa' }
  ];

  function classifyAdCategory(ad) {
    if (ad.primaryCategory) return ad.primaryCategory;
    const txt = `${ad.page_name || ''} ${ad.headline || ''} ${ad.body || ''} ${ad.caption || ''} ${ad.cta_text || ''} ${ad.domain || ''}`.toLowerCase();
    if (/(%|off|sale|flash|deal|discount|limited time|bogo|offer)/i.test(txt)) return 'promo_urgency';
    if (/(saas|software|ai|crm|app|automation|shopify|platform|analytics|tool|cloud)/i.test(txt)) return 'saas_tech';
    if (/(supplement|fitness|gym|workout|nutrition|health|protein|wellness|skin|serum)/i.test(txt)) return 'health_wellness';
    if (/(sneaker|shoes|apparel|fashion|beauty|skincare|dress|jewelry|cosmetic)/i.test(txt)) return 'fashion_beauty';
    if (/(invest|finance|real estate|mortgage|wealth|credit|loan|bank|tax)/i.test(txt)) return 'finance_realestate';
    if (/(course|coach|webinar|workshop|masterclass|mentorship|training)/i.test(txt)) return 'info_coaching';
    if (/(ugc|review|unbox|i tried|testimonial|rating|customers love)/i.test(txt)) return 'ugc_testimonials';
    if (/(agency|media buy|roas|scale your|client acquisition|book a call|consultation|demo|lead)/i.test(txt)) return 'lead_gen';
    if ((ad.active_days || 1) >= 30) return 'winning_longevity';
    if (/(shop|buy|order|free shipping|store|product|cart)/i.test(txt)) return 'ecommerce';
    return 'keep_reference';
  }

  const $ = (id) => document.getElementById(id);

  // Animation Scheduler (RAF-based)
  class AnimationScheduler {
    constructor() {
      this.tasks = new Set();
      this.running = false;
      this.lastTime = 0;
      this.loop = this.loop.bind(this);
    }

    add(fn) {
      this.tasks.add(fn);
      if (!this.running) {
        this.running = true;
        this.lastTime = performance.now();
        requestAnimationFrame(this.loop);
      }
      return () => this.tasks.delete(fn);
    }

    loop(now) {
      if (!this.running) return;
      const delta = Math.min(100, now - this.lastTime);
      this.lastTime = now;

      for (const fn of Array.from(this.tasks)) {
        const keep = fn(now, delta);
        if (!keep) this.tasks.delete(fn);
      }

      if (this.tasks.size > 0) {
        requestAnimationFrame(this.loop);
      } else {
        this.running = false;
      }
    }
  }

  // The 3D Rotating Earth-Spiral Pile Class
  class Pile {
    constructor(flyLayer, anchor, scheduler) {
      this.layer = flyLayer;
      this.anchor = anchor;
      this.scheduler = scheduler;
      this.tiles = [];
      this.angle = 0;
      this.spinning = false;
      this.isSorting = false;
      this.stopSpin = null;
      this.stopPop = null;
      this.stopSort = null;
      this.center = { x: 0, y: 0 };
      this.radius = 160;
      this.tileSize = 56;
      this.clock = 0;

      this.spinContainer = document.createElement('div');
      this.spinContainer.className = 'pile-spin';
      this.layer.appendChild(this.spinContainer);

      if (typeof ResizeObserver !== 'undefined') {
        this.ro = new ResizeObserver(() => {
          if (!this.isSorting) this.measure();
        });
        this.ro.observe(this.anchor);
        this.ro.observe(this.layer);
      }
    }

    measure() {
      const layerRect = this.layer.getBoundingClientRect();
      const anchorRect = this.anchor.getBoundingClientRect();

      this.center = {
        x: anchorRect.left - layerRect.left + anchorRect.width / 2,
        y: anchorRect.top - layerRect.top + anchorRect.height / 2
      };

      this.radius = Math.max(60, Math.min(anchorRect.width, anchorRect.height) / 2 - 40);
      this.applySpinTransform();
    }

    setItems(items, options = {}) {
      this.cancelSort();
      this.clear();
      this.measure();
      if (!items || items.length === 0) return;

      const count = items.length;
      this.tileSize = computeTileSize(count, this.radius);
      const points = computePhyllotaxis(count, this.radius);
      this.layer.style.setProperty('--tile', `${this.tileSize}px`);

      const frag = document.createDocumentFragment();
      items.forEach((item, idx) => {
        const pt = points[idx];
        const el = this.createTileElement(item);
        const tile = {
          item: item,
          el: el,
          home: pt,
          x: pt.x,
          y: pt.y,
          rot: pt.rot,
          scale: options.pop ? 0 : 1,
          state: options.pop ? 'popping' : 'resting',
          bornAt: this.clock + (count > 1 ? (idx / (count - 1)) * 400 : 0)
        };
        this.tiles.push(tile);
        this.write(tile);
        frag.appendChild(el);
      });

      this.spinContainer.appendChild(frag);
      if (options.pop) this.runPop();
      this.startSpin();
    }

    createTileElement(item) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      tile.dataset.cat = item.primaryCategory || 'keep_reference';

      const catObj = CATEGORIES.find(c => c.id === item.primaryCategory);
      if (catObj) {
        tile.style.setProperty('--cat', catObj.color);
      }

      if (item.thumbnailUrl) {
        const img = document.createElement('img');
        img.alt = item.page_name || 'Ad';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.draggable = false;
        img.src = item.thumbnailUrl;
        img.addEventListener('error', () => {
          img.remove();
          tile.classList.add('tile--placeholder');
        }, { once: true });
        tile.appendChild(img);
      } else {
        tile.classList.add('tile--placeholder');
      }

      const fmtIcon = item.mediaType === 'video' ? '▶' : (item.mediaType === 'carousel' ? '❐' : '');
      if (fmtIcon) {
        const span = document.createElement('span');
        span.className = 'tile-fmt';
        span.textContent = fmtIcon;
        tile.appendChild(span);
      }

      return tile;
    }

    write(tile) {
      tile.el.style.transform = `translate3d(${tile.x.toFixed(1)}px, ${tile.y.toFixed(1)}px, 0) rotate(${tile.rot.toFixed(1)}deg) scale(${tile.scale.toFixed(3)})`;
    }

    applySpinTransform() {
      this.spinContainer.style.transform = `translate3d(${this.center.x}px, ${this.center.y}px, 0) rotate(${this.angle.toFixed(3)}deg)`;
    }

    startSpin() {
      if (this.spinning) return;
      this.spinning = true;
      this.stopSpin = this.scheduler.add((now, delta) => {
        this.clock += delta;
        if (!this.isSorting) {
          this.angle = (this.angle + delta * 0.016) % 360;
          this.applySpinTransform();
        }
        return this.spinning;
      });
    }

    runPop() {
      this.stopPop = this.scheduler.add(() => {
        let active = false;
        for (const tile of this.tiles) {
          if (tile.state !== 'popping') continue;
          const progress = (this.clock - tile.bornAt) / 420;
          if (progress < 0) {
            active = true;
          } else if (progress >= 1) {
            tile.scale = 1;
            tile.state = 'resting';
            this.write(tile);
          } else {
            tile.scale = Math.max(0, springPop(progress));
            this.write(tile);
            active = true;
          }
        }
        return active;
      });
    }

    sort(getTargetBounds, callbacks = {}) {
      this.cancelSort();
      this.measure();

      const count = this.tiles.length;
      if (count === 0) return Promise.resolve();

      this.isSorting = true;
      const angleRad = (this.angle * Math.PI) / 180;
      const cosAngle = Math.cos(-angleRad);
      const sinAngle = Math.sin(-angleRad);

      const toLocal = (screenX, screenY) => {
        const dx = screenX - this.center.x;
        const dy = screenY - this.center.y;
        return {
          x: dx * cosAngle - dy * sinAngle,
          y: dx * sinAngle + dy * cosAngle
        };
      };

      const rng = mulberry32(count * 31 + 5);
      const targetMap = new Map();
      const schedule = computeFlightSchedule(count);

      const flightData = schedule.map((sched) => {
        const tile = this.tiles[sched.index];
        const categoryId = tile.item.primaryCategory || 'keep_reference';

        if (!targetMap.has(categoryId)) {
          targetMap.set(categoryId, getTargetBounds(categoryId));
        }

        const bounds = targetMap.get(categoryId) || {
          x: this.center.x,
          y: this.center.y,
          width: 60,
          height: 60
        };

        const targetScreenX = bounds.x + bounds.width * (0.2 + rng() * 0.6);
        const targetScreenY = bounds.y + bounds.height * (0.2 + rng() * 0.6);
        const targetLocal = toLocal(targetScreenX, targetScreenY);

        const startPt = { x: tile.x, y: tile.y };
        const midX = (startPt.x + targetLocal.x) / 2;
        const midY = (startPt.y + targetLocal.y) / 2;
        const diffX = targetLocal.x - startPt.x;
        const diffY = targetLocal.y - startPt.y;
        const dist = Math.hypot(diffX, diffY) || 1;

        const curveDir = (rng() > 0.5 ? 1 : -1);
        const curveAmount = curveDir * dist * (0.18 + rng() * 0.18);
        const ctrlPt = {
          x: midX - (diffY / dist) * curveAmount,
          y: midY + (diffX / dist) * curveAmount - dist * 0.12
        };

        return {
          ...sched,
          tile: tile,
          start: startPt,
          end: targetLocal,
          ctrl: ctrlPt,
          startRot: tile.rot,
          endRot: -this.angle,
          endScale: 0.32 + rng() * 0.08
        };
      });

      const maxFlightTime = schedule.reduce((max, s) => Math.max(max, s.departAt + s.duration), 0);
      const startTime = this.clock;
      let landedCount = 0;

      return new Promise((resolve) => {
        const stopTask = this.scheduler.add(() => {
          const elapsed = this.clock - startTime;

          for (const flight of flightData) {
            const tile = flight.tile;
            if (tile.state === 'landed') continue;

            const t = (elapsed - flight.departAt) / flight.duration;
            if (t <= 0) continue;

            if (tile.state !== 'flying') {
              tile.state = 'flying';
              tile.el.classList.add('tile--flying');
            }

            if (t >= 1) {
              tile.state = 'landed';
              tile.x = flight.end.x;
              tile.y = flight.end.y;
              tile.rot = flight.endRot;
              tile.scale = flight.endScale;
              this.write(tile);
              tile.el.classList.add('tile--landed');
              landedCount++;

              if (callbacks.onLand) {
                callbacks.onLand(tile.item.primaryCategory, flight.index);
              }
              if (callbacks.onProgress) {
                callbacks.onProgress(landedCount, count);
              }
              continue;
            }

            const easeT = easeInOutCubic(t);
            tile.x = bezierPoint(flight.start.x, flight.ctrl.x, flight.end.x, easeT);
            tile.y = bezierPoint(flight.start.y, flight.ctrl.y, flight.end.y, easeT);
            tile.rot = flight.startRot + (flight.endRot - flight.startRot) * easeOutCubic(t);

            if (t < 0.2) {
              tile.scale = 1 + (t / 0.2) * 0.12;
            } else {
              tile.scale = 1.12 + (flight.endScale - 1.12) * easeInOutCubic((t - 0.2) / 0.8);
            }

            this.write(tile);
          }

          const done = landedCount >= count || elapsed > (maxFlightTime + 1200);
          if (done) {
            this.isSorting = false;
            resolve();
          }
          return !done;
        });

        this.stopSort = () => {
          stopTask();
          this.isSorting = false;
          resolve();
        };
      });
    }

    cancelSort() {
      if (this.stopSort) {
        this.stopSort();
        this.stopSort = null;
      }
      this.isSorting = false;
    }

    clear() {
      if (this.stopPop) {
        this.stopPop();
        this.stopPop = null;
      }
      this.tiles = [];
      this.spinContainer.replaceChildren();
    }
  }

  // Realistic Multi-Brand Dataset for instant testing
  const DEMO_ADS = [
    {
      id: 'demo_nike_1', ad_archive_id: 'demo_nike_1',
      page_name: 'Nike', instagram_actor: '@nike', facebook_page_url: 'https://facebook.com/nike',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1080, height: 1920 }, dimension_str: '1080x1920', aspect_ratio: '9:16', aspect_label: '9:16 Vertical (Story / Reel)',
      platforms: ['instagram', 'facebook', 'audience_network'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80',
      caption: "Engineered for unstoppable speed. Nike Air Zoom Pegasus delivers responsive cushioning. 60-day member trial.",
      hook: "Engineered for unstoppable speed — Nike Pegasus",
      primaryCategory: 'ecommerce',
      active_days: 114, duration_formatted: '114 days (3 mos, 23 days)', duration_short: '114d',
      start_date: '2025-11-01T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_nike_1'
    },
    {
      id: 'demo_nike_2', ad_archive_id: 'demo_nike_2',
      page_name: 'Nike', instagram_actor: '@nikerunning', facebook_page_url: 'https://facebook.com/nike',
      mediaType: 'carousel', format: 'Carousel',
      dimensions: { width: 1080, height: 1080 }, dimension_str: '1080x1080', aspect_ratio: '1:1', aspect_label: '1:1 Square (Feed)',
      platforms: ['instagram', 'facebook'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80',
      caption: "Find your racing fit. Pegasus, Invincible & Vaporfly tested by world champions. Swipe to compare.",
      hook: "Find your racing fit — Pegasus vs Invincible vs Vaporfly",
      primaryCategory: 'ecommerce',
      active_days: 49, duration_formatted: '49 days (1 mo, 18 days)', duration_short: '49d',
      start_date: '2026-01-05T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_nike_2'
    },
    {
      id: 'demo_adidas_1', ad_archive_id: 'demo_adidas_1',
      page_name: 'Adidas', instagram_actor: '@adidas', facebook_page_url: 'https://facebook.com/adidas',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1080, height: 1920 }, dimension_str: '1080x1920', aspect_ratio: '9:16', aspect_label: '9:16 Vertical (Story / Reel)',
      platforms: ['instagram', 'facebook', 'whatsapp'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1518002171953-a080ee817e1f?w=600&auto=format&fit=crop&q=80',
      caption: "Ultraboost Light with 30% lighter Boost material. Feel the energy return on every kilometer.",
      hook: "Ultraboost Light with 30% lighter Boost material",
      primaryCategory: 'fashion_beauty',
      active_days: 70, duration_formatted: '70 days (2 mos, 9 days)', duration_short: '70d',
      start_date: '2025-12-15T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_adidas_1'
    },
    {
      id: 'demo_adidas_2', ad_archive_id: 'demo_adidas_2',
      page_name: 'Adidas', instagram_actor: '@adidasoriginals', facebook_page_url: 'https://facebook.com/adidas',
      mediaType: 'single_post', format: 'Image',
      dimensions: { width: 1080, height: 1080 }, dimension_str: '1080x1080', aspect_ratio: '1:1', aspect_label: '1:1 Square (Feed)',
      platforms: ['instagram', 'facebook'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1587563871167-1ee9c731aefb?w=600&auto=format&fit=crop&q=80',
      caption: "Samba OG Black and White leather. The timeless streetwear staple is back in stock.",
      hook: "Samba OG Black & White leather is back in stock",
      primaryCategory: 'fashion_beauty',
      active_days: 23, duration_formatted: '23 days', duration_short: '23d',
      start_date: '2026-02-01T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_adidas_2'
    },
    {
      id: 'demo_asics_1', ad_archive_id: 'demo_asics_1',
      page_name: 'ASICS', instagram_actor: '@asics', facebook_page_url: 'https://facebook.com/asics',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1080, height: 1920 }, dimension_str: '1080x1920', aspect_ratio: '9:16', aspect_label: '9:16 Vertical (Story / Reel)',
      platforms: ['instagram', 'facebook', 'audience_network'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1539185441755-769473a23570?w=600&auto=format&fit=crop&q=80',
      caption: "Sound Mind, Sound Body. GEL-Nimbus 26 delivers supreme impact absorption on your longest runs.",
      hook: "Supreme impact absorption with GEL-Nimbus 26",
      primaryCategory: 'health_wellness',
      active_days: 131, duration_formatted: '131 days (4 mos, 9 days)', duration_short: '131d',
      start_date: '2025-10-15T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_asics_1'
    },
    {
      id: 'demo_asics_2', ad_archive_id: 'demo_asics_2',
      page_name: 'ASICS', instagram_actor: '@asicsrunning', facebook_page_url: 'https://facebook.com/asics',
      mediaType: 'single_post', format: 'Image',
      dimensions: { width: 1200, height: 628 }, dimension_str: '1200x628', aspect_ratio: '16:9', aspect_label: '16:9 Landscape',
      platforms: ['facebook', 'audience_network'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=600&auto=format&fit=crop&q=80',
      caption: "Feel the trampoline bounce underfoot. Novablast 4 gives you responsive toe-off for tempo runs.",
      hook: "Trampoline bounce underfoot with Novablast 4",
      primaryCategory: 'health_wellness',
      active_days: 36, duration_formatted: '36 days (1 mo, 5 days)', duration_short: '36d',
      start_date: '2026-01-18T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_asics_2'
    },
    {
      id: 'demo_gymshark_1', ad_archive_id: 'demo_gymshark_1',
      page_name: 'Gymshark', instagram_actor: '@gymshark', facebook_page_url: 'https://facebook.com/gymshark',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1080, height: 1920 }, dimension_str: '1080x1920', aspect_ratio: '9:16', aspect_label: '9:16 Vertical (Story / Reel)',
      platforms: ['instagram', 'facebook'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&auto=format&fit=crop&q=80',
      caption: "Adaptive seamless lifting gear designed for zero distractions under the barbell.",
      hook: "Adaptive seamless lifting gear for zero distractions",
      primaryCategory: 'fashion_beauty',
      active_days: 14, duration_formatted: '14 days', duration_short: '14d',
      start_date: '2026-02-10T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_gymshark_1'
    },
    {
      id: 'demo_ag1_1', ad_archive_id: 'demo_ag1_1',
      page_name: 'Athletic Greens (AG1)', instagram_actor: '@drinkag1', facebook_page_url: 'https://facebook.com/drinkag1',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1080, height: 1920 }, dimension_str: '1080x1920', aspect_ratio: '9:16', aspect_label: '9:16 Vertical (Story / Reel)',
      platforms: ['instagram', 'facebook', 'audience_network'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&auto=format&fit=crop&q=80',
      caption: "Why I replaced 8 different bottles with 1 daily scoop of AG1. Science-backed daily nutrition.",
      hook: "Why I replaced 8 different bottles with 1 daily scoop of AG1",
      primaryCategory: 'health_wellness',
      active_days: 206, duration_formatted: '206 days (6 mos, 23 days)', duration_short: '206d',
      start_date: '2025-08-01T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_ag1_1'
    },
    {
      id: 'CR990011223344', ad_archive_id: 'CR990011223344',
      source: 'google', channel: 'Google Ads',
      page_name: 'Shopify', instagram_actor: 'shopify.com', domain: 'shopify.com',
      facebook_page_url: 'https://adstransparency.google.com/advertiser/AR1122334455',
      mediaType: 'video', format: 'Video',
      dimensions: { width: 1280, height: 720 }, dimension_str: '1280x720', aspect_ratio: '16:9', aspect_label: '16:9 YouTube / Video',
      platforms: ['google', 'youtube'],
      thumbnailUrl: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=600&auto=format&fit=crop&q=80',
      headline: 'Start Selling Worldwide with Shopify',
      caption: 'Launch your online store with built-in checkout and marketing tools.',
      hook: 'Launch your online store with built-in checkout',
      primaryCategory: 'saas_tech',
      active_days: 92, duration_formatted: '92 days', duration_short: '92d',
      start_date: '2025-12-01T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://adstransparency.google.com/advertiser/AR1122334455/creative/CR990011223344'
    },
    {
      id: 'CR990011223345', ad_archive_id: 'CR990011223345',
      source: 'google', channel: 'Google Ads',
      page_name: 'HubSpot', instagram_actor: 'hubspot.com', domain: 'hubspot.com',
      facebook_page_url: 'https://adstransparency.google.com/advertiser/AR5566778899',
      mediaType: 'text', format: 'Text',
      dimensions: { width: 1080, height: 1080 }, dimension_str: 'Text Search', aspect_ratio: '1:1', aspect_label: 'Search Text Ad',
      platforms: ['google'],
      thumbnailUrl: '',
      headline: 'HubSpot CRM Platform — Grow Better with AI',
      caption: 'Free CRM, marketing automation, and pipeline tracking built for scaling teams.',
      hook: 'HubSpot CRM Platform — Grow Better with AI',
      primaryCategory: 'lead_gen',
      active_days: 52, duration_formatted: '52 days', duration_short: '52d',
      start_date: '2026-01-10T00:00:00.000Z', is_active: true,
      canonicalUrl: 'https://adstransparency.google.com/advertiser/AR5566778899/creative/CR990011223345'
    }
  ];

  // Dashboard Application Controller
  class AdSphereApp {
    constructor() {
      this.scheduler = new AnimationScheduler();
      if (typeof OrbitalSphere !== 'undefined') {
        this.sphere = new OrbitalSphere($('pile-anchor'), {
          coreTheme: 'emerald',
          accentColor: '#10B981',
          speed: 0.3,
          onTileClick: (ad) => this.openDetailModal(ad),
          onCoreClick: () => this.runSort()
        });
      }
      this.pile = new Pile($('fly-layer'), $('pile-anchor'), this.scheduler);
      this.items = [];
      this.filteredItems = [];
      this.isDemo = false;
      this.phase = 'idle';

      this.filters = {
        search: '',
        source: '',
        brand: '',
        ig: '',
        platform: '',
        format: '',
        dimensions: '',
        duration: '',
        datePreset: 'all',
        dateFrom: '',
        dateTo: ''
      };

      this.init();
    }

    async init() {
      this.buildCategoryCards();
      this.buildFormatCards();
      this.bindCrmEvents();
      this.bindStaticEvents();
      this.bindKeyboard();
      this.bindRuntime();

      const stored = await this.loadStoredItems();
      if (stored && stored.length > 0) {
        this.items = stored.map(a => ({ ...a, primaryCategory: classifyAdCategory(a) }));
        this.populateCrmDropdowns();
        this.applyCrmFilters();
      } else {
        this.enterDemo();
      }
    }

    buildCategoryCards() {
      const container = $('cats');
      container.innerHTML = CATEGORIES.map(cat => `
        <button class="cat" type="button" data-cat="${cat.id}" style="--c:${cat.color}; --soft:${cat.soft}" aria-label="${cat.label}: open in library">
          <span class="cat-top">
            <span class="cat-dot"></span>
            <span class="cat-name">${cat.label}</span>
            <span class="badge" data-badge="${cat.id}">0</span>
          </span>
          <span class="cat-purpose">${cat.purpose}</span>
          <span class="thumbs empty" data-thumbs="${cat.id}"></span>
        </button>
      `).join('');
    }

    buildFormatCards() {
      const container = $('formats');
      container.innerHTML = FORMATS.map(fmt => `
        <button class="fmt" type="button" data-fmt="${fmt.id}" aria-label="${fmt.label}: open in library">
          <span class="fmt-icon" aria-hidden="true">${fmt.icon}</span>
          <span class="fmt-body">
            <span class="fmt-name">${fmt.label}</span>
            <span class="fmt-count" data-fmt-count="${fmt.id}">0</span>
          </span>
          <span class="thumbs" data-fmt-thumbs="${fmt.id}"></span>
        </button>
      `).join('');
    }

    // Populate Brand & Instagram Account Dropdowns with live counts
    populateCrmDropdowns() {
      const brandCounts = new Map();
      this.items.forEach(a => {
        const b = a.page_name || 'Unknown Brand';
        brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
      });

      const brandEl = $('crm-brand');
      brandEl.innerHTML = `<option value="">All Brands (${this.items.length})</option>`;
      Array.from(brandCounts.keys()).sort().forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = `${b} (${brandCounts.get(b)})`;
        if (b === this.filters.brand) opt.selected = true;
        brandEl.appendChild(opt);
      });

      const igCounts = new Map();
      this.items.forEach(a => {
        if (a.instagram_actor) {
          igCounts.set(a.instagram_actor, (igCounts.get(a.instagram_actor) || 0) + 1);
        }
      });
      const igEl = $('crm-ig');
      igEl.innerHTML = '<option value="">All Instagram Accounts</option>';
      Array.from(igCounts.keys()).sort().forEach(ig => {
        const opt = document.createElement('option');
        opt.value = ig;
        opt.textContent = `${ig} (${igCounts.get(ig)})`;
        if (ig === this.filters.ig) opt.selected = true;
        igEl.appendChild(opt);
      });
    }

    // True Date Interval Overlap Logic
    isAdActiveInDateRange(ad, rangeStart, rangeEnd) {
      if (!rangeStart && !rangeEnd) return true;

      let startMs = Date.parse(ad.start_date || ad.captured_at);
      if (!startMs || isNaN(startMs)) return true;

      let endMs = ad.end_date ? Date.parse(ad.end_date) : null;
      if (!endMs || isNaN(endMs) || ad.is_active) {
        endMs = Date.now();
      }

      const fStartMs = rangeStart ? Date.parse(rangeStart) : 0;
      const fEndMs = rangeEnd ? (Date.parse(rangeEnd) + 86400000 - 1) : Infinity;

      return Math.max(startMs, fStartMs) <= Math.min(endMs, fEndMs);
    }

    resolveDatePreset(preset) {
      const now = new Date();
      const currentYear = now.getFullYear();

      if (preset === 'last_7d') {
        const d = new Date(now.getTime() - (7 * 86400000));
        return { start: d.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
      }
      if (preset === 'last_30d') {
        const d = new Date(now.getTime() - (30 * 86400000));
        return { start: d.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
      }
      if (preset === 'last_60d') {
        const d = new Date(now.getTime() - (60 * 86400000));
        return { start: d.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
      }
      if (preset === 'last_90d') {
        const d = new Date(now.getTime() - (90 * 86400000));
        return { start: d.toISOString().slice(0, 10), end: now.toISOString().slice(0, 10) };
      }

      const months = {
        month_jan: 0, month_feb: 1, month_mar: 2, month_apr: 3,
        month_may: 4, month_jun: 5, month_jul: 6, month_aug: 7,
        month_sep: 8, month_oct: 9, month_nov: 10, month_dec: 11
      };

      if (months[preset] !== undefined) {
        const mIdx = months[preset];
        const year = (mIdx > now.getMonth()) ? currentYear - 1 : currentYear;
        const s = new Date(year, mIdx, 1);
        const e = new Date(year, mIdx + 1, 0);
        return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
      }

      if (preset === 'year_2026') return { start: '2026-01-01', end: '2026-12-31' };
      if (preset === 'year_2025') return { start: '2025-01-01', end: '2025-12-31' };

      return { start: '', end: '' };
    }

    // Apply CRM Filters
    applyCrmFilters() {
      this.filters.search = $('crm-search').value.trim().toLowerCase();
      this.filters.source = $('crm-source') ? $('crm-source').value : '';
      this.filters.brand = $('crm-brand').value;
      this.filters.ig = $('crm-ig').value;
      this.filters.platform = $('crm-platform').value;
      this.filters.format = $('crm-format').value;
      this.filters.dimensions = $('crm-dimensions').value;
      this.filters.duration = $('crm-duration').value;
      this.filters.datePreset = $('crm-date-preset').value;
      this.filters.dateFrom = $('crm-date-from').value;
      this.filters.dateTo = $('crm-date-to').value;

      let fStart = '';
      let fEnd = '';
      if (this.filters.datePreset === 'custom') {
        fStart = this.filters.dateFrom;
        fEnd = this.filters.dateTo;
      } else if (this.filters.datePreset !== 'all') {
        const resolved = this.resolveDatePreset(this.filters.datePreset);
        fStart = resolved.start;
        fEnd = resolved.end;
      }

      this.filteredItems = this.items.filter(item => {
        const adSource = item.source || 'meta';
        if (this.filters.source && adSource !== this.filters.source) return false;

        if (this.filters.search) {
          const text = `${item.page_name} ${item.headline} ${item.caption} ${item.body || ''} ${item.hook} ${item.id} ${item.instagram_actor} ${item.domain || ''}`.toLowerCase();
          if (!text.includes(this.filters.search)) return false;
        }

        if (this.filters.brand && item.page_name !== this.filters.brand) return false;
        if (this.filters.ig && item.instagram_actor !== this.filters.ig) return false;

        if (this.filters.platform) {
          const plats = item.platforms || [];
          if (this.filters.platform === 'multi') {
            if (plats.length < 2) return false;
          } else if (!plats.includes(this.filters.platform)) {
            return false;
          }
        }

        if (this.filters.format) {
          if (this.filters.format === 'DCO') {
            if (!item.has_multiple_versions && item.format !== 'DCO') return false;
          } else if (item.format !== this.filters.format) {
            return false;
          }
        }

        if (this.filters.dimensions) {
          if (item.aspect_ratio !== this.filters.dimensions) return false;
        }

        const days = item.active_days || 1;
        if (this.filters.duration === 'testing' && days > 7) return false;
        if (this.filters.duration === 'validating' && (days <= 7 || days > 30)) return false;
        if (this.filters.duration === 'winning' && days < 30) return false;
        if (this.filters.duration === 'scaled' && days < 60) return false;
        if (this.filters.duration === 'evergreen' && days < 90) return false;
        if (this.filters.duration === '6months' && days < 180) return false;
        if (this.filters.duration === '1year' && days < 365) return false;

        if (fStart || fEnd) {
          if (!this.isAdActiveInDateRange(item, fStart, fEnd)) return false;
        }

        return true;
      });

      this.renderFilteredState();
      this.renderPills();
    }

    renderPills() {
      const pills = [];
      if (this.filters.source) pills.push({ key: 'source', label: `Channel: ${this.filters.source === 'google' ? 'Google Ads' : 'Meta Ads'}` });
      if (this.filters.brand) pills.push({ key: 'brand', label: `Brand: ${this.filters.brand}` });
      if (this.filters.ig) pills.push({ key: 'ig', label: `IG: ${this.filters.ig}` });
      if (this.filters.platform) pills.push({ key: 'platform', label: `Platform: ${this.filters.platform}` });
      if (this.filters.format) pills.push({ key: 'format', label: `Format: ${this.filters.format}` });
      if (this.filters.dimensions) pills.push({ key: 'dimensions', label: `Ratio: ${this.filters.dimensions}` });
      if (this.filters.duration) pills.push({ key: 'duration', label: `Duration: ${this.filters.duration}` });
      if (this.filters.datePreset !== 'all') {
        const txt = $('crm-date-preset').options[$('crm-date-preset').selectedIndex]?.textContent || this.filters.datePreset;
        pills.push({ key: 'datePreset', label: txt });
      }
      if (this.filters.search) pills.push({ key: 'search', label: `"${this.filters.search}"` });

      const bar = $('crm-pills-bar');
      const list = $('crm-pills-list');

      if (pills.length === 0) {
        bar.style.display = 'none';
        list.innerHTML = '';
        return;
      }

      bar.style.display = 'flex';
      list.innerHTML = pills.map(p => `
        <span class="sphere-chip">
          <span>${p.label}</span>
          <span class="sphere-chip-remove" data-del="${p.key}">✕</span>
        </span>
      `).join('');

      list.querySelectorAll('[data-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.del;
          if (k === 'source' && $('crm-source')) $('crm-source').value = '';
          if (k === 'brand') $('crm-brand').value = '';
          if (k === 'ig') $('crm-ig').value = '';
          if (k === 'platform') $('crm-platform').value = '';
          if (k === 'format') $('crm-format').value = '';
          if (k === 'dimensions') $('crm-dimensions').value = '';
          if (k === 'duration') $('crm-duration').value = '';
          if (k === 'datePreset') {
            $('crm-date-preset').value = 'all';
            $('crm-custom-date').style.display = 'none';
          }
          if (k === 'search') $('crm-search').value = '';
          this.applyCrmFilters();
        });
      });
    }

    renderFilteredState() {
      this.updateStats();
      this.renderCategoryThumbnails();
      this.renderFormatThumbnails();
      this.renderReviewSection();
      if ($('done-summary')) $('done-summary').hidden = true;
      if ($('status-line')) $('status-line').textContent = '';

      if (this.filteredItems.length === 0) {
        $('pile-empty').hidden = false;
        $('pile-empty').innerHTML = `
          <div style="text-align: center; padding: 24px;">
            <p style="font-size: 15px; font-weight: 500; margin-bottom: 6px;">No ads match current filters</p>
            <p style="font-size: 12px; color: #a9a79d; margin-bottom: 12px;">Try clearing filters or capturing ads from Meta or Google Ads Transparency.</p>
            <button class="btn btn-sm" id="empty-clear-btn">Clear All Filters</button>
          </div>
        `;
        $('empty-clear-btn')?.addEventListener('click', () => {
          $('crm-clear-btn').click();
        });
        if (this.sphere) this.sphere.clear();
        this.pile.clear();
      } else {
        $('pile-empty').hidden = true;
        if (this.sphere) {
          this.sphere.measure();
          this.sphere.setAds(this.filteredItems);
          this.sphere.startSpin();
        } else {
          this.pile.setItems(this.filteredItems, { pop: true });
        }
        this.phase = 'spinning';
      }
    }

    bindCrmEvents() {
      $('crm-search').addEventListener('input', () => this.applyCrmFilters());
      if ($('crm-source')) $('crm-source').addEventListener('change', () => this.applyCrmFilters());
      $('crm-brand').addEventListener('change', () => this.applyCrmFilters());
      $('crm-ig').addEventListener('change', () => this.applyCrmFilters());
      $('crm-platform').addEventListener('change', () => this.applyCrmFilters());
      $('crm-format').addEventListener('change', () => this.applyCrmFilters());
      $('crm-dimensions').addEventListener('change', () => this.applyCrmFilters());
      $('crm-duration').addEventListener('change', () => this.applyCrmFilters());

      $('crm-date-preset').addEventListener('change', () => {
        if ($('crm-date-preset').value === 'custom') {
          $('crm-custom-date').style.display = 'inline-flex';
        } else {
          $('crm-custom-date').style.display = 'none';
        }
        this.applyCrmFilters();
      });
      $('crm-date-from').addEventListener('change', () => this.applyCrmFilters());
      $('crm-date-to').addEventListener('change', () => this.applyCrmFilters());

      $('crm-clear-btn').addEventListener('click', () => {
        $('crm-search').value = '';
        if ($('crm-source')) $('crm-source').value = '';
        $('crm-brand').value = '';
        $('crm-ig').value = '';
        $('crm-platform').value = '';
        $('crm-format').value = '';
        $('crm-dimensions').value = '';
        $('crm-duration').value = '';
        $('crm-date-preset').value = 'all';
        $('crm-custom-date').style.display = 'none';
        $('crm-date-from').value = '';
        $('crm-date-to').value = '';
        this.applyCrmFilters();
      });

      // Header Reset Button
      $('hdr-reset-btn').addEventListener('click', () => {
        $('reset-count').textContent = `${this.items.length} ads`;
        $('reset-dialog').showModal();
      });

      // Detail Modal Close
      $('detail-close-btn').addEventListener('click', () => {
        $('detail-modal').style.display = 'none';
      });
      $('detail-modal').addEventListener('click', (e) => {
        if (e.target === $('detail-modal')) $('detail-modal').style.display = 'none';
      });
    }

    bindStaticEvents() {
      $('sort-btn').addEventListener('click', () => this.runSort());
      $('replay-btn').addEventListener('click', () => this.replay());

      $('demo-btn').addEventListener('click', () => {
        if (this.isDemo) {
          this.loadStoredItems().then(items => {
            this.items = items || [];
            this.isDemo = false;
            this.populateCrmDropdowns();
            this.applyCrmFilters();
            this.toast('Switched to local collected ads');
          });
        } else {
          this.enterDemo();
          this.toast('Loaded sample multi-brand dataset');
        }
      });

      $('export-btn').addEventListener('click', () => this.exportExcel());

      $('help-link').addEventListener('click', () => { $('help').hidden = false; });
      $('help').addEventListener('click', (e) => {
        if (e.target === $('help') || e.target.closest('button')) $('help').hidden = true;
      });

      // Reset confirmation
      const resetBtn = document.querySelector('[data-action="reset"]');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          $('reset-count').textContent = `${this.items.length} ads`;
          $('reset-dialog').showModal();
        });
      }
      $('reset-cancel').addEventListener('click', () => $('reset-dialog').close());
      $('reset-input').addEventListener('input', (e) => {
        $('reset-confirm').disabled = e.target.value.trim().toUpperCase() !== 'RESET';
      });
      $('reset-confirm').addEventListener('click', () => this.resetLibrary());
      $('reset-backup').addEventListener('click', () => this.exportExcel());

      $('cats').addEventListener('click', (e) => {
        const catBtn = e.target.closest('.cat');
        if (catBtn) {
          this.openLibrary({ category: catBtn.dataset.cat });
        }
      });

      $('formats').addEventListener('click', (e) => {
        const fmtBtn = e.target.closest('.fmt');
        if (fmtBtn) {
          this.openLibrary({ format: fmtBtn.dataset.fmt });
        }
      });
    }

    bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;

        if (e.code === 'Space') {
          e.preventDefault();
          this.runSort();
        } else if (e.key === 'r' || e.key === 'R') {
          this.replay();
        } else if (e.key === 'l' || e.key === 'L') {
          this.openLibrary();
        } else if (e.key === '?') {
          $('help').hidden = !$('help').hidden;
        } else if (e.key === 'Escape') {
          $('help').hidden = true;
          this.closeLibrary();
          $('detail-modal').style.display = 'none';
        }
      });
    }

    bindRuntime() {
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.addListener((msg) => {
          if (msg.type === 'ss:library-updated') {
            if (msg.total === 0) {
              this.isDemo = false;
              this.items = [];
              this.populateCrmDropdowns();
              this.applyCrmFilters();
            } else {
              this.isDemo = false;
              this.loadStoredItems().then(items => {
                this.items = (items || []).map(a => ({ ...a, primaryCategory: classifyAdCategory(a) }));
                this.populateCrmDropdowns();
                this.applyCrmFilters();
              });
            }
          }
          if (msg.type === 'ss:reset-session') {
            this.isDemo = false;
            this.items = [];
            this.populateCrmDropdowns();
            this.applyCrmFilters();
          }
        });
      }
    }

    async loadStoredItems() {
      return new Promise((resolve) => {
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          chrome.storage.local.get(['ad_library_items'], (res) => {
            const map = res.ad_library_items || {};
            resolve(Object.values(map));
          });
        } else {
          resolve([]);
        }
      });
    }

    enterDemo() {
      this.isDemo = true;
      this.items = [...DEMO_ADS];
      this.populateCrmDropdowns();
      this.applyCrmFilters();
    }

    updateStats() {
      const activeList = this.filteredItems;
      const total = activeList.length;
      const videos = activeList.filter(i => i.mediaType === 'video').length;
      const carousels = activeList.filter(i => i.mediaType === 'carousel').length;
      const singlePosts = activeList.filter(i => i.mediaType === 'single_post').length;
      const winning = activeList.filter(i => (i.active_days || 0) >= 30).length;
      const review = activeList.filter(i => i.primaryCategory === 'keep_reference' || !i.primaryCategory).length;

      $('stat-total').textContent = total;
      $('stat-reel').textContent = videos;
      $('stat-carousel').textContent = carousels;
      $('stat-single_post').textContent = singlePosts;
      $('stat-winning').textContent = winning;
      $('stat-review').textContent = review;

      CATEGORIES.forEach(cat => {
        const count = activeList.filter(i => i.primaryCategory === cat.id).length;
        const badge = document.querySelector(`[data-badge="${cat.id}"]`);
        if (badge) badge.textContent = count;
      });

      FORMATS.forEach(fmt => {
        const count = activeList.filter(i => i.mediaType === fmt.id).length;
        const el = document.querySelector(`[data-fmt-count="${fmt.id}"]`);
        if (el) el.textContent = count;
      });
    }

    renderCategoryThumbnails() {
      CATEGORIES.forEach(cat => {
        const matching = this.filteredItems.filter(i => i.primaryCategory === cat.id && i.thumbnailUrl);
        const thumbsEl = document.querySelector(`[data-thumbs="${cat.id}"]`);
        if (!thumbsEl) return;

        if (matching.length === 0) {
          thumbsEl.classList.add('empty');
          thumbsEl.innerHTML = '';
        } else {
          thumbsEl.classList.remove('empty');
          const previews = matching.slice(0, 4).map(item => `
            <img src="${item.thumbnailUrl}" alt="${item.page_name || 'Ad'}" loading="lazy">
          `).join('');
          thumbsEl.innerHTML = previews + (matching.length > 4 ? `<span class="more">+${matching.length - 4}</span>` : '');
        }
      });
    }

    renderFormatThumbnails() {
      FORMATS.forEach(fmt => {
        const matching = this.filteredItems.filter(i => i.mediaType === fmt.id && i.thumbnailUrl);
        const thumbsEl = document.querySelector(`[data-fmt-thumbs="${fmt.id}"]`);
        if (!thumbsEl) return;

        thumbsEl.innerHTML = matching.slice(0, 3).map(item => `
          <img src="${item.thumbnailUrl}" alt="${item.page_name || 'Ad'}" loading="lazy">
        `).join('');
      });
    }

    renderReviewSection() {
      const reviewItems = this.filteredItems.filter(i => i.primaryCategory === 'keep_reference' || !i.primaryCategory);
      $('review-count').textContent = reviewItems.length;

      const listEl = $('review-list');
      if (reviewItems.length === 0) {
        listEl.innerHTML = `<div style="color: #a9a79d; font-size: 12px; padding: 12px 0;">All ads in view are organized into strategic categories.</div>`;
      } else {
        listEl.innerHTML = reviewItems.slice(0, 4).map(item => `
          <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; cursor: pointer;" data-ad-id="${item.id}">
            <img src="${item.thumbnailUrl || '../icons/icon-32.png'}" style="width: 36px; height: 36px; border-radius: 6px; object-fit: cover;">
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 600; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.page_name || 'Advertiser'}</div>
              <div style="font-size: 11px; color: #a9a79d;">${item.format} • ${item.duration_short || `${item.active_days || 1}d`}</div>
            </div>
          </div>
        `).join('');

        listEl.querySelectorAll('[data-ad-id]').forEach(el => {
          el.addEventListener('click', () => {
            const ad = this.filteredItems.find(i => i.id === el.dataset.adId);
            if (ad) this.openDetailModal(ad);
          });
        });
      }
    }

    // Flying Sort Animation from 3D Sphere directly into category cards
    async runSort() {
      if (this.phase === 'sorting' || this.filteredItems.length === 0) return;
      this.phase = 'sorting';

      const sortBtn = $('sort-btn');
      sortBtn.disabled = true;
      $('status-line').textContent = 'Sorting ads into strategic categories…';

      const getTargetPoint = (ad) => {
        const catId = ad?.primaryCategory || 'keep_reference';
        const card = document.querySelector(`.cat[data-cat="${catId}"]`);
        if (card) {
          const rect = card.getBoundingClientRect();
          return {
            x: rect.left + rect.width * (0.3 + Math.random() * 0.4),
            y: rect.top + rect.height * (0.3 + Math.random() * 0.4)
          };
        }
        return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      };

      const bumpCategory = (ad) => {
        const catId = ad?.primaryCategory || 'keep_reference';
        const badge = document.querySelector(`[data-badge="${catId}"]`);
        if (badge) {
          badge.classList.remove('bump');
          void badge.offsetWidth;
          badge.classList.add('bump');
        }
      };

      if (this.sphere && this.sphere.tiles.length > 0) {
        await this.sphere.flyToSort(getTargetPoint, {
          onLand: (ad) => bumpCategory(ad),
          onProgress: (current, total) => {
            $('status-line').textContent = `Sorted ${current} of ${total} orbital ads…`;
          }
        });
      } else {
        const getTargetBounds = (catId) => {
          const card = document.querySelector(`.cat[data-cat="${catId}"]`);
          if (card) {
            const rect = card.getBoundingClientRect();
            return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
          }
          return { x: window.innerWidth / 2, y: window.innerHeight / 2, width: 40, height: 40 };
        };
        await this.pile.sort(getTargetBounds, {
          onLand: (catId) => bumpCategory({ primaryCategory: catId }),
          onProgress: (current, total) => {
            $('status-line').textContent = `Sorted ${current} of ${total} ads…`;
          }
        });
      }

      this.phase = 'sorted';
      sortBtn.disabled = false;
      $('status-line').textContent = 'All ads neatly organized.';
      $('done-summary').hidden = false;
      $('done-summary').innerHTML = `
        <div style="text-align: center; padding: 20px; position: relative; z-index: 200;">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 6px;">Library Organized</h3>
          <p style="font-size: 12px; color: #a9a79d; margin-bottom: 12px;">All ${this.filteredItems.length} ads in view sorted into angles and formats.</p>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button class="btn btn-primary" id="done-open-lib">Open Library Sheet</button>
            <button class="btn" id="done-replay-sphere">↻ Spin Sphere Again</button>
          </div>
        </div>
      `;
      $('done-open-lib')?.addEventListener('click', () => this.openLibrary());
      $('done-replay-sphere')?.addEventListener('click', () => this.replay());

      this.renderCategoryThumbnails();
      this.renderFormatThumbnails();
    }

    replay() {
      this.phase = 'spinning';
      $('done-summary').hidden = true;
      $('status-line').textContent = '';
      if (this.sphere) {
        this.sphere.setAds(this.filteredItems);
        this.sphere.startSpin();
      } else {
        this.pile.setItems(this.filteredItems, { pop: true });
      }
    }

    // Open Detailed Ad Modal
    openDetailModal(ad) {
      $('detail-brand').textContent = ad.page_name || 'Advertiser';
      $('detail-ad-id').textContent = `Library ID: ${ad.id || ad.ad_archive_id}`;
      $('detail-avatar').src = ad.page_avatar || '../icons/icon-48.png';
      $('detail-ig-account').textContent = ad.instagram_actor || '';

      const mediaBox = $('detail-media-box');
      const hasCards = ad.cards && ad.cards.length > 1;

      if (ad.format === 'Video' && (ad.videoUrl || (ad.videos && ad.videos[0]))) {
        const v = ad.videoUrl || ad.videos[0].url;
        mediaBox.innerHTML = `<video src="${v}" poster="${ad.thumbnailUrl || ''}" controls autoplay muted playsinline style="max-width:100%; max-height:360px; border-radius:10px;"></video>`;
      } else if (hasCards) {
        let currentCardIdx = 0;
        const renderCarousel = () => {
          const cardItem = ad.cards[currentCardIdx];
          const cardImg = cardItem.image_url || cardItem.original_image_url || ad.thumbnailUrl;
          mediaBox.innerHTML = `
            <div style="position: relative; width: 100%; display: flex; flex-direction: column; align-items: center; padding: 10px;">
              <div style="position: relative; max-width: 100%; max-height: 360px; border-radius: 10px; overflow: hidden;">
                <img src="${cardImg}" style="max-width: 100%; max-height: 360px; object-fit: contain; border-radius: 10px;">
                <span style="position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.75); color: #fff; font-size: 11px; padding: 2px 7px; border-radius: 4px;">
                  Card ${currentCardIdx + 1} of ${ad.cards.length}
                </span>
              </div>
              ${cardItem.title ? `<div style="font-size: 13px; font-weight: 600; margin-top: 8px; color: #fdfcf9;">${cardItem.title}</div>` : ''}
              <div style="display: flex; gap: 8px; margin-top: 8px;">
                <button class="btn btn-sm" id="sphere-prev-card" ${currentCardIdx === 0 ? 'disabled' : ''}>◀ Prev Card</button>
                <button class="btn btn-sm" id="sphere-next-card" ${currentCardIdx >= ad.cards.length - 1 ? 'disabled' : ''}>Next Card ▶</button>
              </div>
            </div>
          `;

          const cImg = mediaBox.querySelector('img');
          if (cImg) cImg.addEventListener('error', () => { cImg.src = '../icons/icon-48.png'; }, { once: true });

          const pBtn = document.getElementById('sphere-prev-card');
          const nBtn = document.getElementById('sphere-next-card');
          if (pBtn) pBtn.onclick = () => { if (currentCardIdx > 0) { currentCardIdx--; renderCarousel(); } };
          if (nBtn) nBtn.onclick = () => { if (currentCardIdx < ad.cards.length - 1) { currentCardIdx++; renderCarousel(); } };
        };
        renderCarousel();
      } else if (ad.thumbnailUrl || ad.preview_url) {
        mediaBox.innerHTML = `<img src="${ad.thumbnailUrl || ad.preview_url}" style="max-width:100%; max-height:360px; object-fit:contain; border-radius:10px;">`;
        const mImg = mediaBox.querySelector('img');
        if (mImg) mImg.addEventListener('error', () => { mImg.src = '../icons/icon-48.png'; }, { once: true });
      } else {
        mediaBox.innerHTML = `<div style="padding: 28px; text-align: center; color: #e2e8f0;">
          <div style="font-size: 11px; color: #38bdf8; font-weight: 700; text-transform: uppercase; margin-bottom: 6px;">${ad.source === 'google' ? 'Google Text / Search Ad' : 'Text Creative'}</div>
          <div style="font-weight: 600; margin-bottom: 6px;">${ad.headline || ad.hook || ad.page_name || ''}</div>
          <div style="font-size: 12px; color: #a9a79d;">${ad.body || ad.caption || ad.domain || 'No visual asset available'}</div>
        </div>`;
      }

      $('detail-dimensions').textContent = ad.dimension_str || '1080 x 1080';
      $('detail-aspect').textContent = ad.aspect_label || ad.aspect_ratio || '1:1 Square';
      $('detail-duration').textContent = ad.duration_formatted || `${ad.active_days || 1}d`;
      $('detail-format').textContent = `${ad.format}${ad.has_multiple_versions ? ` (${ad.version_count} Versions)` : ''}`;

      $('detail-platforms').innerHTML = (ad.platforms || ['facebook', 'instagram']).map(p => `
        <span style="background:#191a16; border:1px solid #3d3e38; padding:3px 8px; border-radius:6px; font-size:11px;">${p.toUpperCase()}</span>
      `).join('');

      $('detail-headline').textContent = ad.headline || ad.hook || 'No Headline';
      $('detail-copy').textContent = ad.caption || ad.body || 'No copy extracted';

      const copyHeadlineBtn = $('detail-copy-headline-btn');
      if (copyHeadlineBtn) {
        copyHeadlineBtn.onclick = () => {
          navigator.clipboard.writeText($('detail-headline').textContent).then(() => {
            copyHeadlineBtn.textContent = '✓ Copied!';
            setTimeout(() => { copyHeadlineBtn.textContent = '📋 Copy'; }, 2000);
          });
        };
      }

      const copyTextBtn = $('detail-copy-text-btn');
      if (copyTextBtn) {
        copyTextBtn.onclick = () => {
          navigator.clipboard.writeText($('detail-copy').textContent).then(() => {
            copyTextBtn.textContent = '✓ Copied!';
            setTimeout(() => { copyTextBtn.textContent = '📋 Copy'; }, 2000);
          });
        };
      }

      if (ad.destinationUrl || ad.link_url) {
        $('detail-landing-btn').href = ad.destinationUrl || ad.link_url;
        $('detail-landing-btn').style.display = 'block';
      } else {
        $('detail-landing-btn').style.display = 'none';
      }

      $('detail-meta-btn').href = ad.canonicalUrl || `https://www.facebook.com/ads/library/?id=${ad.id}`;
      $('detail-meta-btn').textContent = ad.source === 'google' ? 'View in Google Ads Transparency ↗' : 'View in Meta Ad Library ↗';

      $('detail-modal').style.display = 'flex';
    }

    // Slide-over Library Drawer
    openLibrary(initialFilter = {}) {
      const overlay = $('library');
      overlay.hidden = false;
      document.body.style.overflow = 'hidden';

      let currentQuery = initialFilter.q || '';
      let currentCat = initialFilter.category || 'all';
      let currentFmt = initialFilter.format || 'all';

      const render = () => {
        let filtered = this.filteredItems.filter(item => {
          if (currentCat !== 'all' && item.primaryCategory !== currentCat) return false;
          if (currentFmt !== 'all' && item.mediaType !== currentFmt) return false;
          if (currentQuery) {
            const q = currentQuery.toLowerCase();
            const text = `${item.page_name} ${item.caption} ${item.hook} ${item.id} ${item.instagram_actor}`.toLowerCase();
            if (!text.includes(q)) return false;
          }
          return true;
        });

        overlay.innerHTML = `
          <div class="sheet">
            <div class="sheet-head">
              <div class="sheet-title">
                <h2 id="lib-title">Your Meta Ad Library <span style="font-size: 14px; font-weight: 400; color: #a9a79d;">(${filtered.length} ads in view)</span></h2>
                <button class="btn" type="button" id="lib-close-btn">Close <kbd>Esc</kbd></button>
              </div>
              <div class="filters" role="search">
                <label class="search">
                  <input id="lib-q" type="search" placeholder="Search brands, captions, hooks, or IDs…" value="${currentQuery}">
                </label>
                <label>
                  <select id="lib-cat-filter">
                    <option value="all"${currentCat === 'all' ? ' selected' : ''}>All Categories</option>
                    ${CATEGORIES.map(c => `<option value="${c.id}"${currentCat === c.id ? ' selected' : ''}>${c.label}</option>`).join('')}
                  </select>
                </label>
                <label>
                  <select id="lib-fmt-filter">
                    <option value="all"${currentFmt === 'all' ? ' selected' : ''}>All Formats</option>
                    ${FORMATS.map(f => `<option value="${f.id}"${currentFmt === f.id ? ' selected' : ''}>${f.label}</option>`).join('')}
                  </select>
                </label>
              </div>
            </div>

            <div class="sheet-body" style="padding: 24px; overflow-y: auto; max-height: calc(88vh - 120px);">
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;">
                ${filtered.map(ad => `
                  <div class="ad-card" style="background: #23241f; border: 1px solid #3d3e38; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px; cursor: pointer;" data-open-detail="${ad.id}">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <img src="${ad.page_avatar || '../icons/icon-32.png'}" style="width: 28px; height: 28px; border-radius: 50%; object-fit: cover;">
                        <div>
                          <span style="font-weight: 600; font-size: 13px; color: #f1efe8; display: block;">${ad.page_name || 'Advertiser'}</span>
                          <span style="font-size: 11px; color: #a9a79d;">${ad.instagram_actor || ''}</span>
                        </div>
                      </div>
                      <span style="font-size: 11px; padding: 2px 6px; border-radius: 6px; background: ${(ad.active_days || 0) >= 30 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.08)'}; color: ${(ad.active_days || 0) >= 30 ? '#fca5a5' : '#c9c6bb'};">
                        ${(ad.active_days || 0) >= 30 ? '🔥 ' : ''}${ad.duration_short || `${ad.active_days || 1}d`}
                      </span>
                    </div>

                    ${ad.thumbnailUrl ? `
                      <div style="border-radius: 10px; overflow: hidden; background: #141512; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; position: relative;">
                        <img src="${ad.thumbnailUrl}" style="width: 100%; height: 100%; object-fit: cover;">
                        <span style="position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.7); color: #fff; font-size: 11px; padding: 2px 6px; border-radius: 4px;">
                          ${ad.format || 'Image'} • ${ad.aspect_ratio || '1:1'}
                        </span>
                      </div>
                    ` : ''}

                    <p style="font-size: 12px; line-height: 1.45; color: #d4d2c9; max-height: 60px; overflow: hidden; text-overflow: ellipsis; margin: 0;">
                      <span style="font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 4px; background: ${ad.source === 'google' ? '#0284c7' : '#059669'}; color: #fff; margin-right: 5px;">${ad.source === 'google' ? 'Google' : 'Meta'}</span>
                      ${ad.headline || ad.caption || ad.body || 'No copy extracted'}
                    </p>

                    <div style="margin-top: auto; display: flex; gap: 6px;" class="card-footer-actions">
                      <a href="${ad.canonicalUrl}" target="_blank" class="btn btn-sm" style="flex: 1; text-align: center; text-decoration: none; font-size: 11px;">
                        ${ad.source === 'google' ? 'Google Transparency ↗' : 'Meta Library ↗'}
                      </a>
                      <select class="btn btn-sm" data-change-cat="${ad.id}" style="font-size: 11px; padding: 4px 6px;">
                        ${CATEGORIES.map(c => `<option value="${c.id}"${ad.primaryCategory === c.id ? ' selected' : ''}>${c.label}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        `;

        overlay.querySelectorAll('.card-footer-actions').forEach(row => {
          row.addEventListener('click', (e) => e.stopPropagation());
        });
        overlay.querySelectorAll('img').forEach(img => {
          img.addEventListener('error', () => {
            img.src = '../icons/icon-32.png';
          }, { once: true });
        });

        $('lib-close-btn')?.addEventListener('click', () => this.closeLibrary());
        $('lib-q')?.addEventListener('input', (e) => {
          currentQuery = e.target.value;
          render();
        });
        $('lib-cat-filter')?.addEventListener('change', (e) => {
          currentCat = e.target.value;
          render();
        });
        $('lib-fmt-filter')?.addEventListener('change', (e) => {
          currentFmt = e.target.value;
          render();
        });

        overlay.querySelectorAll('[data-open-detail]').forEach(card => {
          card.addEventListener('click', () => {
            const ad = this.filteredItems.find(i => i.id === card.dataset.openDetail);
            if (ad) this.openDetailModal(ad);
          });
        });

        overlay.querySelectorAll('[data-change-cat]').forEach(select => {
          select.addEventListener('change', (e) => {
            const adId = select.dataset.changeCat;
            const newCat = e.target.value;
            const ad = this.items.find(i => i.id === adId);
            if (ad) {
              ad.primaryCategory = newCat;
              this.saveItems();
              this.applyCrmFilters();
              this.toast(`Moved to ${CATEGORIES.find(c => c.id === newCat)?.label}`);
            }
          });
        });
      };

      render();
    }

    closeLibrary() {
      const overlay = $('library');
      if (overlay) {
        overlay.hidden = true;
        overlay.innerHTML = '';
      }
      document.body.style.overflow = '';
    }

    saveItems() {
      if (this.isDemo) return;
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const map = {};
        this.items.forEach(i => { map[i.id] = i; });
        chrome.storage.local.set({ ad_library_items: map });
      }
    }

    resetLibrary() {
      $('reset-dialog').close();
      this.items = [];
      this.filteredItems = [];
      if (this.sphere) this.sphere.clear();
      this.pile.clear();
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.remove(['ad_library_items']);
      }
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: 'ss:clear' });
      }
      this.populateCrmDropdowns();
      this.applyCrmFilters();
      this.toast('Session reset successfully');
    }

    toast(msg) {
      const el = $('toast');
      el.textContent = msg;
      el.classList.add('is-on');
      setTimeout(() => el.classList.remove('is-on'), 3000);
    }

    // Comprehensive Multi-Sheet Excel Exporter
    exportExcel() {
      if (!window.XLSX) {
        this.toast('Excel library loading… please try again');
        return;
      }

      $('export-status').textContent = 'Preparing workbook…';
      const wb = XLSX.utils.book_new();

      const exportList = this.filteredItems.length > 0 ? this.filteredItems : this.items;

      // Sheet 1: Overview Summary
      const overviewRows = [
        ['AdSphere — Meta Ads CRM Intelligence Summary', ''],
        ['Generated At', new Date().toLocaleString()],
        ['Active Brand Filter', this.filters.brand || 'All Brands'],
        ['Total Ads in View', exportList.length],
        ['Videos & Reels', exportList.filter(i => i.mediaType === 'video').length],
        ['Carousels', exportList.filter(i => i.mediaType === 'carousel').length],
        ['Single Images', exportList.filter(i => i.mediaType === 'single_post').length],
        ['Winning Ads (30d+)', exportList.filter(i => (i.active_days || 0) >= 30).length],
        ['', ''],
        ['Category Breakdown', 'Ad Count']
      ];
      CATEGORIES.forEach(c => {
        const count = exportList.filter(i => i.primaryCategory === c.id).length;
        overviewRows.push([c.label, count]);
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(overviewRows), 'Overview');

      // Sheet 2: All Filtered Ads (With full CRM columns + Channel)
      const allRows = exportList.map(i => ({
        'Archive / Creative ID': i.id || i.ad_archive_id,
        'Channel': i.channel || (i.source === 'google' ? 'Google Ads' : 'Meta Ads'),
        'Advertiser / Brand': i.page_name,
        'IG Handle / Domain': i.instagram_actor || i.domain || '',
        'Advertiser URL': i.facebook_page_url || i.advertiser_url || (i.page_id ? `https://facebook.com/${i.page_id}` : ''),
        'Format': i.format || i.mediaType,
        'Dimensions (W x H)': i.dimension_str || (i.dimensions ? `${i.dimensions.width}x${i.dimensions.height}` : '1080x1080'),
        'Aspect Ratio': i.aspect_label || i.aspect_ratio || '1:1 Square',
        'Delivery Platforms': Array.isArray(i.platforms) ? i.platforms.join(', ') : '',
        'Running Duration (Days)': i.active_days || 1,
        'Running Duration (Detail)': i.duration_formatted || `${i.active_days || 1}d`,
        'Start Date': i.start_date ? i.start_date.split('T')[0] : '',
        'End Date': i.end_date ? i.end_date.split('T')[0] : (i.is_active ? 'Currently Active' : ''),
        'Category': CATEGORIES.find(c => c.id === i.primaryCategory)?.label || 'Unassigned',
        'Headline': i.headline || i.hook || '',
        'Primary Copy': i.caption || i.body || '',
        'CTA': i.cta_text || 'Learn More',
        'Landing Page URL': i.destinationUrl || i.link_url || '',
        'Media URL': i.videoUrl || i.youtubeUrl || i.thumbnailUrl || '',
        'Library Link': i.canonicalUrl || `https://www.facebook.com/ads/library/?id=${i.id}`
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allRows), 'All_Ads');

      // Sheet 3: Winning Ads (30d+)
      const winningAds = allRows.filter(r => r['Running Duration (Days)'] >= 30);
      if (winningAds.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(winningAds), 'Winning_Ads_30d');
      }

      // Brand Sheets
      const brandMap = new Map();
      exportList.forEach(a => {
        const b = a.page_name || 'Brand';
        if (!brandMap.has(b)) brandMap.set(b, []);
        brandMap.get(b).push(a);
      });

      brandMap.forEach((adsInBrand, brandName) => {
        const rows = adsInBrand.map(i => ({
          'Archive ID': i.id,
          'Format': i.format,
          'Dimensions': i.dimension_str || '1080x1080',
          'Days Running': i.active_days || 1,
          'Headline': i.headline || i.hook || '',
          'Copy': i.caption || '',
          'Meta Link': i.canonicalUrl
        }));
        const sheetTitle = brandName.slice(0, 31).replace(/[:\\\/\?\*\[\]]/g, '_');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetTitle);
      });

      const brandTag = this.filters.brand ? `_${this.filters.brand}` : '';
      const fileName = `AdSphere${brandTag}_Library_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);

      $('export-status').textContent = 'Workbook downloaded!';
      setTimeout(() => { $('export-status').textContent = ''; }, 4000);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new AdSphereApp());
  } else {
    new AdSphereApp();
  }
})();
