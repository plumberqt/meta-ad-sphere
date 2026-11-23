// AdSphere - Service Worker (Manifest V3)
// Relays messages between content script, dashboard, and manages persistent storage.

chrome.action.onClicked.addListener(async (tab) => {
  openDashboard();
});

async function openDashboard() {
  const url = chrome.runtime.getURL('dashboard/index.html');
  const tabs = await chrome.tabs.query({ url: url + '*' });
  if (tabs.length > 0) {
    chrome.tabs.update(tabs[0].id, { active: true });
    if (tabs[0].windowId !== undefined) {
      chrome.windows.update(tabs[0].windowId, { focused: true }).catch(() => {});
    }
  } else {
    chrome.tabs.create({ url: url });
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  switch (message.type) {
    case 'ss:open-dashboard':
    case 'OPEN_DASHBOARD': {
      openDashboard();
      sendResponse({ ok: true });
      return true;
    }

    case 'ss:items': {
      const items = message.items || [];
      if (!Array.isArray(items) || items.length === 0) {
        sendResponse({ ok: true, added: 0 });
        return true;
      }

      chrome.storage.local.get(['ad_library_items'], (res) => {
        const existing = res.ad_library_items || {};
        let addedCount = 0;
        let updatedCount = 0;

        items.forEach(item => {
          const id = String(item.id || item.ad_archive_id);
          if (id) {
            if (!existing[id]) {
              existing[id] = item;
              addedCount++;
            } else {
              // Update details if newer
              existing[id] = { ...existing[id], ...item };
              updatedCount++;
            }
          }
        });

        chrome.storage.local.set({ ad_library_items: existing }, () => {
          const total = Object.keys(existing).length;
          sendResponse({ ok: true, added: addedCount, updated: updatedCount, total });

          // Broadcast to any open dashboard tabs
          chrome.runtime.sendMessage({
            type: 'ss:library-updated',
            added: addedCount,
            updated: updatedCount,
            total: total
          }).catch(() => {});
        });
      });
      return true;
    }

    case 'ss:get-items':
    case 'GET_STORED_ADS': {
      chrome.storage.local.get(['ad_library_items'], (res) => {
        const itemsMap = res.ad_library_items || {};
        sendResponse({ ok: true, items: Object.values(itemsMap) });
      });
      return true;
    }

    case 'ss:clear':
    case 'CLEAR_STORED_ADS': {
      chrome.storage.local.remove(['ad_library_items'], () => {
        sendResponse({ ok: true });
        chrome.runtime.sendMessage({
          type: 'ss:library-updated',
          added: 0,
          updated: 0,
          total: 0
        }).catch(() => {});
      });
      return true;
    }

    case 'DOWNLOAD_MEDIA': {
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

    default:
      return false;
  }
});
