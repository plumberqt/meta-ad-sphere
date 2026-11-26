// AdSorted - 3D Rotating Earth Orbital Pile Engine
// Recreates the signature 3D rotating globe/planet tile animation from IG sorted for Meta Ads.

class OrbitalSphere {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.radius = options.radius || 170;
    this.tileSize = options.tileSize || 64;
    this.autoRotateSpeed = options.speed || 0.4;
    this.onTileClick = options.onTileClick || null;

    this.tiles = [];
    this.angleY = 0;
    this.angleX = -10;
    this.isSpinning = false;
    this.animFrameId = null;
    this.isDragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    this.initDOM();
    this.attachEvents();
  }

  initDOM() {
    let stageWrap = this.container.querySelector('.orbital-viewport');
    if (!stageWrap) {
      stageWrap = document.createElement('div');
      stageWrap.className = 'orbital-viewport';
      stageWrap.style.position = 'absolute';
      stageWrap.style.inset = '0';
      stageWrap.style.perspective = '1200px';
      stageWrap.style.overflow = 'hidden';
      stageWrap.style.display = 'flex';
      stageWrap.style.alignItems = 'center';
      stageWrap.style.justifyContent = 'center';
      stageWrap.style.pointerEvents = 'auto';
      this.container.appendChild(stageWrap);
    } else {
      stageWrap.innerHTML = '';
    }
    this.stageWrap = stageWrap;

    // 3D Stage / Center point
    this.stage = document.createElement('div');
    this.stage.className = 'orbital-stage';
    this.stage.style.position = 'relative';
    this.stage.style.width = '0px';
    this.stage.style.height = '0px';
    this.stage.style.transformStyle = 'preserve-3d';

    // Glowing core (Earth Atmosphere effect)
    this.glowCore = document.createElement('div');
    this.glowCore.className = 'orbital-earth-core';
    this.glowCore.style.position = 'absolute';
    this.glowCore.style.left = `-${this.radius * 0.75}px`;
    this.glowCore.style.top = `-${this.radius * 0.75}px`;
    this.glowCore.style.width = `${this.radius * 1.5}px`;
    this.glowCore.style.height = `${this.radius * 1.5}px`;
    this.glowCore.style.borderRadius = '50%';
    this.glowCore.style.background = 'radial-gradient(circle, rgba(240, 84, 31, 0.25) 0%, rgba(240, 84, 31, 0.08) 55%, transparent 75%)';
    this.glowCore.style.boxShadow = '0 0 60px rgba(240, 84, 31, 0.2)';
    this.glowCore.style.pointerEvents = 'none';
    this.stage.appendChild(this.glowCore);

    // Rotating Sphere Layer
    this.spinLayer = document.createElement('div');
    this.spinLayer.className = 'pile-spin-layer';
    this.spinLayer.style.position = 'absolute';
    this.spinLayer.style.top = '0';
    this.spinLayer.style.left = '0';
    this.spinLayer.style.width = '0';
    this.spinLayer.style.height = '0';
    this.spinLayer.style.transformStyle = 'preserve-3d';
    this.spinLayer.style.willChange = 'transform';

    this.stage.appendChild(this.spinLayer);
    this.stageWrap.appendChild(this.stage);
  }

  attachEvents() {
    const target = this.stageWrap || this.container;
    // Mouse drag to rotate 3D Earth
    target.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('.orbital-tile')) return;
      this.isDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      target.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.angleY += dx * 0.4;
      this.angleX -= dy * 0.3;
      this.angleX = Math.max(-60, Math.min(60, this.angleX));
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        target.style.cursor = 'grab';
      }
    });
  }

  // Set or replace ads
  setAds(ads) {
    this.clear();
    if (!ads || !ads.length) return;
    this.addAds(ads);
    this.startSpin();
  }

  // Add new ad tiles dynamically as they are scraped
  addAds(newAds) {
    newAds.forEach(ad => {
      this.addSingleTile(ad);
    });
    this.recomputeSpherePositions();
  }

  addSingleTile(ad) {
    const tileEl = document.createElement('div');
    tileEl.className = 'orbital-tile';
    tileEl.style.position = 'absolute';
    tileEl.style.width = `${this.tileSize}px`;
    tileEl.style.height = `${this.tileSize}px`;
    tileEl.style.left = `-${this.tileSize / 2}px`;
    tileEl.style.top = `-${this.tileSize / 2}px`;
    tileEl.style.borderRadius = '12px';
    tileEl.style.background = '#FFFFFF';
    tileEl.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.18)';
    tileEl.style.border = '2px solid rgba(255, 255, 255, 0.9)';
    tileEl.style.overflow = 'hidden';
    tileEl.style.cursor = 'pointer';
    tileEl.style.transformStyle = 'preserve-3d';
    tileEl.style.transition = 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease';
    tileEl.style.transform = 'scale(0)';

    // Tile thumbnail
    let thumbUrl = '';
    if (ad.format === 'Video' && ad.videos && ad.videos[0]) {
      thumbUrl = ad.videos[0].preview_url || ad.videos[0].url;
    } else if (ad.images && ad.images[0]) {
      thumbUrl = ad.images[0];
    }

    const fmtIcon = ad.format === 'Video' ? '▶' : ad.format === 'Carousel' ? '❐' : '';
    const isWin = (ad.active_days || 1) >= 30;

    tileEl.innerHTML = `
      <img class="orbital-tile-img" src="${thumbUrl || '../icons/icon-48.png'}" style="width:100%;height:100%;object-fit:cover;display:block;"/>
      ${fmtIcon ? `<span style="position:absolute;bottom:3px;left:4px;color:#fff;font-size:10px;text-shadow:0 1px 2px #000;font-weight:bold;">${fmtIcon}</span>` : ''}
      ${isWin ? `<span style="position:absolute;top:2px;right:2px;background:#DC2626;color:#fff;border-radius:9999px;font-size:8px;padding:1px 4px;font-weight:bold;">🔥</span>` : ''}
    `;

    const tileImg = tileEl.querySelector('.orbital-tile-img');
    if (tileImg) {
      tileImg.addEventListener('error', () => {
        tileImg.src = '../icons/icon-48.png';
      });
    }

    tileEl.addEventListener('mouseenter', () => {
      tileEl.style.zIndex = '9999';
    });

    tileEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.onTileClick) this.onTileClick(ad);
    });

    this.spinLayer.appendChild(tileEl);

    const tileObj = {
      el: tileEl,
      ad: ad,
      x: 0, y: 0, z: 0,
      rotX: 0, rotY: 0
    };

    this.tiles.push(tileObj);
  }

  // Distribute all tiles evenly across a 3D Earth Globe using Fibonacci Sphere formula
  recomputeSpherePositions() {
    const total = this.tiles.length;
    if (total === 0) return;

    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    this.tiles.forEach((t, i) => {
      // Fibonacci lattice
      const theta = 2 * Math.PI * i / goldenRatio;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / total);

      t.x = this.radius * Math.sin(phi) * Math.cos(theta);
      t.y = this.radius * Math.sin(phi) * Math.sin(theta);
      t.z = this.radius * Math.cos(phi);

      t.rotY = (theta * 180 / Math.PI) - 90;
      t.rotX = -(phi * 180 / Math.PI - 90);

      this.updateTileTransform(t, 1);
    });
  }

  updateTileTransform(t, scale = 1) {
    t.el.style.transform = `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, ${t.z.toFixed(1)}px) rotateY(${t.rotY.toFixed(1)}deg) rotateX(${t.rotX.toFixed(1)}deg) scale(${scale})`;
  }

  applyTransform() {
    this.spinLayer.style.transform = `rotateX(${this.angleX.toFixed(2)}deg) rotateY(${this.angleY.toFixed(2)}deg)`;
  }

  startSpin() {
    if (this.isSpinning) return;
    this.isSpinning = true;

    let lastTime = performance.now();
    const animate = (time) => {
      if (!this.isSpinning) return;
      const delta = Math.min(32, time - lastTime);
      lastTime = time;

      if (!this.isDragging) {
        this.angleY = (this.angleY + this.autoRotateSpeed * (delta / 16)) % 360;
        this.applyTransform();
      }

      this.animFrameId = requestAnimationFrame(animate);
    };

    this.animFrameId = requestAnimationFrame(animate);
  }

  stopSpin() {
    this.isSpinning = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  // "Finish & Sort" dispersion animation: Tiles fly from 3D sphere into a grid
  flyToSort(onComplete) {
    this.stopSpin();
    this.tiles.forEach((t, idx) => {
      const el = t.el;
      el.style.transition = `all 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${idx * 15}ms`;
      // Disperse outward with scale down
      el.style.transform = `translate3d(${t.x * 2.2}px, ${t.y * 2.2}px, 0) scale(0)`;
      el.style.opacity = '0';
    });

    setTimeout(() => {
      if (onComplete) onComplete();
    }, 600 + this.tiles.length * 15);
  }

  clear() {
    this.stopSpin();
    this.tiles = [];
    if (this.spinLayer) {
      this.spinLayer.innerHTML = '';
    }
  }
}
