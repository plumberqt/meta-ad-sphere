# AdSphere — Meta Ads Intelligent Sorter & Swipe File Visualizer

> **Replicates the exact warm editorial UX, phyllotaxis spiral pile-spin, and Bezier flying-tiles sorting physics of IG sorted — engineered specifically for the Meta (Facebook) Ad Library with 100% language-agnostic extraction.**

![AdSphere Demo](./assets/ad-sphere-demo.gif)

---

## 🚀 New in v1.3.0: High-Fidelity Media & Copy Extraction + Carousel Slider

> **Critical Upgrade: Fixed media asset extraction to guarantee 100% video, carousel, and static image capture without brand logo mix-ups. Preserves primary copy, headlines, descriptions, and interactive carousel inspection.**

- **🎬 True Creative Media Extraction**: Intercepts GraphQL and parses DOM while strictly separating the advertiser avatar from creative media. Prevents the brand logo from overriding ad images or videos.
- **📝 Full Primary Text & Headline Preservation**: Captures the complete primary copy hook, headline titles, and descriptions.
- **❐ Carousel Card Viewer**: Modal inspector now supports flipping through individual carousel slides with previous/next controls.
- **📋 1-Click Copy Buttons**: Direct copy buttons for Headline and Primary Copy in the inspector modal.

---

## 🚀 New in v1.2.0: CRM-Grade Multi-Layer Filtering, Draggable Widget & Session Reset

> **Major Release: Brings advanced CRM multi-layer filtering, dynamic brand & Instagram segmentation, exact active date overlap filtering, draggable widget with position persistence, and full session reset to the phyllotaxis rotating intelligence dashboard.**

- **🧹 Complete Session Reset**: One-tap reset button in both the floating widget and the 3D rotating dashboard with confirmation safeguard. Cleanses IndexedDB, `chrome.storage.local`, and memory across tabs for fresh collection.
- **🏢 Multi-Layer Brand & Account Segmentation**: Dedicated brand selector (Nike, Gymshark, Monday.com, Whoop...) and Instagram account selector with live ad counts.
- **📅 Mathematical Active Date Interval Overlap**: Temporal filtering engine ($\max(T_{start}, F_{start}) \le \min(T_{end}, F_{end})$) guaranteeing ads active in specific months/ranges are isolated with 100% precision.
- **⏱️ Live Duration & Longevity Math**: Days, months, and years dynamically calculated up to today's date.
- **🌐 Platform & Dimension Intelligence**: Segment by Instagram, Facebook, WhatsApp, Audience Network, and aspect ratios ($1:1$, $9:16$, $16:9$, $4:5$).
- **🎯 Real-Time Rotating Pile Synchronization**: When any CRM filter is toggled, the central Fermat phyllotaxis rotating pile re-renders smoothly in real-time.
- **🪟 Ad Detail Inspection Modal**: Full modal inspection displaying brand avatar, handles, direct Meta link, Library ID copy, copy hook, CTA, platform chips, and dimensions.
- **🖱️ Draggable In-Page Floating Widget**: Drag-and-drop repositioning with clamped bounds and `localStorage` position persistence.

---

## 🌟 Why AdSphere?

Performance marketers and creative strategists collect hundreds of ad inspirations from the **Meta Ads Library**, but managing them in static bookmarks or spreadsheets is slow and fragmented.

**AdSphere** takes the acclaimed, award-winning interaction design from **IG sorted** and adapts it for the Meta Ads ecosystem:
1. **Fermat's Spiral Phyllotaxis Rotating Pile**: As you discover ads on Meta Ads Library, they enter a continuous, smoothly rotating 3D orbital spiral pile (`pile-spin`) rendered using the golden angle ($\approx 137.5^\circ$).
2. **Bezier Curve "Sort the Pile" Physics**: Tap `Space` or click **"Sort the pile"** to watch cards fly seamlessly across the screen along curved Bezier paths directly into category buttons on the left and format buttons on the right. Category badges bump and count up in real time!
3. **100% Multi-Language Agnostic Extraction**: Solves the critical issue where extensions fail on non-English interfaces. AdSphere does **not** rely on localized text strings like "Library ID:" or "Active". It parses ad cards through pure URL regex, media elements, and React Fiber internal state across English, Spanish, French, Hindi, German, Portuguese, and more.
4. **Exact Shadow DOM In-Page Panel**: Floats unobtrusively in the bottom-left corner of Meta Ads Library with a live status dot, count of captured ads, natural human auto-scroll toggle, pause/resume, and one-tap "Finish & sort".
5. **Interactive Slide-Over Library**: Instant search across advertiser names, copy hooks, and IDs, with multi-format and category filters, live Meta links, and inline category re-assignment.
6. **Multi-Sheet Local Excel Workbook**: One-click download of a clean `.xlsx` workbook containing an overview summary, all ads, winning ads ($30\text{d}+$), video formats, and dedicated sheets per category.
7. **100% Private & Local**: Manifest V3, zero external cloud servers, zero database costs, zero cookies or login credentials stored.

