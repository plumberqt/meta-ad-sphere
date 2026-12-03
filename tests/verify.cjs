const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const EXT_ROOT = path.resolve(__dirname, '..');

test('manifest.json is valid MV3 with Meta & Google hosts and existing files', () => {
  const raw = fs.readFileSync(path.join(EXT_ROOT, 'manifest.json'), 'utf8');
  const m = JSON.parse(raw);
  assert.equal(m.manifest_version, 3);
  assert.ok(m.host_permissions.includes('https://adstransparency.google.com/*'));
  assert.ok(m.host_permissions.includes('https://*.facebook.com/ads/library/*'));

  assert.ok(fs.existsSync(path.join(EXT_ROOT, m.background.service_worker)));
  for (const cs of m.content_scripts) {
    assert.ok(cs.matches.includes('https://adstransparency.google.com/*'));
    for (const file of cs.js) {
      assert.ok(fs.existsSync(path.join(EXT_ROOT, file)), `Missing ${file}`);
    }
  }
});

test('MAIN world sniffer normalizes Meta GraphQL & Google Ads RPC payloads', () => {
  const sniffer = require(path.join(EXT_ROOT, 'content-scripts/inject.js'));

  const metaAd = sniffer.normalizeMetaAdObject({
    ad_archive_id: '777888999',
    page_name: 'Adidas',
    page_id: '9876',
    startDate: Math.floor(Date.now() / 1000) - 35 * 86400,
    isActive: true,
    snapshot: {
      page_profile_picture_url: 'https://cdn.example/avatar.jpg',
      images: [{ original_image_url: 'https://cdn.example/hero.jpg' }],
      title: 'Ultraboost Light',
      body: { text: 'Feel the energy return.' }
    }
  });

  assert.equal(metaAd.source, 'meta');
  assert.equal(metaAd.format, 'Image');
  assert.equal(metaAd.thumbnailUrl, 'https://cdn.example/hero.jpg');
  assert.ok(metaAd.active_days >= 34);

  const googleAd = sniffer.normalizeGoogleRpcItem({
    kind: 'search',
    c: {
      1: 'AR012345678901',
      2: 'CR098765432109',
      4: 2,
      6: { 1: String(Math.floor(Date.now() / 1000) - 10 * 86400) },
      7: { 1: String(Math.floor(Date.now() / 1000)) },
      12: 'HubSpot',
      14: 'hubspot.com',
      3: {
        a: 'https://tpc.googlesyndication.com/archive/simgad/555666777'
      }
    }
  }, false, 'US');

  assert.equal(googleAd.source, 'google');
  assert.equal(googleAd.channel, 'Google Ads');
  assert.equal(googleAd.format, 'Image');
  assert.equal(googleAd.thumbnailUrl, 'https://tpc.googlesyndication.com/archive/simgad/555666777');
});

test('OrbitalSphere resolves media safely, samples large sets, and computes 3D unit lattice', () => {
  const OrbitalSphere = require(path.join(EXT_ROOT, 'lib/orbital-engine.js'));

  const vidOnly = OrbitalSphere.resolveTileMedia({
    format: 'Video',
    videos: [{ url: 'https://cdn.example/ad.mp4' }]
  });
  assert.equal(vidOnly.imgUrl, '');
  assert.equal(vidOnly.videoUrl, 'https://cdn.example/ad.mp4');

  const sampled = OrbitalSphere.sampleRepresentativeAds(
    Array.from({ length: 180 }, (_, i) => ({
      id: `a_${i}`,
      source: i % 2 === 0 ? 'google' : 'meta',
      page_name: `Brand_${i % 6}`,
      active_days: i + 1
    }))
  );
  assert.equal(sampled.length, 72);
  assert.ok(sampled.some(x => x.source === 'google'));

  const pts = OrbitalSphere.computeFibonacciUnitPoints(48);
  assert.equal(pts.length, 48);
  for (const p of pts) {
    assert.ok(Math.abs(Math.hypot(p.ux, p.uy, p.uz) - 1) < 1e-6);
  }
});

