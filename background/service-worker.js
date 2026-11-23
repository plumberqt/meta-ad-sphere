// AdSorted - Background Service Worker (Manifest V3)
// Handles extension lifecycle, media downloading (CORS bypass), and storage routing.

// Open dashboard when action icon is clicked
chrome.action.onClicked.addListener(async (tab) => {
  const dashboardUrl = chrome.runtime.getURL('dashboard/index.html');
  const tabs = await chrome.tabs.query({ url: dashboardUrl + '*' });
  if (tabs.length > 0) {
    chrome.tabs.update(tabs[0].id, { active: true });
  } else {
    chrome.tabs.create({ url: dashboardUrl });
  }
});

// Message listener for content scripts & dashboard
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  switch (message.type) {
    case 'OPEN_DASHBOARD': {
      const dashboardUrl = chrome.runtime.getURL('dashboard/index.html');
      chrome.tabs.create({ url: dashboardUrl });
      sendResponse({ success: true });
      return true;
    }

    case 'DOWNLOAD_MEDIA': {
      // Background download bypasses CORS on *.fbcdn.net
      const { url, filename } = message;
      if (!url) {
        sendResponse({ success: false, error: 'No URL provided' });
        return true;
      }

      chrome.downloads.download({
        url: url,
        filename: filename || 'ad_creative.mp4',
        saveAs: false,
        conflictAction: 'uniquify'
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, downloadId });
        }
      });
      return true;
    }

    case 'SAVE_ADS_BATCH': {
      // Relay or buffer in storage
      const { ads } = message;
      if (!ads || !Array.isArray(ads)) {
        sendResponse({ success: false, count: 0 });
        return true;
      }

      chrome.storage.local.get(['ad_library_items'], (res) => {
        const existing = res.ad_library_items || {};
        let newCount = 0;
        ads.forEach(ad => {
          if (ad.ad_archive_id && !existing[ad.ad_archive_id]) {
            existing[ad.ad_archive_id] = ad;
            newCount++;
          }
        });

        chrome.storage.local.set({ ad_library_items: existing }, () => {
          sendResponse({ success: true, total: Object.keys(existing).length, added: newCount });
        });
      });
      return true;
    }

    case 'GET_STORED_ADS': {
      chrome.storage.local.get(['ad_library_items'], (res) => {
        const items = res.ad_library_items || {};
        sendResponse({ success: true, ads: Object.values(items) });
      });
      return true;
    }

    case 'CLEAR_STORED_ADS': {
      chrome.storage.local.remove(['ad_library_items'], () => {
        sendResponse({ success: true });
      });
      return true;
    }

    default:
      return false;
  }
});