---

## ⚡ Key Features

| Feature | Description |
| :--- | :--- |
| **Phyllotaxis Earth Pile** | Golden-angle spiral pile of ad thumbnails continuously rotating at $\sim 15^\circ/\text{s}$. |
| **Flying Tiles Physics** | Quadratic Bezier curve flight trajectories with spring pop scale and dynamic badge bumps. |
| **Language-Agnostic Scraper** | Scrapes Meta Ads Library regardless of Facebook display language. |
| **In-Page Floating Panel** | Shadow DOM `<saved-sorted-panel>` at bottom-left with Auto-scroll, Pause, and Finish. |
| **Natural Human Auto-Scroll** | Random step pacing ($55\%-85\%$ viewport) and organic delay ($1.3\text{s}-2.4\text{s}$) with stuck detection. |
| **30d+ Winner Longevity** | Highlights scaled winners with $\ge 30$ continuous active days. |
| **Slide-Over Library Sheet** | Instant search, category filters, copy inspector, and direct Meta Ad Library links. |
| **Multi-Sheet Excel Export** | Offline `.xlsx` workbook with sheets for Overview, All Ads, Winners, Videos, and Categories. |
| **Built-in Demo Mode** | Explore 20+ realistic Meta ads (Notion, AG1, Gymshark, Monday.com, Whoop) with zero setup. |

---

## 📁 Repository Structure

```
D:\Karan\meta-ad-sphere/
├── manifest.json                  # Manifest V3 configuration (MAIN world sniffer + content script)
├── icons/                         # Extension icons (16, 32, 48, 128px)
├── background/
│   └── service-worker.js         # Message relay, download manager & storage router
├── content-scripts/
│   ├── inject.js                 # MAIN world GraphQL state sniffer
│   └── content.js                # Shadow DOM panel, class U auto-scroller & multi-language DOM scraper
├── dashboard/
│   ├── index.html                # 3-column editorial board (Cats, Rotating Pile, Formats, CTA)
│   ├── dashboard.css             # Warm charcoal/cream editorial styling & animations
│   └── sphere-dashboard.js       # Fermat spiral math, Bezier flight physics & Excel exporter
├── lib/
│   ├── db.js                     # Local IndexedDB storage manager
│   ├── xlsx.min.js               # SheetJS offline Excel generator
│   └── jszip.min.js              # Client-side asset packager
└── assets/
    ├── ad-sphere-demo.gif        # Visual demonstration GIF
    └── [woff/woff2 fonts]        # Offline Inter & Instrument Serif font files
```

---

## 🚀 How to Install & Use

1. Open Google Chrome and go to `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** in the top-left corner.
4. Select the folder: `D:\Karan\meta-ad-sphere`.
5. Navigate to [Meta Ads Library](https://www.facebook.com/ads/library/):
   - Notice the sleek `<saved-sorted-panel>` floating in the bottom-left corner.
   - Click **Auto-scroll** to let AdSphere gently capture ads as they load.
   - Click **Finish & sort** to open the interactive dashboard.
6. On the dashboard:
   - Watch the ads rotate in the central golden-angle Earth-spiral pile.
   - Press <kbd>Space</kbd> or click **Sort the pile** to watch the tiles fly into their respective categories!
   - Click **Download my organised library (Excel)** for your offline swipe file.

---

## 🔒 Privacy & Architecture

- **Completely Local**: Runs 100% inside your Chrome browser.
- **Zero External APIs**: No OpenAI, Claude, or third-party server calls needed for core sorting.
- **Data Safety**: Resetting the extension deletes only your local cache; your Facebook account and bookmarks are never modified.
