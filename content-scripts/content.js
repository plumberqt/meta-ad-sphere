// AdSphere - In-Page Content Script with 3D Earth Orbital HUD

(function () {
  'use strict';

  let totalCaptured = 0;
  let isAutoScrolling = false;
  let autoScrollTimer = null;
  const inMemoryAds = new Map();

  function createEarthCapsule() {
    if (document.getElementById('adsphere-capsule')) return;

    const capsule = document.createElement('div');
    capsule.id = 'adsphere-capsule';

    capsule.innerHTML = `
      <div class="sphere-brand">
        <div class="earth-spin-icon" title="3D Earth Orbit Active"></div>
        <span>AdSphere</span>
      </div>
      <div class="sphere-orbit-count" id="adsphere-count">0 in Orbit</div>
      <button class="sphere-btn" id="adsphere-autoscroll">
        <span id="adsphere-scroll-icon">▶</span>
        <span id="adsphere-scroll-label">Auto-Orbit</span>
      </button>
      <button class="sphere-btn primary" id="adsphere-open-stage">
        <span>🌍 3D Earth Stage</span>
      </button>
    `;

    document.body.appendChild(capsule);

    document.getElementById('adsphere-autoscroll').addEventListener('click', toggleAutoScroll);
    document.getElementById('adsphere-open-stage').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' });
    });
  }

  function updateCount(count) {
    totalCaptured = count;
    const el = document.getElementById('adsphere-count');
    if (el) {
      el.textContent = `${count} in Orbit`;
    }
  }

  function toggleAutoScroll() {
    isAutoScrolling = !isAutoScrolling;
    const btn = document.getElementById('adsphere-autoscroll');
    const icon = document.getElementById('adsphere-scroll-icon');
    const label = document.getElementById('adsphere-scroll-label');

    if (isAutoScrolling) {
      btn.classList.add('active');
      icon.textContent = '⏸';
      label.textContent = 'Pause';
      runScroll();
    } else {
      btn.classList.remove('active');
      icon.textContent = '▶';
      label.textContent = 'Auto-Orbit';
      if (autoScrollTimer) clearTimeout(autoScrollTimer);
    }
  }

  function runScroll() {
    if (!isAutoScrolling) return;
    const step = Math.floor(Math.random() * 300) + 550;
    window.scrollBy({ top: step, behavior: 'smooth' });

    const delay = Math.floor(Math.random() * 500) + 1200;
    autoScrollTimer = setTimeout(() => {
      if (isAutoScrolling) {
        if ((window.innerHeight + window.scrollY) >= (document.body.offsetHeight - 200)) {
          window.scrollBy({ top: 300, behavior: 'smooth' });
        }
        runScroll();
      }
    }, delay);
  }

  // Handle captured ads from inject.js
  window.addEventListener('ADSORTED_ADS_CAPTURED', (event) => {
    const { newAds, totalCount } = event.detail || {};
    if (newAds && newAds.length > 0) {
      newAds.forEach(ad => inMemoryAds.set(ad.ad_archive_id, ad));
      updateCount(totalCount || inMemoryAds.size);

      chrome.runtime.sendMessage({
        type: 'SAVE_ADS_BATCH',
        ads: newAds
      });

      annotateCards();
    }
  });

  function annotateCards() {
    const textNodes = document.querySelectorAll('span, div');
    textNodes.forEach(node => {
      if (node.children.length === 0 && node.textContent.includes('Library ID:')) {
        const m = node.textContent.match(/Library ID:\s*(\d+)/);
        if (m && m[1]) {
          const ad = inMemoryAds.get(m[1]);
          if (ad) {
            let card = node.closest('div[class*="x1dr75xp"], div[class*="xh8yej3"], div[role="article"]');
            if (card && !card.querySelector('.adsphere-card-badge')) {
              card.style.position = 'relative';
              const badge = document.createElement('div');
              badge.className = 'adsphere-card-badge';
              const days = ad.active_days || 1;
              badge.textContent = `🌍 ${days}d in Orbit • ${ad.format}`;
              card.appendChild(badge);
            }
          }
        }
      }
    });
  }

  setInterval(annotateCards, 2000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createEarthCapsule);
  } else {
    createEarthCapsule();
  }

})();
