// AdSorted - IndexedDB Storage Manager (Native Async/Await)
// High-performance, zero-dependency local database for storing thousands of scraped Meta ads.

const AdDB = (function () {
  const DB_NAME = 'AdSortedDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'ads';
  let dbInstance = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      if (dbInstance) return resolve(dbInstance);

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'ad_archive_id' });
          store.createIndex('page_id', 'page_id', { unique: false });
          store.createIndex('page_name', 'page_name', { unique: false });
          store.createIndex('active_days', 'active_days', { unique: false });
          store.createIndex('format', 'format', { unique: false });
          store.createIndex('is_active', 'is_active', { unique: false });
          store.createIndex('start_date', 'start_date', { unique: false });
          store.createIndex('captured_at', 'captured_at', { unique: false });
        }
      };

      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        resolve(dbInstance);
      };

      request.onerror = (event) => {
        reject(event.target.error);
      };
    });
  }

  return {
    async init() {
      return await openDB();
    },

    async putAd(ad) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(ad);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },

    async putBatch(ads) {
      if (!ads || !ads.length) return 0;
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        let added = 0;
        ads.forEach(ad => {
          store.put(ad);
          added++;
        });
        tx.oncomplete = () => resolve(added);
        tx.onerror = () => reject(tx.error);
      });
    },

    async getAllAds() {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    },

    async getAd(id) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(String(id));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },

    async deleteAd(id) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(String(id));
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    },

    async clearAll() {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.clear();
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    },

    async getMetrics() {
      const ads = await this.getAllAds();
      const total = ads.length;
      if (total === 0) {
        return {
          total: 0,
          uniquePages: 0,
          formatCounts: { Video: 0, Image: 0, Carousel: 0 },
          winningCount: 0,
          durationBuckets: { testing: 0, validating: 0, winning: 0, evergreen: 0 },
          topPages: [],
          topCTAs: []
        };
      }

      const pagesMap = new Map();
      const ctaMap = new Map();
      const formats = { Video: 0, Image: 0, Carousel: 0 };
      const duration = {
        testing: 0,    // 0 - 7 days
        validating: 0, // 8 - 30 days
        winning: 0,    // 31 - 90 days
        evergreen: 0   // 90+ days
      };

      let winningCount = 0;

      ads.forEach(ad => {
        // Page counts
        const page = ad.page_name || 'Unknown';
        pagesMap.set(page, (pagesMap.get(page) || 0) + 1);

        // Format
        const fmt = ad.format || 'Image';
        formats[fmt] = (formats[fmt] || 0) + 1;

        // CTA
        const cta = ad.cta_type || ad.cta_text || 'None';
        ctaMap.set(cta, (ctaMap.get(cta) || 0) + 1);

        // Duration buckets
        const days = ad.active_days || 1;
        if (days >= 30) winningCount++;

        if (days <= 7) duration.testing++;
        else if (days <= 30) duration.validating++;
        else if (days <= 90) duration.winning++;
        else duration.evergreen++;
      });

      const topPages = Array.from(pagesMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      const topCTAs = Array.from(ctaMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      return {
        total,
        uniquePages: pagesMap.size,
        formatCounts: formats,
        winningCount,
        durationBuckets: duration,
        topPages,
        topCTAs
      };
    }
  };
})();
