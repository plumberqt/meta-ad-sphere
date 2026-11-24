// AdSorted & AdSphere - MAIN World Universal GraphQL & State Sniffer
// Injected into the true page execution context to intercept Meta's internal /api/graphql/ traffic
// and extract raw structured ad objects directly from memory with 100% media & copy fidelity.

(function () {
  'use strict';

  if (window.__ADSORTED_SNIFFER_INITIALIZED__) return;
  window.__ADSORTED_SNIFFER_INITIALIZED__ = true;

  const capturedAds = new Map();

  function normalizeAdObject(raw) {
    if (!raw) return null;
    const adArchiveId = raw.ad_archive_id || raw.adArchiveID || raw.id;
    if (!adArchiveId) return null;

    const snap = raw.snapshot || {};

    // 1. Brand & Avatar Identity
    const pageName = String(raw.page_name || snap.page_name || 'Advertiser');
    const pageId = String(raw.page_id || snap.page_id || '');
    const pageAvatar = snap.page_profile_picture_url || raw.page_profile_picture_url || '';
    const igActor = snap.instagram_actor || snap.instagram_profile_uri || raw.instagram_actor || '';

    // 2. Dates & Longevity
    const startDateNum = raw.startDate ? Number(raw.startDate) : (snap.start_date ? Number(snap.start_date) : null);
    let endDateNum = raw.endDate ? Number(raw.endDate) : (snap.end_date ? Number(snap.end_date) : null);
    const isActive = raw.isActive !== undefined ? Boolean(raw.isActive) : (snap.is_active !== undefined ? Boolean(snap.is_active) : true);

    if (!endDateNum && isActive) {
      endDateNum = Math.floor(Date.now() / 1000);
    }

    let activeDays = 1;
    if (startDateNum && endDateNum) {
      activeDays = Math.max(1, Math.floor((endDateNum - startDateNum) / 86400));
    }

    const startDateIso = startDateNum ? new Date(startDateNum * 1000).toISOString() : new Date().toISOString();
    const endDateIso = endDateNum && !isActive ? new Date(endDateNum * 1000).toISOString() : null;

    // 3. Videos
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

    // 4. Images (filter out any avatar image from creative list)
    const images = [];
    if (snap.images && Array.isArray(snap.images)) {
      snap.images.forEach(img => {
        const url = img.original_image_url || img.resized_image_url;
        if (url && url !== pageAvatar) {
          images.push(url);
        }
      });
    }

    // 5. Carousel Cards
    const cards = [];
    if (snap.cards && Array.isArray(snap.cards)) {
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

    // 6. Format Detection
    let format = 'Image';
    let mediaType = 'single_post';
    if (cards.length > 1) {
      format = 'Carousel';
      mediaType = 'carousel';
    } else if (videos.length > 0) {
      format = 'Video';
      mediaType = 'video';
    } else if (images.length > 0) {
      format = 'Image';
      mediaType = 'single_post';
    }

    // 7. Select High-Resolution Thumbnail (NEVER the brand logo)
    let thumbnailUrl = '';
    let videoUrl = '';

    if (format === 'Video' && videos.length > 0) {
      thumbnailUrl = videos[0].preview_url || (images.length > 0 ? images[0] : '');
      videoUrl = videos[0].hd_url || videos[0].sd_url || videos[0].url || '';
    } else if (format === 'Carousel' && cards.length > 0) {
      thumbnailUrl = cards[0].image_url || (images.length > 0 ? images[0] : '');
      videoUrl = cards[0].video_url || '';
    } else if (images.length > 0) {
      thumbnailUrl = images[0];
    }

    // If still empty, check snap.video_preview_image_url
    if (!thumbnailUrl && snap.video_preview_image_url) {
      thumbnailUrl = snap.video_preview_image_url;
    }

    // 8. Primary Copy (Body), Headline, and Description
    let bodyText = '';
    if (typeof snap.body === 'string') {
      bodyText = snap.body;
    } else if (snap.body?.text) {
      bodyText = snap.body.text;
    } else if (snap.body?.markup?.text) {
      bodyText = snap.body.markup.text;
    } else if (cards.length > 0 && cards[0].body) {
      bodyText = cards[0].body;
    } else if (raw.ad_creative_body) {
      bodyText = raw.ad_creative_body;
    }

    let headline = snap.title || snap.headline || '';
    if (!headline && cards.length > 0 && cards[0].title) {
      headline = cards[0].title;
    }

    let caption = snap.caption || snap.link_description || snap.display_format || '';
    let linkUrl = snap.link_url || (cards.length > 0 ? cards[0].link_url : '') || raw.destination_url || '';
    let ctaText = snap.cta_text || snap.cta_type || 'Learn More';

    // Hook: First 3 non-empty lines
    const lines = bodyText.split('\n').filter(l => l.trim().length > 0);
    const hook = lines.slice(0, 3).join(' ').slice(0, 150) || headline || pageName;

    // Delivery Platforms
    const platforms = new Set();
    const rawPlatforms = raw.publisher_platform || snap.publisher_platform || ['FACEBOOK', 'INSTAGRAM'];
    if (Array.isArray(rawPlatforms)) {
      rawPlatforms.forEach(p => platforms.add(String(p).toLowerCase()));
    } else if (typeof rawPlatforms === 'string') {
      platforms.add(rawPlatforms.toLowerCase());
    }
    if (platforms.size === 0) {
      platforms.add('facebook');
      platforms.add('instagram');
    }

    return {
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
      format: format,
      mediaType: mediaType,
      thumbnailUrl: thumbnailUrl,
      preview_url: thumbnailUrl,
      videoUrl: videoUrl,
      headline: headline,
      body: bodyText,
      caption: caption,
      hook: hook,
      cta_text: ctaText,
      link_url: linkUrl,
      destinationUrl: linkUrl,
      platforms: Array.from(platforms),
      publisher_platforms: Array.from(platforms),
      videos: videos,
      images: Array.from(new Set(images)),
      cards: cards,
      captured_at: new Date().toISOString(),
      canonicalUrl: `https://www.facebook.com/ads/library/?id=${adArchiveId}`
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
      // Dispatch both CustomEvent and postMessage so isolated content script never misses it
      window.dispatchEvent(new CustomEvent('ADSORTED_ADS_CAPTURED', {
        detail: {
          newAds: newAds,
          totalCount: capturedAds.size
        }
      }));

      window.postMessage({
        type: 'ADSORTED_ADS_CAPTURED',
        newAds: newAds,
        totalCount: capturedAds.size
      }, '*');
    }
  }

  // Recursive search for any objects containing ad_archive_id or collated_results
  function recursivelyExtractAds(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 10) return;

    if (Array.isArray(obj)) {
      obj.forEach(item => recursivelyExtractAds(item, depth + 1));
      return;
    }

    if (obj.ad_archive_id || obj.adArchiveID) {
      handleBatch([obj]);
    }

    if (obj.collated_results && Array.isArray(obj.collated_results)) {
      handleBatch(obj.collated_results);
    }

    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        recursivelyExtractAds(obj[key], depth + 1);
      }
    }
  }

  // 1. Scan embedded script tags for pre-rendered GraphQL payloads
  function scanEmbeddedScriptTags() {
    try {
      const scripts = document.querySelectorAll('script[type="application/json"]');
      scripts.forEach(script => {
        const text = script.textContent;
        if (text && (text.includes('ad_archive_id') || text.includes('collated_results') || text.includes('search_results_connection'))) {
          try {
            const data = JSON.parse(text);
            recursivelyExtractAds(data);
          } catch (e) {}
        }
      });
    } catch (err) {}
  }

  // 2. Intercept XMLHttpRequest for /api/graphql/ and related endpoints
  const originalXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', function () {
      try {
        const url = this.responseURL || '';
        if (url.includes('graphql')) {
          const respText = this.responseText;
          if (!respText) return;
          try {
            const data = JSON.parse(respText);
            recursivelyExtractAds(data);
          } catch (_) {
            respText.split('\n').forEach(line => {
              const trimmed = line.trim();
              if (trimmed) {
                try { recursivelyExtractAds(JSON.parse(trimmed)); } catch (e) {}
              }
            });
          }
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
      if (url && url.includes('graphql')) {
        const clone = response.clone();
        clone.text().then(text => {
          if (!text) return;
          try {
            const data = JSON.parse(text);
            recursivelyExtractAds(data);
          } catch (_) {
            text.split('\n').forEach(line => {
              const trimmed = line.trim();
              if (trimmed) {
                try { recursivelyExtractAds(JSON.parse(trimmed)); } catch (e) {}
              }
            });
          }
        }).catch(() => {});
      }
    } catch (err) {}
    return response;
  };

  // Run initial scan
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanEmbeddedScriptTags);
  } else {
    scanEmbeddedScriptTags();
  }

  setInterval(scanEmbeddedScriptTags, 2500);
})();
