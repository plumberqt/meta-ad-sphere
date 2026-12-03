// AdSphere - MAIN World Universal Sniffer (Meta Ads Library + Google Ads Transparency)
// Runs in page context to intercept Meta /api/graphql/ and Google /anji/_/rpc/ traffic.

(function (global) {
  'use strict';

  const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  const EVENT_NAME = 'ADSPHERE_ADS_CAPTURED';

  if (isBrowser) {
    if (window.__ADSPHERE_SNIFFER_INITIALIZED__) return;
    window.__ADSPHERE_SNIFFER_INITIALIZED__ = true;
  }

  const capturedAds = new Map();
  let lastGoogleKey = '';

  function unescapeEntities(s) {
    return String(s || '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function formatDurationMeta(startSec, endSec, isActive) {
    const startNum = startSec ? Number(startSec) : null;
    let endNum = endSec ? Number(endSec) : null;
    if (!endNum && isActive) {
      endNum = Math.floor(Date.now() / 1000);
    }
    let activeDays = 1;
    if (startNum && endNum) {
      activeDays = Math.max(1, Math.floor((endNum - startNum) / 86400));
    }
    const startDateIso = startNum ? new Date(startNum * 1000).toISOString() : new Date().toISOString();
    const endDateIso = endNum && !isActive ? new Date(endNum * 1000).toISOString() : null;
    return { activeDays, startDateIso, endDateIso };
  }

  function normalizeMetaAdObject(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const adArchiveId = raw.ad_archive_id || raw.adArchiveID || raw.id;
    if (!adArchiveId) return null;

    const snap = raw.snapshot || {};
    const pageName = String(raw.page_name || snap.page_name || 'Advertiser');
    const pageId = String(raw.page_id || snap.page_id || '');
    const pageAvatar = snap.page_profile_picture_url || raw.page_profile_picture_url || '';
    const igActor = snap.instagram_actor || snap.instagram_profile_uri || raw.instagram_actor || '';

    const isActive = raw.isActive !== undefined ? Boolean(raw.isActive) : (snap.is_active !== undefined ? Boolean(snap.is_active) : true);
    const { activeDays, startDateIso, endDateIso } = formatDurationMeta(
      raw.startDate || snap.start_date,
      raw.endDate || snap.end_date,
      isActive
    );

    const videos = [];
    if (Array.isArray(snap.videos)) {
      snap.videos.forEach(v => {
        const url = v.video_hd_url || v.video_sd_url;
        if (url) {
          videos.push({
            url,
            hd_url: v.video_hd_url || '',
            sd_url: v.video_sd_url || '',
            preview_url: v.video_preview_image_url || ''
          });
        }
      });
    }

    const images = [];
    if (Array.isArray(snap.images)) {
      snap.images.forEach(img => {
        const url = img.original_image_url || img.resized_image_url;
        if (url && url !== pageAvatar) images.push(url);
      });
    }

    const cards = [];
    if (Array.isArray(snap.cards)) {
      snap.cards.forEach((c, idx) => {
        const cardImg = c.original_image_url || c.resized_image_url || '';
        const cardVid = c.video_hd_url || c.video_sd_url || '';
        cards.push({
          index: idx,
          title: c.title || '',
          body: c.body || '',
          link_url: c.link_url || '',
          image_url: cardImg,
          video_url: cardVid
        });
        if (cardImg && cardImg !== pageAvatar) images.push(cardImg);
        if (cardVid) {
          videos.push({
            url: cardVid,
            hd_url: c.video_hd_url || '',
            sd_url: c.video_sd_url || '',
            preview_url: c.video_preview_image_url || cardImg
          });
        }
      });
    }

    let format = 'Image';
    let mediaType = 'single_post';
    if (cards.length > 1) {
      format = 'Carousel';
      mediaType = 'carousel';
    } else if (videos.length > 0) {
      format = 'Video';
      mediaType = 'video';
    }

    let thumbnailUrl = '';
    let videoUrl = '';
    if (format === 'Video' && videos.length > 0) {
      thumbnailUrl = videos[0].preview_url || images[0] || '';
      videoUrl = videos[0].hd_url || videos[0].sd_url || videos[0].url || '';
    } else if (format === 'Carousel' && cards.length > 0) {
      thumbnailUrl = cards[0].image_url || images[0] || '';
      videoUrl = cards[0].video_url || '';
    } else if (images.length > 0) {
      thumbnailUrl = images[0];
    }
    if (!thumbnailUrl && snap.video_preview_image_url) {
      thumbnailUrl = snap.video_preview_image_url;
    }

    let bodyText = '';
    if (typeof snap.body === 'string') bodyText = snap.body;
    else if (snap.body?.text) bodyText = snap.body.text;
    else if (snap.body?.markup?.text) bodyText = snap.body.markup.text;
    else if (cards.length > 0 && cards[0].body) bodyText = cards[0].body;
    else if (raw.ad_creative_body) bodyText = raw.ad_creative_body;

    let headline = snap.title || snap.headline || '';
    if (!headline && cards.length > 0 && cards[0].title) headline = cards[0].title;

    const caption = snap.caption || snap.link_description || snap.display_format || '';
    const linkUrl = snap.link_url || (cards[0]?.link_url) || raw.destination_url || '';
    const ctaText = snap.cta_text || snap.cta_type || 'Learn More';
    const lines = bodyText.split('\n').filter(l => l.trim().length > 0);
    const hook = lines.slice(0, 3).join(' ').slice(0, 150) || headline || pageName;

    const platforms = new Set();
    const rawPlatforms = raw.publisher_platform || snap.publisher_platform || ['FACEBOOK', 'INSTAGRAM'];
    if (Array.isArray(rawPlatforms)) rawPlatforms.forEach(p => platforms.add(String(p).toLowerCase()));
    else if (typeof rawPlatforms === 'string') platforms.add(rawPlatforms.toLowerCase());
    if (platforms.size === 0) {
      platforms.add('facebook');
      platforms.add('instagram');
    }

    return {
      source: 'meta',
      channel: 'Meta Ads',
      ad_archive_id: String(adArchiveId),
      id: String(adArchiveId),
      page_id: pageId,
      page_name: pageName,
      page_avatar: pageAvatar,
      page_profile_picture_url: pageAvatar,
      instagram_actor: igActor ? (igActor.startsWith('@') ? igActor : `@${igActor}`) : '',
      facebook_page_url: pageId ? `https://facebook.com/${pageId}` : '',
      start_date: startDateIso,
      end_date: endDateIso,
      is_active: isActive,
      active_days: activeDays,
      duration_short: `${activeDays}d`,
      duration_formatted: `${activeDays} days`,
      format,
      mediaType,
      thumbnailUrl,
      preview_url: thumbnailUrl,
      videoUrl,
      headline,
      body: bodyText,
      caption,
      hook,
      cta_text: ctaText,
      link_url: linkUrl,
      destinationUrl: linkUrl,
      platforms: Array.from(platforms),
      publisher_platforms: Array.from(platforms),
      videos,
      images: Array.from(new Set(images)),
      cards,
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://www.facebook.com/ads/library/?id=${adArchiveId}`
    };
  }

  // ---- Google Ads Transparency Helpers ----
  const G_FORMAT_MAP = { 1: 'Text', 2: 'Image', 3: 'Video' };

  function parseGTimeMs(val) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
    const s = String(val['1'] ?? '');
    return /^\d{9,11}$/.test(s) ? Number(s) * 1000 : null;
  }

  function extractGooglePreviewRefs(obj) {
    const out = { image: '', preview: '', videoId: '' };
    const seen = new Set();

    function walk(v, depth) {
      if (v == null || depth > 12) return;
      if (typeof v === 'string') {
        if (seen.has(v)) return;
        seen.add(v);
        if (/<img/i.test(v)) {
          const src = (v.match(/src=["']([^"']+)["']/i) || [])[1];
          if (src && !out.image) out.image = unescapeEntities(src);
        }
        const urls = v.match(/https?:\/\/[^"'\s<>]+/g) || [];
        for (let i = 0; i < urls.length; i++) {
          const u = unescapeEntities(urls[i]);
          const ytThumb = u.match(/ytimg\.com\/vi\/([\w-]{6,})/);
          const ytLink = u.match(/youtube\.com\/(?:watch\?v=|embed\/)([\w-]{6,})|youtu\.be\/([\w-]{6,})/);
          if (ytThumb && !out.videoId) {
            out.videoId = ytThumb[1];
          } else if (ytLink && !out.videoId) {
            out.videoId = ytLink[1] || ytLink[2];
          } else if ((/simgad|\.(jpe?g|png|gif|webp)(\?|$)/i.test(u)) && !out.image) {
            out.image = u;
          } else if (/content\.js|displayads-formats|\/ads\/preview\//i.test(u) && !out.preview) {
            out.preview = u;
          }
        }
        return;
      }
      if (typeof v === 'object') {
        Object.keys(v).forEach(k => walk(v[k], depth + 1));
      }
    }

    walk(obj, 0);
    return out;
  }

  function isGoogleCreativeObj(o) {
    return Boolean(
      o && typeof o === 'object' && !Array.isArray(o) &&
      typeof o['2'] === 'string' && /^CR\d{6,}/.test(o['2']) &&
      typeof o['1'] === 'string' && /^AR\d{6,}/.test(o['1'])
    );
  }

  function normalizeGoogleRpcItem(item, isDetail = false, region = '') {
    const c = item && item.c ? item.c : item;
    if (!isGoogleCreativeObj(c)) return null;

    const advId = String(c['1']);
    const id = String(c['2']);
    const fmtNum = Number(isDetail ? (c['8'] ?? c['4']) : (c['4'] ?? c['8']));
    const times = Object.keys(c)
      .map(k => parseGTimeMs(c[k]))
      .filter(t => t !== null)
      .sort((a, b) => a - b);

    let firstMs = parseGTimeMs(c['6']);
    let lastMs = parseGTimeMs(c['7']);
    if (isDetail) {
      lastMs = parseGTimeMs(c['4']) || lastMs;
      firstMs = firstMs || (times.length > 1 ? times[0] : null);
    }
    if (!firstMs && times.length > 1) firstMs = times[0];
    if (!lastMs && times.length > 0) lastMs = times[times.length - 1];

    const refs = extractGooglePreviewRefs(isDetail ? (c['5'] || c) : (c['3'] || c));
    const domain = typeof c['14'] === 'string' && c['14'].includes('.') ? c['14'].toLowerCase() : '';
    const pageName = typeof c['12'] === 'string' && c['12'] ? c['12'] : (domain || advId);
    const format = G_FORMAT_MAP[fmtNum] || (refs.videoId ? 'Video' : (refs.image ? 'Image' : 'Text'));
    const mediaType = format === 'Video' ? 'video' : (format === 'Text' ? 'text' : 'single_post');

    const now = Date.now();
    const isActive = Boolean(lastMs && (now - lastMs) < 3 * 86400000);
    const activeDays = firstMs && lastMs ? Math.max(1, Math.round((lastMs - firstMs) / 86400000) + 1) : 1;
    const thumbnailUrl = refs.image || (refs.videoId ? `https://i.ytimg.com/vi/${refs.videoId}/hqdefault.jpg` : '');
    const youtubeUrl = refs.videoId ? `https://www.youtube.com/watch?v=${refs.videoId}` : '';
    const reg = region && region !== 'anywhere' ? `?region=${encodeURIComponent(region)}` : '';

    return {
      source: 'google',
      channel: 'Google Ads',
      ad_archive_id: id,
      id,
      page_id: advId,
      page_name: pageName,
      domain,
      page_avatar: '',
      page_profile_picture_url: '',
      instagram_actor: domain || '',
      facebook_page_url: `https://adstransparency.google.com/advertiser/${advId}${reg}`,
      advertiser_url: `https://adstransparency.google.com/advertiser/${advId}${reg}`,
      start_date: firstMs ? new Date(firstMs).toISOString() : new Date().toISOString(),
      end_date: !isActive && lastMs ? new Date(lastMs).toISOString() : null,
      is_active: isActive,
      active_days: activeDays,
      duration_short: `${activeDays}d`,
      duration_formatted: `${activeDays} days`,
      format,
      mediaType,
      thumbnailUrl,
      preview_url: thumbnailUrl,
      google_preview_url: refs.preview || '',
      videoUrl: '',
      videoId: refs.videoId || '',
      youtubeUrl,
      headline: domain ? `${pageName} (${domain})` : pageName,
      body: '',
      caption: domain || '',
      hook: domain || pageName,
      cta_text: 'Learn More',
      link_url: domain ? `https://${domain}` : '',
      destinationUrl: domain ? `https://${domain}` : '',
      platforms: format === 'Video' ? ['google', 'youtube'] : ['google'],
      publisher_platforms: ['google'],
      videos: [],
      images: refs.image ? [refs.image] : [],
      cards: [],
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://adstransparency.google.com/advertiser/${advId}/creative/${id}${reg}`,
      dimensions: format === 'Video' ? { width: 1280, height: 720 } : { width: 1080, height: 1080 },
      dimension_str: format === 'Video' ? '1280x720' : 'Responsive',
      aspect_ratio: format === 'Video' ? '16:9' : '1:1',
      aspect_label: format === 'Video' ? '16:9 YouTube / Video' : 'Google Responsive / Display'
    };
  }

  function emitAds(newAds) {
    if (!isBrowser || !newAds || !newAds.length) return;
    window.dispatchEvent(new CustomEvent(EVENT_NAME, {
      detail: { newAds, totalCount: capturedAds.size }
    }));
    window.dispatchEvent(new CustomEvent('AD_SNIFFER_CAPTURED', {
      detail: { newAds, totalCount: capturedAds.size }
    }));
    window.postMessage({
      type: 'AD_SNIFFER_CAPTURED',
      newAds,
      totalCount: capturedAds.size
    }, '*');
  }

  function handleMetaBatch(rawList) {
    if (!rawList || !rawList.length) return;
    const newAds = [];
    rawList.forEach(raw => {
      const normalized = normalizeMetaAdObject(raw);
      if (normalized && !capturedAds.has(normalized.ad_archive_id)) {
        capturedAds.set(normalized.ad_archive_id, normalized);
        newAds.push(normalized);
      }
    });
    emitAds(newAds);
  }

  function recursivelyExtractMetaAds(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 10) return;
    if (Array.isArray(obj)) {
      obj.forEach(item => recursivelyExtractMetaAds(item, depth + 1));
      return;
    }
    if (obj.ad_archive_id || obj.adArchiveID) handleMetaBatch([obj]);
    if (Array.isArray(obj.collated_results)) handleMetaBatch(obj.collated_results);
    Object.keys(obj).forEach(key => recursivelyExtractMetaAds(obj[key], depth + 1));
  }

  function getGoogleSearchKey() {
    if (!isBrowser) return '';
    try {
      const u = new URL(location.href);
      const adv = (u.pathname.match(/\/advertiser\/(AR\w+)/) || [])[1] || '';
      return [adv, u.searchParams.get('domain') || '', u.searchParams.get('region') || ''].join('|');
    } catch (_) {
      return '';
    }
  }

  function collectGoogleRpcText(text, url) {
    if (!text) return;
    const key = getGoogleSearchKey();
    if (key !== lastGoogleKey) {
      lastGoogleKey = key;
    }

    let parsed;
    try {
      parsed = JSON.parse(String(text).replace(/^\)\]\}'\s*/, ''));
    } catch (_) {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;

    const isDetail = /GetCreativeById/i.test(url || '');
    const list = Array.isArray(parsed['1'])
      ? parsed['1']
      : (isGoogleCreativeObj(parsed['1']) ? [parsed['1']] : []);

    let reg = '';
    try {
      reg = isBrowser ? (new URL(location.href).searchParams.get('region') || '') : '';
    } catch (_) {}

    const out = [];
    list.forEach(rawItem => {
      const normalized = normalizeGoogleRpcItem(rawItem, isDetail, reg);
      if (!normalized) return;
      const existing = capturedAds.get(normalized.id);
      if (!existing || isDetail) {
        const merged = existing ? { ...existing, ...normalized, headline: existing.headline || normalized.headline } : normalized;
        capturedAds.set(normalized.id, merged);
        out.push(merged);
      }
    });
    emitAds(out);
  }

  if (isBrowser) {
    const isGoogleHost = () => location.hostname.includes('adstransparency.google.com');
    const isGoogleRpcUrl = (u) => /\/anji\/_\/rpc\/(SearchService\/SearchCreatives|LookupService\/GetCreativeById)/i.test(u || '');

    window.addEventListener('message', (e) => {
      if (e.source !== window || !e.data) return;
      if (e.data.type === 'AD_SNIFFER_RESET') {
        capturedAds.clear();
      }
    });

    function scanEmbeddedMetaScripts() {
      if (isGoogleHost()) return;
      try {
        document.querySelectorAll('script[type="application/json"]').forEach(script => {
          const text = script.textContent;
          if (text && (text.includes('ad_archive_id') || text.includes('collated_results') || text.includes('search_results_connection'))) {
            try { recursivelyExtractMetaAds(JSON.parse(text)); } catch (_) {}
          }
        });
      } catch (_) {}
    }

    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__adSniffUrl = String(url || '');
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      this.addEventListener('load', function () {
        try {
          const url = this.responseURL || this.__adSniffUrl || '';
          if (isGoogleHost() && isGoogleRpcUrl(url)) {
            const txt = (this.responseType === '' || this.responseType === 'text')
              ? this.responseText
              : (this.responseType === 'json' && this.response ? JSON.stringify(this.response) : '');
            collectGoogleRpcText(txt, url);
          } else if (!isGoogleHost() && url.includes('graphql')) {
            const respText = this.responseText;
            if (!respText) return;
            try {
              recursivelyExtractMetaAds(JSON.parse(respText));
            } catch (_) {
              respText.split('\n').forEach(line => {
                const trimmed = line.trim();
                if (trimmed) {
                  try { recursivelyExtractMetaAds(JSON.parse(trimmed)); } catch (e) {}
                }
              });
            }
          }
        } catch (_) {}
      });
      return origSend.apply(this, arguments);
    };

    const origFetch = window.fetch;
    window.fetch = async function () {
      const response = await origFetch.apply(this, arguments);
      try {
        const url = typeof arguments[0] === 'string' ? arguments[0] : arguments[0]?.url;
        if (url && isGoogleHost() && isGoogleRpcUrl(url)) {
          response.clone().text().then(txt => collectGoogleRpcText(txt, url)).catch(() => {});
        } else if (url && !isGoogleHost() && url.includes('graphql')) {
          response.clone().text().then(text => {
            if (!text) return;
            try {
              recursivelyExtractMetaAds(JSON.parse(text));
            } catch (_) {
              text.split('\n').forEach(line => {
                const trimmed = line.trim();
                if (trimmed) {
                  try { recursivelyExtractMetaAds(JSON.parse(trimmed)); } catch (e) {}
                }
              });
            }
          }).catch(() => {});
        }
      } catch (_) {}
      return response;
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scanEmbeddedMetaScripts);
    } else {
      scanEmbeddedMetaScripts();
    }
    setInterval(scanEmbeddedMetaScripts, 2500);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      normalizeMetaAdObject,
      normalizeGoogleRpcItem,
      extractGooglePreviewRefs,
      isGoogleCreativeObj
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
