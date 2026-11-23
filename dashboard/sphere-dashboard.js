// AdSphere - Interactive Dashboard Controller
// Replicates the exact phyllotaxis Earth-spiral pile, continuous rotation,
// Bezier flying-tiles sorting physics, category badges bump animation,
// interactive slide-over library, and multi-sheet Excel export.

(function () {
  'use strict';

  // Mulberry32 seeded pseudo-random number generator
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
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.39996 rad (~137.50776 deg)

  // Compute phyllotaxis spiral positions for N items inside a circle of radius R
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

  // Tile size calculator based on pile density
  function computeTileSize(count, radius) {
    if (count <= 0) return 64;
    const optimal = (radius * 2) / Math.sqrt(count);
    return Math.round(Math.max(24, Math.min(78, optimal * 1.25)));
  }

  // Generate flight departure schedule for sort animation
  function computeFlightSchedule(count, totalTime = 4200, seed = 11) {
    const rng = mulberry32(seed);
    const indices = Array.from({ length: count }, (_, i) => i);
    // Fisher-Yates shuffle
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

  // Easing functions
  const springPop = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  // Quadratic Bezier interpolation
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
    { id: 'single_post', label: 'Single images', icon: '▢' }
  ];

  // Helper DOM selectors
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
          // Smooth continuous planetary Earth rotation (~15 deg/sec)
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

    // Bezier Flying Sort Animation
    sort(getTargetBounds, callbacks = {}) {
      this.cancelSort();
      this.measure();

      const count = this.tiles.length;
      if (count === 0) return Promise.resolve();

      this.isSorting = true;
      const angleRad = (this.angle * Math.PI) / 180;
      const cosAngle = Math.cos(-angleRad);
      const sinAngle = Math.sin(-angleRad);

      // Function to transform screen coordinates to local spin coordinates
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

        // Curvature offset for natural arched flight trajectory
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
          endRot: -this.angle, // counter-rotate so tile lands right-side up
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

            // In-flight Bezier interpolation with smooth easing
            const easeT = easeInOutCubic(t);
            tile.x = bezierPoint(flight.start.x, flight.ctrl.x, flight.end.x, easeT);
            tile.y = bezierPoint(flight.start.y, flight.ctrl.y, flight.end.y, easeT);
            tile.rot = flight.startRot + (flight.endRot - flight.startRot) * easeOutCubic(t);

            // Pop scale up slightly during flight, then settle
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

  // Realistic Demo Ads Dataset for instant testing
  const DEMO_ADS = [
    {
      id: 'demo_101',
      ad_archive_id: 'demo_101',
      page_name: 'Athletic Greens (AG1)',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=400&auto=format&fit=crop&q=80',
      caption: "Why I replaced 8 different supplements with one daily scoop of AG1. Science-backed gut health and daily nutrition.",
      hook: "Why I replaced 8 different supplements with one scoop",
      primaryCategory: 'health_wellness',
      active_days: 64,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_101'
    },
    {
      id: 'demo_102',
      ad_archive_id: 'demo_102',
      page_name: 'Shopify',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1556742049-0a67c5574f73?w=400&auto=format&fit=crop&q=80',
      caption: "Turn your idea into a thriving online business. Everything you need to sell online, in person, and around the world.",
      hook: "Turn your idea into a thriving online business",
      primaryCategory: 'ecommerce',
      active_days: 42,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_102'
    },
    {
      id: 'demo_103',
      ad_archive_id: 'demo_103',
      page_name: 'Notion',
      mediaType: 'carousel',
      format: 'Carousel',
      thumbnailUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=400&auto=format&fit=crop&q=80',
      caption: "Organize your life, projects, and work with Notion AI. One connected workspace for documents, wikis, and tasks.",
      hook: "Organize your life, projects, and work with Notion AI",
      primaryCategory: 'saas_tech',
      active_days: 51,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_103'
    },
    {
      id: 'demo_104',
      ad_archive_id: 'demo_104',
      page_name: 'Gymshark',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=400&auto=format&fit=crop&q=80',
      caption: "New arrivals dropping this Thursday. Engineered for pure performance in the gym. Free shipping over $75.",
      hook: "New arrivals dropping this Thursday",
      primaryCategory: 'fashion_beauty',
      active_days: 12,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_104'
    },
    {
      id: 'demo_105',
      ad_archive_id: 'demo_105',
      page_name: 'Monday.com',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=80',
      caption: "Stop chasing updates across 5 different apps. See how high-performing teams streamline their workflows on monday.com.",
      hook: "Stop chasing updates across 5 different apps",
      primaryCategory: 'lead_gen',
      active_days: 88,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_105'
    },
    {
      id: 'demo_106',
      ad_archive_id: 'demo_106',
      page_name: 'Whoop',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1510519138161-5844a7879586?w=400&auto=format&fit=crop&q=80',
      caption: "Unlock your body's potential with 24/7 physiological monitoring. Track recovery, sleep strain, and stress in real-time.",
      hook: "Unlock your body's potential with 24/7 monitoring",
      primaryCategory: 'health_wellness',
      active_days: 95,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_106'
    },
    {
      id: 'demo_107',
      ad_archive_id: 'demo_107',
      page_name: 'Ridge Wallet',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1627123424574-724758594e93?w=400&auto=format&fit=crop&q=80',
      caption: "Ditch the bulky leather wallet. The Ridge holds 1-12 cards without stretching, backed by a lifetime guarantee.",
      hook: "Ditch the bulky leather wallet",
      primaryCategory: 'ecommerce',
      active_days: 120,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_107'
    },
    {
      id: 'demo_108',
      ad_archive_id: 'demo_108',
      page_name: 'Duolingo',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=400&auto=format&fit=crop&q=80',
      caption: "Learn Spanish in just 5 minutes a day. Fun, bite-sized lessons that actually work. Download for free today.",
      hook: "Learn Spanish in just 5 minutes a day",
      primaryCategory: 'info_coaching',
      active_days: 75,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_108'
    },
    {
      id: 'demo_109',
      ad_archive_id: 'demo_109',
      page_name: 'Figma',
      mediaType: 'carousel',
      format: 'Carousel',
      thumbnailUrl: 'https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e?w=400&auto=format&fit=crop&q=80',
      caption: "Design, prototype, and build side-by-side. The collaborative interface design platform for modern product teams.",
      hook: "Design, prototype, and build side-by-side",
      primaryCategory: 'saas_tech',
      active_days: 35,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_109'
    },
    {
      id: 'demo_110',
      ad_archive_id: 'demo_110',
      page_name: 'Hims',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&auto=format&fit=crop&q=80',
      caption: "Personalized hair regrowth treatments prescribed online and delivered directly to your doorstep. Clinically proven.",
      hook: "Personalized hair regrowth treatments delivered",
      primaryCategory: 'health_wellness',
      active_days: 110,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_110'
    },
    {
      id: 'demo_111',
      ad_archive_id: 'demo_111',
      page_name: 'HubSpot',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=400&auto=format&fit=crop&q=80',
      caption: "Grow better with HubSpot's all-in-one CRM and inbound marketing platform. Free trial available now.",
      hook: "Grow better with HubSpot all-in-one CRM",
      primaryCategory: 'lead_gen',
      active_days: 54,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_111'
    },
    {
      id: 'demo_112',
      ad_archive_id: 'demo_112',
      page_name: 'Glossier',
      mediaType: 'carousel',
      format: 'Carousel',
      thumbnailUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=400&auto=format&fit=crop&q=80',
      caption: "Dewy skin starts with Boy Brow and Cloud Paint. Explore our award-winning makeup and skincare essentials.",
      hook: "Dewy skin starts with Boy Brow & Cloud Paint",
      primaryCategory: 'fashion_beauty',
      active_days: 28,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_112'
    },
    {
      id: 'demo_113',
      ad_archive_id: 'demo_113',
      page_name: 'Airbnb',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=400&auto=format&fit=crop&q=80',
      caption: "Escape to extraordinary homes worldwide. Find breathtaking beachfront villas and cozy alpine cabins.",
      hook: "Escape to extraordinary homes worldwide",
      primaryCategory: 'ecommerce',
      active_days: 19,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_113'
    },
    {
      id: 'demo_114',
      ad_archive_id: 'demo_114',
      page_name: 'Wealthfront',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=400&auto=format&fit=crop&q=80',
      caption: "Automate your investments with zero hassle. High-yield cash account with 5.0% APY. Open in 3 minutes.",
      hook: "Automate your investments with zero hassle",
      primaryCategory: 'finance_realestate',
      active_days: 82,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_114'
    },
    {
      id: 'demo_115',
      ad_archive_id: 'demo_115',
      page_name: 'MasterClass',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=400&auto=format&fit=crop&q=80',
      caption: "Learn storytelling from Neil Gaiman, cooking from Gordon Ramsay, and filmmaking from Martin Scorsese.",
      hook: "Learn storytelling and cooking from the best",
      primaryCategory: 'info_coaching',
      active_days: 49,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_115'
    },
    {
      id: 'demo_116',
      ad_archive_id: 'demo_116',
      page_name: 'Native Deodorant',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=400&auto=format&fit=crop&q=80',
      caption: "Aluminum-free, paraben-free, and effective 72-hour odor protection. Over 50,000 5-star customer reviews.",
      hook: "Aluminum-free 72-hour odor protection",
      primaryCategory: 'ugc_testimonials',
      active_days: 140,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_116'
    },
    {
      id: 'demo_117',
      ad_archive_id: 'demo_117',
      page_name: 'Casper Mattress',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=400&auto=format&fit=crop&q=80',
      caption: "Our biggest sale of the season is live! Save up to 25% off all mattresses. 100-night risk-free trial.",
      hook: "Save up to 25% off all mattresses today",
      primaryCategory: 'promo_urgency',
      active_days: 8,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_117'
    },
    {
      id: 'demo_118',
      ad_archive_id: 'demo_118',
      page_name: 'Stripe',
      mediaType: 'single_post',
      format: 'Image',
      thumbnailUrl: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=400&auto=format&fit=crop&q=80',
      caption: "Financial infrastructure for the internet. Billions of dollars processed for startups and global enterprises.",
      hook: "Financial infrastructure for modern internet businesses",
      primaryCategory: 'saas_tech',
      active_days: 90,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_118'
    },
    {
      id: 'demo_119',
      ad_archive_id: 'demo_119',
      page_name: 'Allbirds',
      mediaType: 'carousel',
      format: 'Carousel',
      thumbnailUrl: 'https://images.unsplash.com/photo-1560769629-975ec94e6a86?w=400&auto=format&fit=crop&q=80',
      caption: "The world's most comfortable shoes made from sustainable Merino wool and tree fiber. Machine washable.",
      hook: "The world's most comfortable shoes made sustainable",
      primaryCategory: 'ecommerce',
      active_days: 37,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_119'
    },
    {
      id: 'demo_120',
      ad_archive_id: 'demo_120',
      page_name: 'Apex Media Buying',
      mediaType: 'video',
      format: 'Video',
      thumbnailUrl: 'https://images.unsplash.com/photo-1533750349088-cd871a92f312?w=400&auto=format&fit=crop&q=80',
      caption: "Here is the exact creative testing framework that scaled 3 D2C brands past $10M revenue this year.",
      hook: "The creative testing framework scaling brands past $10M",
      primaryCategory: 'creative_hooks',
      active_days: 72,
      is_active: true,
      canonicalUrl: 'https://www.facebook.com/ads/library/?id=demo_120'
    }
  ];

  // Dashboard Application Controller
  class AdSphereApp {
    constructor() {
      this.scheduler = new AnimationScheduler();
      this.pile = new Pile($('fly-layer'), $('pile-anchor'), this.scheduler);
      this.items = [];
      this.isDemo = false;
      this.phase = 'idle'; // 'idle', 'spinning', 'sorting', 'sorted'

      this.init();
    }

    async init() {
      this.buildCategoryCards();
      this.buildFormatCards();
      this.bindEvents();
      this.bindShortcuts();
      this.bindRuntime();

      // Check if real stored items exist
      const stored = await this.loadStoredItems();
      if (stored && stored.length > 0) {
        this.items = stored;
        this.renderAll();
      } else {
        // Enter demo mode so the user sees immediate rich content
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

    bindEvents() {
      // Sort button
      $('sort-btn').addEventListener('click', () => this.runSort());

      // Replay button
      $('replay-btn').addEventListener('click', () => this.replay());

      // Demo button
      $('demo-btn').addEventListener('click', () => {
        if (this.isDemo) {
          this.loadStoredItems().then(items => {
            this.items = items || [];
            this.isDemo = false;
            this.renderAll();
            this.toast('Switched to your local saved ads');
          });
        } else {
          this.enterDemo();
          this.toast('Switched to Demo ads');
        }
      });

      // Export button
      $('export-btn').addEventListener('click', () => this.exportExcel());

      // Keyboard shortcuts modal
      $('help-link').addEventListener('click', () => {
        $('help').hidden = false;
      });
      $('help').addEventListener('click', (e) => {
        if (e.target === $('help') || e.target.closest('button')) $('help').hidden = true;
      });

      // Reset library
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

      // Category card click -> open library filtered by that category
      $('cats').addEventListener('click', (e) => {
        const catBtn = e.target.closest('.cat');
        if (catBtn) {
          this.openLibrary({ category: catBtn.dataset.cat });
        }
      });

      // Format card click -> open library filtered by format
      $('formats').addEventListener('click', (e) => {
        const fmtBtn = e.target.closest('.fmt');
        if (fmtBtn) {
          this.openLibrary({ format: fmtBtn.dataset.fmt });
        }
      });
    }

    bindShortcuts() {
      window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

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
        }
      });
    }

    bindRuntime() {
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.addListener((msg) => {
          if (msg.type === 'ss:library-updated' && !this.isDemo) {
            this.loadStoredItems().then(items => {
              this.items = items || [];
              this.renderAll();
            });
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
      this.renderAll();
    }

    renderAll() {
      this.updateStats();
      this.updatePills();
      this.renderCategoryThumbnails();
      this.renderFormatThumbnails();
      this.renderReviewSection();

      if (this.items.length === 0) {
        $('pile-empty').hidden = false;
        $('pile-empty').innerHTML = `
          <div style="text-align: center; padding: 24px;">
            <p style="font-size: 15px; font-weight: 500; margin-bottom: 8px;">No ads captured yet</p>
            <p style="font-size: 12px; color: #a9a79d; margin-bottom: 16px;">Visit Meta Ads Library to start scanning, or explore the demo.</p>
            <button class="btn btn-primary" id="empty-demo-btn">Explore demo</button>
          </div>
        `;
        $('empty-demo-btn')?.addEventListener('click', () => this.enterDemo());
        this.pile.clear();
      } else {
        $('pile-empty').hidden = true;
        this.pile.setItems(this.items, { pop: true });
        this.phase = 'spinning';
      }
    }

    updateStats() {
      const total = this.items.length;
      const videos = this.items.filter(i => i.mediaType === 'video').length;
      const carousels = this.items.filter(i => i.mediaType === 'carousel').length;
      const singlePosts = this.items.filter(i => i.mediaType === 'single_post').length;
      const winning = this.items.filter(i => (i.active_days || 0) >= 30).length;
      const review = this.items.filter(i => i.primaryCategory === 'keep_reference' || !i.primaryCategory).length;

      $('stat-total').textContent = total;
      $('stat-reel').textContent = videos;
      $('stat-carousel').textContent = carousels;
      $('stat-single_post').textContent = singlePosts;
      $('stat-winning').textContent = winning;
      $('stat-review').textContent = review;

      // Update category badges
      CATEGORIES.forEach(cat => {
        const count = this.items.filter(i => i.primaryCategory === cat.id).length;
        const badge = document.querySelector(`[data-badge="${cat.id}"]`);
        if (badge) badge.textContent = count;
      });

      // Update format counts
      FORMATS.forEach(fmt => {
        const count = this.items.filter(i => i.mediaType === fmt.id).length;
        const el = document.querySelector(`[data-fmt-count="${fmt.id}"]`);
        if (el) el.textContent = count;
      });
    }

    updatePills() {
      const modePill = $('mode-pill');
      const modeText = $('mode-text');
      if (this.isDemo) {
        modePill.classList.add('is-demo');
        modeText.textContent = 'Demo data';
      } else {
        modePill.classList.remove('is-demo');
        modeText.textContent = 'Your library';
      }
    }

    renderCategoryThumbnails() {
      CATEGORIES.forEach(cat => {
        const matching = this.items.filter(i => i.primaryCategory === cat.id && i.thumbnailUrl);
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
        const matching = this.items.filter(i => i.mediaType === fmt.id && i.thumbnailUrl);
        const thumbsEl = document.querySelector(`[data-fmt-thumbs="${fmt.id}"]`);
        if (!thumbsEl) return;

        thumbsEl.innerHTML = matching.slice(0, 3).map(item => `
          <img src="${item.thumbnailUrl}" alt="${item.page_name || 'Ad'}" loading="lazy">
        `).join('');
      });
    }

    renderReviewSection() {
      const reviewItems = this.items.filter(i => i.primaryCategory === 'keep_reference' || !i.primaryCategory);
      $('review-count').textContent = reviewItems.length;

      const listEl = $('review-list');
      if (reviewItems.length === 0) {
        listEl.innerHTML = `<div style="color: #a9a79d; font-size: 12px; padding: 12px 0;">All ads are organized into strategic categories.</div>`;
      } else {
        listEl.innerHTML = reviewItems.slice(0, 4).map(item => `
          <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; cursor: pointer;" data-ad-id="${item.id}">
            <img src="${item.thumbnailUrl || '../icons/icon-32.png'}" style="width: 36px; height: 36px; border-radius: 6px; object-fit: cover;">
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 600; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.page_name || 'Advertiser'}</div>
              <div style="font-size: 11px; color: #a9a79d;">${item.format} • ${item.active_days || 1}d active</div>
            </div>
          </div>
        `).join('');

        listEl.querySelectorAll('[data-ad-id]').forEach(el => {
          el.addEventListener('click', () => {
            const ad = this.items.find(i => i.id === el.dataset.adId);
            if (ad) this.openLibrary({ q: ad.page_name });
          });
        });
      }
    }

    // Run the Flying Bezier Curve Sort Animation
    async runSort() {
      if (this.phase === 'sorting' || this.items.length === 0) return;
      this.phase = 'sorting';

      const sortBtn = $('sort-btn');
      sortBtn.disabled = true;
      $('status-line').textContent = 'Sorting ads into strategic categories…';

      // Provide target bounding boxes for each category card
      const getTargetBounds = (catId) => {
        const card = document.querySelector(`.cat[data-cat="${catId}"]`);
        if (card) {
          const rect = card.getBoundingClientRect();
          return {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height
          };
        }
        // Fallback to center
        return { x: window.innerWidth / 2, y: window.innerHeight / 2, width: 40, height: 40 };
      };

      await this.pile.sort(getTargetBounds, {
        onLand: (catId) => {
          // Bump the category badge with CSS animation
          const badge = document.querySelector(`[data-badge="${catId}"]`);
          if (badge) {
            badge.classList.remove('bump');
            void badge.offsetWidth; // trigger reflow
            badge.classList.add('bump');
          }
        },
        onProgress: (current, total) => {
          $('status-line').textContent = `Sorted ${current} of ${total} ads…`;
        }
      });

      this.phase = 'sorted';
      sortBtn.disabled = false;
      $('status-line').textContent = 'All ads neatly organized.';
      $('done-summary').hidden = false;
      $('done-summary').innerHTML = `
        <div style="text-align: center; padding: 20px;">
          <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 6px;">Library Organized</h3>
          <p style="font-size: 12px; color: #a9a79d; margin-bottom: 12px;">All ${this.items.length} ads sorted into angles on the left and formats on the right.</p>
          <button class="btn btn-primary" id="done-open-lib">Open Library Sheet</button>
        </div>
      `;
      $('done-open-lib')?.addEventListener('click', () => this.openLibrary());

      this.renderCategoryThumbnails();
      this.renderFormatThumbnails();
    }

    replay() {
      this.phase = 'spinning';
      $('done-summary').hidden = true;
      $('status-line').textContent = '';
      this.pile.setItems(this.items, { pop: true });
    }

    // Slide-over Library Sheet (Interactive Inspection & Filters)
    openLibrary(initialFilter = {}) {
      const overlay = $('library');
      overlay.hidden = false;
      document.body.style.overflow = 'hidden';

      let currentQuery = initialFilter.q || '';
      let currentCat = initialFilter.category || 'all';
      let currentFmt = initialFilter.format || 'all';

      const render = () => {
        let filtered = this.items.filter(item => {
          if (currentCat !== 'all' && item.primaryCategory !== currentCat) return false;
          if (currentFmt !== 'all' && item.mediaType !== currentFmt) return false;
          if (currentQuery) {
            const q = currentQuery.toLowerCase();
            const text = `${item.page_name} ${item.caption} ${item.hook} ${item.id}`.toLowerCase();
            if (!text.includes(q)) return false;
          }
          return true;
        });

        overlay.innerHTML = `
          <div class="sheet">
            <div class="sheet-head">
              <div class="sheet-title">
                <h2 id="lib-title">Your Meta Ad Library <span style="font-size: 14px; font-weight: 400; color: #a9a79d;">(${filtered.length} ads)</span></h2>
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
                  <div class="ad-card" style="background: #23241f; border: 1px solid #3d3e38; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <img src="${ad.thumbnailUrl || '../icons/icon-32.png'}" style="width: 28px; height: 28px; border-radius: 50%; object-fit: cover;">
                        <span style="font-weight: 600; font-size: 13px; color: #f1efe8;">${ad.page_name || 'Advertiser'}</span>
                      </div>
                      <span style="font-size: 11px; padding: 2px 6px; border-radius: 6px; background: ${(ad.active_days || 0) >= 30 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.08)'}; color: ${(ad.active_days || 0) >= 30 ? '#fca5a5' : '#c9c6bb'};">
                        ${(ad.active_days || 0) >= 30 ? '🔥 ' : ''}${ad.active_days || 1}d active
                      </span>
                    </div>

                    ${ad.thumbnailUrl ? `
                      <div style="border-radius: 10px; overflow: hidden; background: #141512; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; position: relative;">
                        <img src="${ad.thumbnailUrl}" style="width: 100%; height: 100%; object-fit: cover;">
                        <span style="position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.7); color: #fff; font-size: 11px; padding: 2px 6px; border-radius: 4px;">
                          ${ad.mediaType === 'video' ? '▶ Video' : (ad.mediaType === 'carousel' ? '❐ Carousel' : '▢ Image')}
                        </span>
                      </div>
                    ` : ''}

                    <p style="font-size: 12px; line-height: 1.45; color: #d4d2c9; max-height: 72px; overflow: hidden; text-overflow: ellipsis;">
                      ${ad.caption || 'No copy extracted'}
                    </p>

                    <div style="margin-top: auto; display: flex; gap: 6px;">
                      <a href="${ad.canonicalUrl}" target="_blank" class="btn btn-sm" style="flex: 1; text-align: center; text-decoration: none; font-size: 11px;">
                        Meta Library ↗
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

        // Bind interactive filter events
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

        // Category change listener
        overlay.querySelectorAll('[data-change-cat]').forEach(select => {
          select.addEventListener('change', (e) => {
            const adId = select.dataset.changeCat;
            const newCat = e.target.value;
            const ad = this.items.find(i => i.id === adId);
            if (ad) {
              ad.primaryCategory = newCat;
              this.saveItems();
              this.renderAll();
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
      this.saveItems();
      this.renderAll();
      this.toast('Library successfully reset');
    }

    toast(msg) {
      const el = $('toast');
      el.textContent = msg;
      el.classList.add('is-on');
      setTimeout(() => el.classList.remove('is-on'), 3000);
    }

    // Multi-sheet Excel workbook export matching IG sorted
    exportExcel() {
      if (!window.XLSX) {
        this.toast('Excel library loading… please try again in a moment');
        return;
      }

      $('export-status').textContent = 'Preparing workbook…';

      const wb = XLSX.utils.book_new();

      // Sheet 1: Overview
      const overviewRows = [
        ['AdSphere — Meta Ads Intelligence Summary', ''],
        ['Generated At', new Date().toLocaleString()],
        ['Total Ads Saved', this.items.length],
        ['Videos & Reels', this.items.filter(i => i.mediaType === 'video').length],
        ['Carousels', this.items.filter(i => i.mediaType === 'carousel').length],
        ['Single Images', this.items.filter(i => i.mediaType === 'single_post').length],
        ['Long-Running Winners (30d+)', this.items.filter(i => (i.active_days || 0) >= 30).length],
        ['', ''],
        ['Category Breakdown', 'Ad Count']
      ];
      CATEGORIES.forEach(c => {
        const count = this.items.filter(i => i.primaryCategory === c.id).length;
        overviewRows.push([c.label, count]);
      });

      const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
      XLSX.utils.book_append_sheet(wb, wsOverview, 'Overview');

      // Sheet 2: All Ads
      const allRows = this.items.map(i => ({
        'Archive ID': i.id || i.ad_archive_id,
        'Advertiser': i.page_name,
        'Format': i.format || i.mediaType,
        'Category': CATEGORIES.find(c => c.id === i.primaryCategory)?.label || 'Unassigned',
        'Active Days': i.active_days || 1,
        'Hook': i.hook || '',
        'Primary Copy': i.caption || '',
        'Thumbnail URL': i.thumbnailUrl || '',
        'Meta Library Link': i.canonicalUrl || `https://www.facebook.com/ads/library/?id=${i.id}`
      }));
      const wsAll = XLSX.utils.json_to_sheet(allRows);
      XLSX.utils.book_append_sheet(wb, wsAll, 'All Ads');

      // Sheet 3: Winning Ads (30d+)
      const winningAds = this.items.filter(i => (i.active_days || 0) >= 30).map(i => ({
        'Archive ID': i.id,
        'Advertiser': i.page_name,
        'Format': i.format,
        'Active Days': i.active_days,
        'Primary Copy': i.caption,
        'Link': i.canonicalUrl
      }));
      if (winningAds.length > 0) {
        const wsWinning = XLSX.utils.json_to_sheet(winningAds);
        XLSX.utils.book_append_sheet(wb, wsWinning, 'Winning Ads 30d+');
      }

      // Sheets for each populated category
      CATEGORIES.forEach(c => {
        const catAds = this.items.filter(i => i.primaryCategory === c.id).map(i => ({
          'Advertiser': i.page_name,
          'Format': i.format,
          'Active Days': i.active_days || 1,
          'Hook': i.hook || '',
          'Copy': i.caption || '',
          'Meta Link': i.canonicalUrl
        }));
        if (catAds.length > 0) {
          const wsCat = XLSX.utils.json_to_sheet(catAds);
          XLSX.utils.book_append_sheet(wb, wsCat, c.sheetName.slice(0, 31));
        }
      });

      const fileName = `AdSphere_Organised_Library_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);

      $('export-status').textContent = 'Workbook downloaded!';
      setTimeout(() => { $('export-status').textContent = ''; }, 4000);
    }
  }

  // Initialize App on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new AdSphereApp());
  } else {
    new AdSphereApp();
  }
})();