test('Service worker enforces session epoch across reset and decodes Google preview overlay', async () => {
  const storageData = {};
  const sessionData = {};
  const listeners = [];

  const chromeMock = {
    action: { onClicked: { addListener: () => {} } },
    runtime: {
      getURL: (p) => `chrome-extension://test/${p}`,
      onMessage: { addListener: (fn) => listeners.push(fn) },
      sendMessage: async () => {},
      lastError: null
    },
    storage: {
      local: {
        get: (keys, cb) => cb({ ...storageData }),
        set: (obj, cb) => { Object.assign(storageData, obj); if (cb) cb(); },
        remove: (keys, cb) => { keys.forEach(k => delete storageData[k]); if (cb) cb(); }
      },
      session: {
        get: async () => ({ ...sessionData }),
        set: async (obj) => { Object.assign(sessionData, obj); }
      }
    },
    tabs: { query: (q, cb) => { if (cb) cb([]); return Promise.resolve([]); }, sendMessage: async () => {} },
    windows: { update: async () => {} },
    downloads: { download: (_, cb) => cb && cb(1) }
  };

  const swCode = fs.readFileSync(path.join(EXT_ROOT, 'background/service-worker.js'), 'utf8');
  const ctx = {
    chrome: chromeMock,
    console,
    URL,
    Blob,
    Response,
    TextDecoder,
    DecompressionStream: global.DecompressionStream,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    fetch: async () => ({ ok: false })
  };
  vm.runInNewContext(swCode, ctx);

  const callSw = (msg) => new Promise((resolve) => {
    listeners[0](msg, { tab: { id: 1 } }, resolve);
  });

  const r1 = await callSw({ type: 'ss:items', epoch: 0, items: [{ id: 'ad1', page_name: 'A' }] });
  assert.equal(r1.total, 1);

  const rClear = await callSw({ type: 'ss:clear' });
  assert.equal(rClear.epoch, 1);
  assert.equal(storageData.ad_library_items, undefined);

  const rStale = await callSw({ type: 'ss:items', epoch: 0, items: [{ id: 'stale1', page_name: 'Old' }] });
  assert.equal(rStale.stale, true);

  const rFresh = await callSw({ type: 'ss:items', epoch: 1, items: [{ id: 'new1', page_name: 'New' }] });
  assert.equal(rFresh.total, 1);

  const field = (num, bytes) => Buffer.concat([Buffer.from([(num << 3) | 2, bytes.length]), bytes]);
  const named = (k, v) => field(9, Buffer.concat([
    field(1, Buffer.from(k, 'utf8')),
    field(2, field(1, Buffer.from(v, 'utf8')))
  ]));
  const proto = Buffer.concat([named('headline', 'Scale with Google Ads'), named('description', 'Instant setup')]);
  const gz = zlib.gzipSync(proto).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const decoded = await callSw({
    type: 'FETCH_GOOGLE_PREVIEW',
    url: `https://displayads-formats.googleusercontent.com/ads/preview/content.js?overlay=${gz}`
  });
  assert.equal(decoded.ok, true);
  assert.equal(decoded.headline, 'Scale with Google Ads');
  assert.equal(decoded.description, 'Instant setup');
});

