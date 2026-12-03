// AdSorted - Multi-Format Export Engine (Excel, CSV, Bulk ZIP, and Visual Reports)

const AdExporters = (function () {

  // Helper to trigger browser file download
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  return {
    // 1. Rich Structured Excel Export (.xlsx)
    exportToExcel(ads, filename = 'AdSorted_Meta_Ads_Master.xlsx') {
      if (!window.XLSX) {
        alert('Excel export engine is loading. Please try again.');
        return;
      }

      if (!ads || !ads.length) {
        alert('No ads available to export.');
        return;
      }

      const wb = XLSX.utils.book_new();

      // Master Dataset Rows
      const masterRows = ads.map(ad => ({
        'Ad Archive ID': ad.id || ad.ad_archive_id,
        'Channel': ad.channel || (ad.source === 'google' ? 'Google Ads' : 'Meta Ads'),
        'Page / Advertiser Name': ad.page_name,
        'Active Days': ad.active_days || 1,
        'Winning Status': (ad.active_days >= 30) ? '🔥 WINNING (30d+)' : 'Testing / Active',
        'Format': ad.format || 'Image',
        'Is Active': ad.is_active ? 'Yes' : 'No',
        'Start Date': ad.start_date ? ad.start_date.split('T')[0] : '',
        'Headline': ad.headline || '',
        'Hook (First 3 Lines)': ad.hook || '',
        'Full Body Copy': ad.body || '',
        'CTA Type': ad.cta_type || ad.cta_text || '',
        'Landing Page URL': ad.link_url || ad.destinationUrl || '',
        'Video / YouTube URL': ad.videoUrl || ad.youtubeUrl || ((ad.videos && ad.videos[0]) ? ad.videos[0].url : ''),
        'Image URL': ad.thumbnailUrl || ((ad.images && ad.images[0]) ? ad.images[0] : ''),
        'Publisher Platforms': (ad.platforms || ad.publisher_platforms || []).join(', '),
        'Library Link': ad.canonicalUrl || '',
        'Captured Date': (ad.captured_at || '').split('T')[0]
      }));

      const wsMaster = XLSX.utils.json_to_sheet(masterRows);
      XLSX.utils.book_append_sheet(wb, wsMaster, 'All_Ads_Master');

      // Winning Ads (30d+) Sheet
      const winningAds = masterRows.filter(r => r['Active Days'] >= 30);
      if (winningAds.length > 0) {
        const wsWinning = XLSX.utils.json_to_sheet(winningAds);
        XLSX.utils.book_append_sheet(wb, wsWinning, 'Winning_Ads_30d_Plus');
      }

      // Summary Stats Sheet
      const total = ads.length;
      const videos = ads.filter(a => a.format === 'Video').length;
      const images = ads.filter(a => a.format === 'Image').length;
      const carousels = ads.filter(a => a.format === 'Carousel').length;

      const summaryRows = [
        { Metric: 'Total Ads Captured', Value: total },
        { Metric: 'Winning Ads (>= 30 Days Active)', Value: winningAds.length },
        { Metric: 'Video Ads Count', Value: `${videos} (${Math.round((videos / total) * 100)}%)` },
        { Metric: 'Image Ads Count', Value: `${images} (${Math.round((images / total) * 100)}%)` },
        { Metric: 'Carousel Ads Count', Value: `${carousels} (${Math.round((carousels / total) * 100)}%)` },
        { Metric: 'Export Timestamp', Value: new Date().toLocaleString() }
      ];

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary_Stats');

      // Write and download
      XLSX.writeFile(wb, filename);
    },

    // 2. Clean CSV Export (.csv)
    exportToCSV(ads, filename = 'AdSorted_Ads.csv') {
      if (!ads || !ads.length) {
        alert('No ads available to export.');
        return;
      }

      const headers = [
        'Ad Archive ID', 'Page Name', 'Active Days', 'Format', 'Is Active',
        'Start Date', 'Headline', 'Hook', 'Body Copy', 'CTA Type',
        'Landing Page URL', 'Video URL', 'Image URL', 'Platforms'
      ];

      function escapeCSV(val) {
        if (val === null || val === undefined) return '""';
        let str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      }

      const lines = [headers.map(h => `"${h}"`).join(',')];

      ads.forEach(ad => {
        const row = [
          escapeCSV(ad.ad_archive_id),
          escapeCSV(ad.page_name),
          escapeCSV(ad.active_days || 1),
          escapeCSV(ad.format || 'Image'),
          escapeCSV(ad.is_active ? 'Yes' : 'No'),
          escapeCSV(ad.start_date ? ad.start_date.split('T')[0] : ''),
          escapeCSV(ad.headline || ''),
          escapeCSV(ad.hook || ''),
          escapeCSV(ad.body || ''),
          escapeCSV(ad.cta_type || ''),
          escapeCSV(ad.link_url || ''),
          escapeCSV(ad.videos && ad.videos[0] ? ad.videos[0].url : ''),
          escapeCSV(ad.images && ad.images[0] ? ad.images[0] : ''),
          escapeCSV((ad.publisher_platforms || []).join('; '))
        ];
        lines.push(row.join(','));
      });

      const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      triggerDownload(blob, filename);
    },

    // 3. Bulk Media ZIP Downloader (HD MP4s & Images)
    async downloadMediaZip(ads, brandName = 'All_Brands', onProgress = null) {
      if (!window.JSZip) {
        alert('ZIP packaging engine is loading. Please try again.');
        return;
      }

      if (!ads || !ads.length) {
        alert('No ads selected to download.');
        return;
      }

      const zip = new JSZip();
      const cleanBrand = brandName.replace(/[^a-zA-Z0-9_-]/g, '_');
      const rootFolder = zip.folder(`AdSorted_${cleanBrand}_Media`);
      const vidsFolder = rootFolder.folder('Videos');
      const imgsFolder = rootFolder.folder('Images');
      const carouselsFolder = rootFolder.folder('Carousels');

      let processed = 0;
      const total = ads.length;

      // Add a summary manifest file
      let manifestTxt = `AdSorted Creative Package: ${cleanBrand}\n`;
      manifestTxt += `Total Creatives: ${total}\nGenerated: ${new Date().toISOString()}\n\n`;

      for (const ad of ads) {
        const days = ad.active_days || 1;
        const page = (ad.page_name || 'Brand').replace(/[^a-zA-Z0-9_-]/g, '_');
        const id = ad.ad_archive_id;

        manifestTxt += `[Ad ID: ${id}] | Page: ${ad.page_name} | Days: ${days}d | Format: ${ad.format}\n`;
        manifestTxt += `Landing Page: ${ad.link_url || 'N/A'}\n`;
        manifestTxt += `Hook: ${ad.hook || 'N/A'}\n\n`;

        // Video
        if (ad.format === 'Video' && ad.videos && ad.videos.length > 0) {
          const vUrl = ad.videos[0].hd_url || ad.videos[0].url;
          const vName = `${page}_${days}d_Video_${id}.mp4`;
          try {
            const resp = await fetch(vUrl);
            if (resp.ok) {
              const blob = await resp.blob();
              vidsFolder.file(vName, blob);
            }
          } catch (e) {
            // Fallback: write text link if CORS blocked direct blob
            vidsFolder.file(`${vName}.url.txt`, vUrl);
          }
        }
        // Image
        else if (ad.format === 'Image' && ad.images && ad.images.length > 0) {
          const imgUrl = ad.images[0];
          const imgName = `${page}_${days}d_Image_${id}.jpg`;
          try {
            const resp = await fetch(imgUrl);
            if (resp.ok) {
              const blob = await resp.blob();
              imgsFolder.file(imgName, blob);
            }
          } catch (e) {
            imgsFolder.file(`${imgName}.url.txt`, imgUrl);
          }
        }
        // Carousel
        else if (ad.format === 'Carousel' && ad.cards && ad.cards.length > 0) {
          const cardSub = carouselsFolder.folder(`${id}_Carousel`);
          for (let i = 0; i < ad.cards.length; i++) {
            const c = ad.cards[i];
            const cUrl = c.image_url || c.video_url;
            if (cUrl) {
              try {
                const resp = await fetch(cUrl);
                if (resp.ok) {
                  const blob = await resp.blob();
                  const ext = c.video_url ? 'mp4' : 'jpg';
                  cardSub.file(`Card_${String(i + 1).padStart(2, '0')}.${ext}`, blob);
                }
              } catch (e) {}
            }
          }
        }

        processed++;
        if (onProgress) onProgress(processed, total);
      }

      rootFolder.file('Creative_Audit_Manifest.txt', manifestTxt);

      const zipBlob = await zip.generateAsync({ type: 'blob' }, (metadata) => {
        if (onProgress) onProgress(total, total, Math.round(metadata.percent));
      });

      triggerDownload(zipBlob, `AdSorted_${cleanBrand}_Creatives.zip`);
    },

    // 4. Visual Printable Pitch Deck Report
    generatePrintableReport(ads, pageName = 'Competitive Creative Audit') {
      if (!ads || !ads.length) {
        alert('No ads available to generate report.');
        return;
      }

      const reportWin = window.open('', '_blank');
      if (!reportWin) {
        alert('Popup blocked. Please allow popups to view report.');
        return;
      }

      const total = ads.length;
      const winning = ads.filter(a => (a.active_days || 1) >= 30).length;
      const videos = ads.filter(a => a.format === 'Video').length;

      let cardsHtml = '';
      ads.slice(0, 50).forEach(ad => {
        const mediaTag = (ad.format === 'Video' && ad.videos && ad.videos[0])
          ? `<div class="media-thumb video"><video src="${ad.videos[0].url}" controls muted preload="metadata"></video></div>`
          : (ad.images && ad.images[0])
          ? `<div class="media-thumb"><img src="${ad.images[0]}" loading="lazy"/></div>`
          : `<div class="media-thumb placeholder">No Preview Available</div>`;

        cardsHtml += `
          <div class="ad-card">
            ${mediaTag}
            <div class="ad-meta">
              <div class="ad-top">
                <span class="badge ${ad.active_days >= 30 ? 'win' : ''}">🔥 ${ad.active_days || 1} Days Active</span>
                <span class="format-badge">${ad.format}</span>
              </div>
              <div class="ad-brand">${ad.page_name}</div>
              <div class="ad-hook">${ad.hook || ad.body.slice(0, 100) || 'No Copy'}</div>
              <div class="ad-cta"><b>CTA:</b> ${ad.cta_text || 'Learn More'}</div>
              <div class="ad-links">
                <a href="${ad.link_url || '#'}" target="_blank" class="btn-link">🔗 Landing Page</a>
                <a href="https://www.facebook.com/ads/library/?id=${ad.ad_archive_id}" target="_blank" class="btn-link">🏛 Meta Live</a>
              </div>
            </div>
          </div>
        `;
      });

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${pageName} — AdSorted Creative Audit</title>
          <style>
            *{box-sizing:border-box}body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;margin:0;padding:24px;background:#FAFAFA;color:#1A1A1A}
            .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #E5E7EB;padding-bottom:16px;margin-bottom:24px}
            .title{font-size:26px;font-weight:700;color:#111827}
            .sub{color:#6B7280;font-size:14px;margin-top:4px}
            .stats{display:flex;gap:20px;margin-bottom:24px}
            .stat-box{background:#FFF;border:1px solid #E5E7EB;border-radius:10px;padding:14px 20px;flex:1}
            .stat-val{font-size:22px;font-weight:700;color:#F0541F}
            .stat-lbl{font-size:12px;color:#6B7280;margin-top:2px;text-transform:uppercase}
            .grid{display:grid;grid-template-columns:repeat(auto-fill, minmax(300px, 1fr));gap:20px}
            .ad-card{background:#FFF;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden;display:flex;flex-direction:column}
            .media-thumb{height:200px;background:#111;overflow:hidden;display:flex;align-items:center;justify-content:center}
            .media-thumb img, .media-thumb video{width:100%;height:100%;object-fit:cover}
            .ad-meta{padding:14px;display:flex;flex-direction:column;gap:8px;flex:1}
            .ad-top{display:flex;justify-content:space-between;align-items:center}
            .badge{background:#F3F4F6;color:#374151;font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px}
            .badge.win{background:#FEF2F2;color:#DC2626;border:1px solid #FCA5A5}
            .format-badge{font-size:11px;color:#6B7280}
            .ad-brand{font-size:13px;font-weight:600;color:#111}
            .ad-hook{font-size:12px;color:#4B5563;line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
            .ad-cta{font-size:11px;color:#374151}
            .ad-links{margin-top:auto;display:flex;gap:10px;padding-top:8px}
            .btn-link{font-size:11px;color:#2563EB;text-decoration:none}
            @media print{
              body{background:#FFF;padding:0}
              .ad-card{page-break-inside:avoid}
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="title">${pageName}</div>
              <div class="sub">AdSorted Executive Creative Intelligence Audit • Generated on ${new Date().toLocaleDateString()}</div>
            </div>
            <button id="btn-print-doc" style="padding:8px 16px;background:#F0541F;color:#FFF;border:0;border-radius:6px;cursor:pointer;font-weight:600">Print / Save as PDF</button>
          </div>
          <div class="stats">
            <div class="stat-box"><div class="stat-val">${total}</div><div class="stat-lbl">Total Ads Monitored</div></div>
            <div class="stat-box"><div class="stat-val">${winning}</div><div class="stat-lbl">Winning Ads (30d+)</div></div>
            <div class="stat-box"><div class="stat-val">${videos}</div><div class="stat-lbl">Video Creatives</div></div>
          </div>
          <div class="grid">${cardsHtml}</div>
          <script>document.getElementById('btn-print-doc')?.addEventListener('click', function(){ window.print(); });</script>
        </body>
        </html>
      `;

      reportWin.document.open();
      reportWin.document.write(html);
      reportWin.document.close();
    },

    // 5. Export Single Ad to Excel (.xlsx)
    exportSingleAdExcel(ad) {
      if (!ad) return;
      const brand = ad.page_name || 'Advertiser';
      const id = ad.id || ad.ad_archive_id;
      const media = ad.videoUrl || ad.thumbnailUrl || '';
      const platforms = Array.isArray(ad.platforms) ? ad.platforms.join(', ') : (ad.publisher_platforms || []).join(', ');

      const row = {
        'Ad Archive ID': id,
        'Advertiser / Brand': brand,
        'Format': ad.format || 'Image',
        'Dimensions': ad.dimension_str || '1080x1080',
        'Aspect Ratio': ad.aspect_ratio || '1:1',
        'Running Duration (Detail)': ad.duration_detailed || `${ad.active_days || 1} days`,
        'Running Duration (Days)': ad.active_days || 1,
        'Start Date': ad.start_date ? ad.start_date.split('T')[0] : '',
        'Delivery Platforms': platforms,
        'Headline': ad.headline || '',
        'Primary Copy': ad.body || '',
        'CTA': ad.cta_text || 'Learn More',
        'Destination URL': ad.destinationUrl || ad.link_url || '',
        'Media Asset URL': media,
        'Meta Ad Library Link': ad.canonicalUrl || `https://www.facebook.com/ads/library/?id=${id}`,
        'Captured Date': (ad.captured_at || new Date().toISOString()).split('T')[0]
      };

      if (window.XLSX) {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet([row]);
        XLSX.utils.book_append_sheet(wb, ws, 'Ad_Analysis');
        XLSX.writeFile(wb, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Analysis.xlsx`);
      } else {
        const headers = Object.keys(row);
        const values = headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`);
        const csv = '\uFEFF' + headers.join(',') + '\n' + values.join(',');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        triggerDownload(blob, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Analysis.csv`);
      }
    },

    // 6. Export Single Ad to Word Doc (.doc)
    exportSingleAdDoc(ad) {
      if (!ad) return;
      const brand = ad.page_name || 'Advertiser';
      const id = ad.id || ad.ad_archive_id;
      const media = ad.videoUrl || ad.thumbnailUrl || '';
      const platforms = Array.isArray(ad.platforms) ? ad.platforms.join(', ') : (ad.publisher_platforms || []).join(', ');

      const docHtml = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head>
          <meta charset="utf-8">
          <title>Ad Intelligence Dossier - ${brand} (${id})</title>
          <style>
            body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; margin: 36px; color: #1e293b; background: #ffffff; line-height: 1.5; }
            .header { border-bottom: 3px solid #059669; padding-bottom: 14px; margin-bottom: 24px; }
            .title { font-size: 24px; font-weight: bold; color: #0f172a; margin: 0; }
            .sub { font-size: 13px; color: #64748b; margin-top: 4px; }
            .spec-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
            .spec-table th, .spec-table td { border: 1px solid #cbd5e1; padding: 10px 12px; font-size: 13px; text-align: left; }
            .spec-table th { background-color: #f8fafc; font-weight: 600; color: #334155; width: 28%; }
            .spec-table td { background-color: #ffffff; color: #0f172a; }
            .section-hdr { font-size: 16px; font-weight: bold; color: #1e293b; margin: 24px 0 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
            .copy-box { background: #f8fafc; border-left: 4px solid #059669; padding: 14px 18px; border-radius: 4px; font-size: 13px; white-space: pre-wrap; margin-bottom: 18px; }
            .highlight { color: #059669; font-weight: bold; }
            .footer { margin-top: 40px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">Meta Ads Intelligence Dossier</div>
            <div class="sub">Advertiser: <strong>${brand}</strong> | Library ID: <strong>${id}</strong> | Generated: ${new Date().toLocaleDateString()}</div>
          </div>

          <div class="section-hdr">1. Executive Overview &amp; Delivery Parameters</div>
          <table class="spec-table">
            <tr><th>Brand / Advertiser</th><td>${brand}</td></tr>
            <tr><th>Meta Ad Library ID</th><td>${id} (<a href="${ad.canonicalUrl}">View Live in Meta Ad Library</a>)</td></tr>
            <tr><th>Status</th><td>${ad.is_active ? 'Active' : 'Inactive'}</td></tr>
            <tr><th>Running Longevity</th><td class="highlight">${ad.duration_detailed || `${ad.active_days || 1} days`}</td></tr>
            <tr><th>Start Date</th><td>${ad.start_date ? ad.start_date.split('T')[0] : 'N/A'}</td></tr>
            <tr><th>Delivery Platforms</th><td>${platforms}</td></tr>
            <tr><th>Creative Format</th><td>${ad.format}</td></tr>
            <tr><th>Dimensions &amp; Ratio</th><td>${ad.dimension_str || '1080x1080'} (${ad.aspect_ratio || '1:1'})</td></tr>
            <tr><th>Call to Action (CTA)</th><td>${ad.cta_text || 'Learn More'}</td></tr>
            <tr><th>Destination Link</th><td><a href="${ad.destinationUrl || ad.link_url || '#'}">${ad.destinationUrl || ad.link_url || 'Not available'}</a></td></tr>
            <tr><th>Media Asset URL</th><td><a href="${media}">Direct Media Link</a></td></tr>
          </table>

          <div class="section-hdr">2. Creative Ad Copy &amp; Hook Analysis</div>
          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px; color: #475569;">Headline / Hook:</div>
          <div class="copy-box"><strong>${ad.headline || 'No Headline Provided'}</strong></div>

          <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px; color: #475569;">Primary Ad Body Copy:</div>
          <div class="copy-box">${ad.body || 'No Primary Text Provided'}</div>

          <div class="footer">Generated by AdSphere Intelligence Engine • 100% Local &amp; Private</div>
        </body>
        </html>
      `;

      const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
      triggerDownload(blob, `${brand.replace(/[^a-zA-Z0-9]/g, '_')}_${id}_Intelligence_Report.doc`);
    }
  };
})();
