# AdSphere — 3D Meta Ads Earth Orbital Capture & Swipefile Visualizer

> **Transform Meta Ads Library research into an interactive 3D rotating Earth orbit with live Fibonacci sphere physics, winning ad longevity signals, and bulk multi-format exports.**

![AdSphere 3D Earth Orbit Demo](./assets/ad-sphere-demo.gif)

---

## 🌍 What is AdSphere?

Inspired by the iconic circular rotating pile (`pile-spin`) capture experience of **IG sorted**, **AdSphere** reimagines competitor ad intelligence for the **Meta (Facebook) Ad Library**.

Instead of boring spreadsheets and static tables, every ad you discover pops into a **continuous 3D rotating Earth orbit**:
1. **Live 3D Earth Globe**: Ad cards orbit around a glowing Earth sphere using golden-ratio Fibonacci lattice positioning.
2. **Interactive Rotation**: Click and drag anywhere to spin the Earth globe in full 3D space.
3. **Card Pop Physics**: As Meta Ads Library is scrolled, new cards spring-scale into existence and take their place in orbit.
4. **"✨ Finish & Sort Piles" Dispersion**: With one click, the 3D rotating globe smoothly flies and disperses into categorized shelves (*Winning Ads 30d+*, *Video Creatives*, *Carousel & Image Assets*).
5. **100% Local & Free**: Built on Chrome Manifest V3 with IndexedDB storage, SheetJS Excel export, and bulk ZIP media packaging. Zero external cloud servers, zero monthly subscriptions.

---

## ⚡ Core Features

- **In-Page Holographic Earth Pill**: Floating widget on `facebook.com/ads/library/*` showing live satellite count of ads orbiting in space.
- **Winning Ad Detector**: Computes continuous running duration (`🔥 84d Active`) directly from start dates.
- **Slide-Over Detail Drawer**: Click any orbiting satellite card to open an inspector drawer with HD video streaming, full copy breakdown, and direct landing page links.
- **Multi-Format Local Exporter**:
  - **📥 Excel Workbook (`.xlsx`)**: Structured master sheet with hyperlinks.
  - **📦 Bulk Media ZIP**: Downloads all HD MP4 videos and images packaged into clean folders.

---

## 🏗 Architecture & Code Structure

```
D:\Karan\meta-ad-sphere/
├── manifest.json                  # Manifest V3 (world: MAIN sniffer)
├── icons/                         # 3D Earth Globe icons (16, 32, 48, 128px)
├── background/
│   └── service-worker.js         # Downloads router & storage coordinator
├── content-scripts/
│   ├── inject.js                 # /api/graphql/ network interceptor
│   ├── content.js                # In-page Earth HUD pill & auto-scroll
│   └── earth-capsule.css         # Spinning mini-globe styling
├── dashboard/
│   ├── index.html                # 3D Earth stage & categorized shelves
│   ├── sphere-dashboard.css      # Space aesthetic & typography
│   └── sphere-dashboard.js       # Orbit controller & shelf organizer
├── lib/
│   ├── orbital-engine.js         # 3D Fibonacci sphere & rotation physics
│   ├── db.js                     # Local IndexedDB storage engine
│   ├── exporters.js              # Excel (.xlsx) & ZIP packagers
│   ├── xlsx.min.js               # SheetJS engine
│   └── jszip.min.js              # Client-side ZIP streamer
└── assets/
    ├── ad-sphere-preview.gif     # Animated visual demonstration
    └── fonts/                    # Offline Inter & Instrument Serif fonts
```

---

## 🚀 How to Install and Use

1. Open Google Chrome and go to `chrome://extensions/`.
2. Turn **Developer mode** **ON** (top-right corner).
3. Click **Load unpacked** (top-left).
4. Select the folder: `D:\Karan\meta-ad-sphere`.
5. Click the **AdSphere** icon in Chrome toolbar to open the 3D Earth stage.
6. Click **Demo Orbit** to instantly watch 4 live brand campaigns (*Nike, Gymshark, Ridge Wallet, Lululemon*) orbit the Earth!
7. Visit [facebook.com/ads/library](https://www.facebook.com/ads/library/) to capture real ads live into space.

---

## 📜 License
MIT License. Created by KARAN (plumberqt). Private repository.
