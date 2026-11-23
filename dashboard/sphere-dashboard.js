// AdSphere - 3D Earth Dashboard Controller

(function () {
  'use strict';

  let allAds = [];
  let sphereEngine = null;
  let activeInspectedAd = null;

  const elStage = document.getElementById('orbit-stage');
  const elShelves = document.getElementById('sorted-shelves');
  const elHudCount = document.getElementById('hud-orbit-count');
  const elBtnSort = document.getElementById('btn-sort-action');
  const elBtnBack = document.getElementById('btn-back-to-orbit');
  const elBtnDemo = document.getElementById('btn-load-demo');
  const elBtnExcel = document.getElementById('btn-export-excel');
  const elBtnZip = document.getElementById('btn-bulk-zip');

  // Shelves
  const shelfWinning = document.getElementById('shelf-winning');
  const shelfVideos = document.getElementById('shelf-videos');
  const shelfStatics = document.getElementById('shelf-statics');
  const countWinning = document.getElementById('winning-shelf-count');
  const countVideos = document.getElementById('video-shelf-count');
  const countStatics = document.getElementById('static-shelf-count');

  // Drawer
  const elDrawerBackdrop = document.getElementById('drawer-backdrop');
  const elDrawerPanel = document.getElementById('drawer-panel');
  const elDrawerClose = document.getElementById('drawer-close');
  const elDrawerBrand = document.getElementById('drawer-brand-name');
  const elDrawerAdId = document.getElementById('drawer-ad-id');
  const elDrawerMediaBox = document.getElementById('drawer-media-box');
  const elDrawerCopy = document.getElementById('drawer-copy');
  const elDrawerDays = document.getElementById('drawer-days');
  const elDrawerFormat = document.getElementById('drawer-format');
  const elDrawerDownload = document.getElementById('drawer-download-btn');
  const elDrawerLive = document.getElementById('drawer-live-btn');

  async function init() {
    await AdDB.init();

    sphereEngine = new OrbitalSphere(elStage, {
      radius: 200,
      tileSize: 72,
      speed: 0.35,
      onTileClick: (ad) => openDrawer(ad)
    });

    // Check background storage
    chrome.runtime.sendMessage({ type: 'GET_STORED_ADS' }, async (res) => {
      if (res && res.ads && res.ads.length > 0) {
        await AdDB.putBatch(res.ads);
      }
      await reloadOrbit();
    });

    attachEvents();
  }

  async function reloadOrbit() {
    allAds = await AdDB.getAllAds();
    elHudCount.textContent = `${allAds.length} Ads in Space`;
    if (allAds.length > 0) {
      sphereEngine.setAds(allAds);
    }
  }

  function renderShelves() {
    shelfWinning.innerHTML = '';
    shelfVideos.innerHTML = '';
    shelfStatics.innerHTML = '';

    const winningList = allAds.filter(a => (a.active_days || 1) >= 30);
    const videoList = allAds.filter(a => a.format === 'Video');
    const staticList = allAds.filter(a => a.format !== 'Video');

    countWinning.textContent = `(${winningList.length})`;
    countVideos.textContent = `(${videoList.length})`;
    countStatics.textContent = `(${staticList.length})`;

    function makeCard(ad) {
      const card = document.createElement('div');
      card.className = 'shelf-card';
      const days = ad.active_days || 1;
      const thumb = (ad.format === 'Video' && ad.videos && ad.videos[0])
        ? ad.videos[0].preview_url || ad.videos[0].url
        : (ad.images && ad.images[0]) ? ad.images[0] : '../icons/icon-48.png';

      card.innerHTML = `
        <div class="shelf-thumb">
          <img src="${thumb}" onerror="this.src='../icons/icon-48.png'"/>
          <span style="position:absolute;top:8px;right:8px;background:#151924;color:#F0541F;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;">🔥 ${days}d</span>
        </div>
        <div class="shelf-meta">
          <div style="font-weight:600;font-size:13.5px;">${ad.page_name}</div>
          <div style="font-size:12px;color:#9CA3AF;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${ad.hook || ad.body}</div>
        </div>
      `;

      card.addEventListener('click', () => openDrawer(ad));
      return card;
    }

    winningList.forEach(a => shelfWinning.appendChild(makeCard(a)));
    videoList.forEach(a => shelfVideos.appendChild(makeCard(a)));
    staticList.forEach(a => shelfStatics.appendChild(makeCard(a)));
  }

  function openDrawer(ad) {
    activeInspectedAd = ad;
    document.body.classList.add('drawer-open');

    elDrawerBrand.textContent = ad.page_name || 'Advertiser';
    elDrawerAdId.textContent = `Library ID: ${ad.ad_archive_id}`;

    if (ad.format === 'Video' && ad.videos && ad.videos[0]) {
      elDrawerMediaBox.innerHTML = `<video controls autoplay muted src="${ad.videos[0].url}" style="width:100%;height:100%;"></video>`;
    } else if (ad.images && ad.images[0]) {
      elDrawerMediaBox.innerHTML = `<img src="${ad.images[0]}" style="width:100%;height:100%;object-fit:contain;"/>`;
    } else {
      elDrawerMediaBox.innerHTML = `<div style="color:#666;padding:40px;">No Media Preview</div>`;
    }

    elDrawerCopy.textContent = ad.body || ad.headline || 'No copy available.';
    elDrawerDays.textContent = `${ad.active_days || 1} Days Active`;
    elDrawerFormat.textContent = ad.format || 'Image';
    elDrawerLive.href = `https://www.facebook.com/ads/library/?id=${ad.ad_archive_id}`;
  }

  function closeDrawer() {
    document.body.classList.remove('drawer-open');
    elDrawerMediaBox.innerHTML = '';
    activeInspectedAd = null;
  }

  function attachEvents() {
    elDrawerClose.addEventListener('click', closeDrawer);
    elDrawerBackdrop.addEventListener('click', closeDrawer);

    elDrawerDownload.addEventListener('click', () => {
      if (activeInspectedAd) {
        const id = activeInspectedAd.ad_archive_id;
        const page = (activeInspectedAd.page_name || 'Brand').replace(/[^a-zA-Z0-9_-]/g, '_');
        const days = activeInspectedAd.active_days || 1;
        const vUrl = (activeInspectedAd.format === 'Video' && activeInspectedAd.videos && activeInspectedAd.videos[0])
          ? activeInspectedAd.videos[0].hd_url || activeInspectedAd.videos[0].url
          : (activeInspectedAd.images && activeInspectedAd.images[0]) ? activeInspectedAd.images[0] : '';
        if (vUrl) {
          chrome.runtime.sendMessage({
            type: 'DOWNLOAD_MEDIA',
            url: vUrl,
            filename: `${page}_${days}d_${id}.${activeInspectedAd.format === 'Video' ? 'mp4' : 'jpg'}`
          });
        }
      }
    });

    elBtnSort.addEventListener('click', () => {
      if (allAds.length === 0) {
        alert('Please capture or load demo ads first.');
        return;
      }
      elBtnSort.disabled = true;
      elBtnSort.textContent = '✨ Sorting...';
      sphereEngine.flyToSort(() => {
        elStage.style.display = 'none';
        elShelves.style.display = 'flex';
        renderShelves();
        elBtnSort.disabled = false;
        elBtnSort.textContent = '✨ Finish & Sort Piles';
      });
    });

    elBtnBack.addEventListener('click', () => {
      elShelves.style.display = 'none';
      elStage.style.display = 'flex';
      sphereEngine.setAds(allAds);
    });

    elBtnExcel.addEventListener('click', () => {
      AdExporters.exportToExcel(allAds, 'AdSphere_3D_Meta_Ads.xlsx');
    });

    elBtnZip.addEventListener('click', () => {
      AdExporters.downloadMediaZip(allAds, 'Orbit_Creatives');
    });

    elBtnDemo.addEventListener('click', async () => {
      const demo = [
        {
          ad_archive_id: '992831001',
          page_name: 'Nike Running',
          start_date: new Date(Date.now() - 84 * 86400000).toISOString(),
          active_days: 84,
          format: 'Video',
          headline: 'Vaporfly 3 Released',
          body: 'Stop fighting your shoes. Maximum energy return on every stride.',
          hook: 'Stop fighting your shoes. Maximum energy return on every stride.',
          videos: [{ url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4' }],
          images: ['https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&h=400&fit=crop']
        },
        {
          ad_archive_id: '992831002',
          page_name: 'Gymshark',
          start_date: new Date(Date.now() - 62 * 86400000).toISOString(),
          active_days: 62,
          format: 'Carousel',
          headline: 'Power Seamless Collection',
          body: 'Squat proof. Sweat wicking. 20% off with code LIFT20.',
          hook: 'Squat proof. Sweat wicking. 20% off with code LIFT20.',
          videos: [],
          images: ['https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&h=400&fit=crop']
        },
        {
          ad_archive_id: '992831003',
          page_name: 'Ridge Wallet',
          start_date: new Date(Date.now() - 110 * 86400000).toISOString(),
          active_days: 110,
          format: 'Video',
          headline: 'Ditch the Dad Wallet',
          body: 'Still sitting on a 2-inch leather brick? Block RFID theft and carry 60% less bulk.',
          hook: 'Still sitting on a 2-inch leather brick? Block RFID theft and carry 60% less bulk.',
          videos: [{ url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' }],
          images: ['https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&h=400&fit=crop']
        },
        {
          ad_archive_id: '992831004',
          page_name: 'Lululemon',
          start_date: new Date(Date.now() - 14 * 86400000).toISOString(),
          active_days: 14,
          format: 'Image',
          headline: 'Align High-Rise Pants',
          body: 'Weightless buttery-soft feel. Free shipping on all orders.',
          hook: 'Weightless buttery-soft feel. Free shipping on all orders.',
          videos: [],
          images: ['https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=600&h=400&fit=crop']
        }
      ];

      await AdDB.putBatch(demo);
      await reloadOrbit();
      alert('Demo 3D Orbit loaded with 4 live campaigns! Drag the Earth to rotate.');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
