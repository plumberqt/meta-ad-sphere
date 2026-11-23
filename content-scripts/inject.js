// AdSorted - MAIN World GraphQL & State Sniffer
// Injected into the true page execution context to intercept Meta's internal /api/graphql/ traffic
// and extract raw structured ad objects directly from memory.

(function () {
  'use strict';

  if (window.__ADSORTED_SNIFFER_INITIALIZED__) return;
  window.__ADSORTED_SNIFFER_INITIALIZED__ = true;

  const capturedAds = new Map();

  function normalizeAdObject(raw) {
    if (!raw || !raw.ad_archive_id) return null;
    const snap = raw.snapshot || {};

    const startDate = raw.startDate ? Number(raw.startDate) : null;
    let endDate = raw.endDate ? Number(raw.endDate) : null;
    const isActive = raw.isActive !== undefined ? Boolean(raw.isActive) : true;

    if (!endDate && isActive) {
      endDate = Math.floor(Date.now() / 1000);
    }

    let activeDays = 1;
    if (startDate && endDate) {
      activeDays = Math.max(1, Math.floor((endDate - startDate) / 86400));
    }

    // Extract videos
    const videos = [];
    if (snap.videos && Array.isArray(snap.videos)) {
      snap.videos.forEach(v => {
        const url = v.video_hd_url || v.video_sd_url;
        if (url) {
          videos.push({
            url: url,
            hd_url: v.video_hd_url || '',
            sd_url: v.video_sd_url || '',
            preview_url: v.video_preview_image_url || ''
          });
        }
      });
    }

    // Extract images
    const images = [];
    if (snap.images && Array.isArray(snap.images)) {
      snap.images.forEach(img => {
        const url = img.original_image_url || img.resized_image_url;
        if (url) images.push(url);
      });
    }

    // Extract carousel cards
    const cards = [];
    if (snap.cards && Array.isArray(snap.cards)) {
      snap.cards.forEach((c, idx) => {
        cards.push({
          index: idx,
          title: c.title || '',
          body: c.body || '',
          link_url: c.link_url || '',
          image_url: c.original_image_url || c.resized_image_url || '',
          video_url: c.video_hd_url || c.video_sd_url || ''
        });
        if (c.original_image_url) images.push(c.original_image_url);
        if (c.video_hd_url || c.video_sd_url) {
          videos.push({
            url: c.video_hd_url || c.video_sd_url,
            hd_url: c.video_hd_url || '',
            sd_url: c.video_sd_url || '',
            preview_url: c.video_preview_image_url || ''
          });
        }
      });
    }

    // Format detection
    let format = 'Image';
    if (cards.length > 1) {
      format = 'Carousel';
    } else if (videos.length > 0) {
      format = 'Video';
    } else if (images.length > 0) {
      format = 'Image';
    }

    // Primary Text (Body)
    const bodyText = typeof snap.body === 'string' ? snap.body : (snap.body?.text || '');
    
    // Hook: First 3 lines or first 120 chars
    const lines = bodyText.split('\n').filter(l => l.trim().length > 0);
    const hook = lines.slice(0, 3).join(' ').slice(0, 150);

    return {
      ad_archive_id: String(raw.ad_archive_id),
      page_id: String(raw.page_id || snap.page_id || ''),
      page_name: String(raw.page_name || snap.page_name || 'Unknown Advertiser'),
      page_like_count: raw.page_like_count || snap.page_like_count || 0,
      page_profile_picture_url: snap.page_profile_picture_url || '',
      start_date: startDate ? new Date(startDate * 1000).toISOString() : null,
      end_date: raw.endDate ? new Date(raw.endDate * 1000).toISOString() : null,
      is_active: isActive,
      active_days: activeDays,
      format: format,
      headline: snap.title || snap.headline || '',
      body: bodyText,
      hook: hook,
      caption: snap.caption || '',
      cta_type: snap.cta_type || '',
      cta_text: snap.cta_text || snap.cta_type || 'Learn More',
      link_url: snap.link_url || (cards[0]?.link_url) || '',
      publisher_platforms: raw.publisher_platform || snap.publisher_platform || ['FACEBOOK', 'INSTAGRAM'],
      videos: videos,
      images: Array.from(new Set(images)),
      cards: cards,
      eu_transparency: raw.eu_transparency || null,
      captured_at: new Date().toISOString()
    };
  }

  function handleBatch(rawList) {
    if (!rawList || !rawList.length) return;
    const newAds = [];
    rawList.forEach(raw => {
      const normalized = normalizeAdObject(raw);
      if (normalized && !capturedAds.has(normalized.ad_archive_id)) {
        capturedAds.set(normalized.ad_archive_id, normalized);
        newAds.push(normalized);
      }
    });

    if (newAds.length > 0) {
      window.dispatchEvent(new CustomEvent('ADSORTED_ADS_CAPTURED', {
        detail: {
          newAds: newAds,
          totalCount: capturedAds.size
        }
      }));
    }
  }

  // 1. Scan initial embedded HTML script tags for search_results_connection
  function scanEmbeddedScriptTags() {
    try {
      const scripts = document.querySelectorAll('script[type="application/json"]');
      scripts.forEach(script => {
        const text = script.textContent;
        if (text && text.includes('search_results_connection')) {
          try {
            const data = JSON.parse(text);
            function traverse(obj) {
              if (!obj || typeof obj !== 'object') return;
              if (obj.search_results_connection && obj.search_results_connection.edges) {
                const rawItems = [];
                obj.search_results_connection.edges.forEach(edge => {
                  const node = edge?.node;
                  if (node?.collated_results) {
                    node.collated_results.forEach(r => rawItems.push(r));
                  }
                });
                handleBatch(rawItems);
              }
              for (const k in obj) {
                if (Object.prototype.hasOwnProperty.call(obj, k)) {
                  traverse(obj[k]);
                }
              }
            }
            traverse(data);
          } catch (e) {}
        }
      });
    } catch (err) {}
  }

  // 2. Intercept XMLHttpRequest for /api/graphql/
  const originalXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', function () {
      try {
        if (this.responseURL && this.responseURL.includes('/api/graphql/')) {
          const respText = this.responseText;
          if (!respText) return;
          const payloads = [];
          try {
            payloads.push(JSON.parse(respText));
          } catch (_) {
            respText.split('\n').forEach(line => {
              const trimmed = line.trim();
              if (trimmed) {
                try { payloads.push(JSON.parse(trimmed)); } catch (e) {}
              }
            });
          }

          payloads.forEach(payload => {
            const edges = payload?.data?.ad_library_main?.search_results_connection?.edges;
            if (edges && Array.isArray(edges)) {
              const rawItems = [];
              edges.forEach(edge => {
                const node = edge?.node;
                if (node?.collated_results) {
                  node.collated_results.forEach(r => rawItems.push(r));
                }
              });
              handleBatch(rawItems);
            }
          });
        }
      } catch (err) {}
    });
    return originalXHRSend.apply(this, arguments);
  };

  // 3. Intercept window.fetch for /api/graphql/
  const originalFetch = window.fetch;
  window.fetch = async function () {
    const response = await originalFetch.apply(this, arguments);
    try {
      const url = typeof arguments[0] === 'string' ? arguments[0] : arguments[0]?.url;
      if (url && url.includes('/api/graphql/')) {
        const clone = response.clone();
        clone.text().then(text => {
          if (!text) return;
          const payloads = [];
          try {
            payloads.push(JSON.parse(text));
          } catch (_) {
            text.split('\n').forEach(line => {
              const trimmed = line.trim();
              if (trimmed) {
                try { payloads.push(JSON.parse(trimmed)); } catch (e) {}
              }
            });
          }

          payloads.forEach(payload => {
            const edges = payload?.data?.ad_library_main?.search_results_connection?.edges;
            if (edges && Array.isArray(edges)) {
              const rawItems = [];
              edges.forEach(edge => {
                const node = edge?.node;
                if (node?.collated_results) {
                  node.collated_results.forEach(r => rawItems.push(r));
                }
              });
              handleBatch(rawItems);
            }
          });
        }).catch(() => {});
      }
    } catch (err) {}
    return response;
  };

  // Run initial scan once DOM loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanEmbeddedScriptTags);
  } else {
    scanEmbeddedScriptTags();
  }

  // Periodic safety scan (every 3 seconds) for lazy loaded React components
  setInterval(scanEmbeddedScriptTags, 3000);

})();