test('content.js Reset -> Start Capture starts at 0 and Auto-Scroll increments newly appearing ads', () => {
  const code = fs.readFileSync(path.join(EXT_ROOT, 'content-scripts/content.js'), 'utf8');
  const sentMessages = [];
  const shadowElements = new Map();
  let autoScrollTickFn = null;

  function makeEl(tag, attrs = {}) {
    return {
      tagName: tag.toUpperCase(),
      style: {},
      dataset: {},
      classList: { _s: new Set(), add(c){this._s.add(c);}, remove(c){this._s.delete(c);}, toggle(){} },
      children: [],
      attributes: attrs,
      parentElement: null,
      textContent: attrs.textContent || '',
      innerHTML: '',
      href: attrs.href || '',
      src: attrs.src || '',
      currentSrc: attrs.src || '',
      clientWidth: 320,
      clientHeight: 360,
      naturalWidth: 1080,
      naturalHeight: 1080,
      isConnected: true,
      _listeners: {},
      getAttribute(k) { return this.attributes[k] || ''; },
      querySelector(sel) {
        if (sel === 'img, video, [role="img"]' || sel === 'img') return this._img || null;
        if (sel === '.adsphere-badge' || sel === '.adsphere-analyze-wrapper') return null;
        if (sel === '.adsphere-card-checkbox') return makeEl('input');
        if (sel === '.adsphere-btn-analyze') return makeEl('button');
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'span, div, p') return [1,2,3,4,5,6].map(() => makeEl('span'));
        if (sel === 'img') return this._img ? [this._img] : [];
        return [];
      },
      closest() { return null; },
      matches() { return false; },
      appendChild(ch) { ch.parentElement = this; this.children.push(ch); return ch; },
      insertAdjacentElement() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 320, height: 360 }; },
      addEventListener(ev, fn) { this._listeners[ev] = fn; }
    };
  }

  function makeAdCard(id) {
    const card = makeEl('div');
    const parent = makeEl('div');
    parent.children = [card, makeEl('div')];
    card.parentElement = parent;
    const link = makeEl('a', { href: `https://www.facebook.com/ads/library/?id=${id}` });
    link.parentElement = card;
    card._img = makeEl('img', { src: `https://scontent.xx.fbcdn.net/${id}.jpg` });
    return { card, link };
  }

  let domCards = [makeAdCard('111111111111'), makeAdCard('222222222222')];

  const shadowRoot = {
    _listeners: {},
    set innerHTML(_) {
      ['panel-pill','drag-header','status-dot','count-display','hint-display','btn-toggle-capture','btn-auto-scroll','selection-bar','selection-count-text','btn-toggle-select','confirm-box','btn-cancel-reset','btn-confirm-reset'].forEach(id => {
        shadowElements.set(id, makeEl('div'));
      });
    },
    getElementById(id) { return shadowElements.get(id) || makeEl('div'); },
    addEventListener(ev, fn) { this._listeners[ev] = fn; }
  };

  const doc = {
    readyState: 'complete',
    head: makeEl('head'),
    body: makeEl('body'),
    documentElement: { scrollHeight: 2400, scrollTop: 0 },
    scrollingElement: { scrollHeight: 2400, scrollTop: 0 },
    getElementById() { return null; },
    createElement(tag) {
      const el = makeEl(tag);
      if (tag === 'adsphere-floating-dock') el.attachShadow = () => shadowRoot;
      return el;
    },
    querySelector() { return null; },
    querySelectorAll(sel) {
      if (sel === 'a[href*="id="]') return domCards.map(c => c.link);
      return [];
    },
    addEventListener() {}
  };

  const timers = [];
  const intervals = [];
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    location: { href: 'https://www.facebook.com/ads/library/?q=adidas', hostname: 'www.facebook.com', pathname: '/ads/library/', search: '?q=adidas' },
    scrollBy({ top }) { win.scrollY += top; },
    getComputedStyle() { return { overflowY: 'visible' }; },
    addEventListener() {},
    postMessage() {}
  };

  const ctx = {
    window: win,
    document: doc,
    location: win.location,
    chrome: {
      runtime: {
        sendMessage: (m, cb) => { sentMessages.push(m); if (cb) cb({ ok: true, epoch: m.type === 'ss:clear' ? (m.epoch || 1) : 0 }); return Promise.resolve(); },
        onMessage: { addListener() {} }
      }
    },
    localStorage: { getItem: () => null, setItem: () => {} },
    MutationObserver: undefined,
    CustomEvent: function(n, o){ this.type = n; this.detail = o?.detail; },
    Intl,
    URLSearchParams,
    console,
    setTimeout: (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, ms, active: true }); return id; },
    clearTimeout: (id) => { const t = timers.find(x => x.id === id); if (t) t.active = false; },
    setInterval: (fn, ms) => { const id = intervals.length + 1; intervals.push({ id, fn, ms, active: true }); return id; },
    clearInterval: (id) => { const t = intervals.find(x => x.id === id); if (t) t.active = false; }
  };

  vm.runInNewContext(code, ctx);
  const triggerPill = (action) => shadowRoot._listeners.click({ target: { closest: () => ({ dataset: { a: action } }) } });

  triggerPill('toggle-capture');
  assert.equal(shadowElements.get('count-display').textContent, '2 ads captured');

  shadowElements.get('btn-confirm-reset')._listeners.click();
  assert.equal(shadowElements.get('count-display').textContent, '0 ads captured');

  triggerPill('toggle-capture');
  assert.equal(shadowElements.get('count-display').textContent, '0 ads captured');

  triggerPill('auto-scroll');
  domCards.push(makeAdCard('333333333333'));
  const startTimer = timers.find(t => t.active && t.ms === 250);
  assert.ok(startTimer, 'Expected AutoScroller start timer');
  startTimer.active = false;
  startTimer.fn();
  const settleTimer = timers.find(t => t.active && t.ms === 480);
  assert.ok(settleTimer, 'Expected AutoScroller 480ms settle scan timer');
  settleTimer.active = false;
  settleTimer.fn();
  assert.equal(shadowElements.get('count-display').textContent, '1 ads captured');
});

