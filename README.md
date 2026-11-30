# LordOS Cloud Desktop

Komputer virtual di browser bergaya **`lordbasex/LordOS`** (**Flow** & **Classic** desktop styles) yang berjalan **24/7 gratis (`Rp 0`) di Vercel Hobby** dan tersinkron langsung ke **Cloud Firestore Always-Free (Jakarta)** + **Antigravity Remote Cloud**.

## Fitur Utama
- **LordOS Greeter Lock Screen**: Cookie sesi `HttpOnly` bertanda tangan `HMAC-SHA256` untuk melindungi Cloud Filesystem & antrean proyek pribadi, ditambah **Mode Tamu** lokal tanpa menyentuh data cloud.
- **Live Desktop Switcher (`Flow` ↔ `Classic`)**: Tukar langsung antara tampilan **Flow** (Top Menu Bar + Floating Glass Dock) dan **Classic** (Taskbar bawah + Start Menu), mode **Light/Dark**, 5 warna aksen resmi LordOS, dan 4 wallpaper.
- **6 Aplikasi Inti**:
  1. **Files** — Cloud File Manager (`/Home`, `/Projects`, `/Notes`, unggah, unduh, ubah nama, hapus).
  2. **Editor** — Multi-tab Code & Markdown Editor dengan simpan `Ctrl+S` langsung ke Cloud Firestore.
  3. **Yuki & Terminal** — Chat santai dengan Yuki + Terminal Antigravity (`ls`, `cat`, `projects`, `orders`, `new-project`, `stack`).
  4. **Store (85 Repos)** — Jelajahi 85 repositori terverifikasi & antrekan ke Antigravity dalam 1 klik.
  5. **System Info** — Telemetri Vercel, Firestore Free Tier (`Rp 0`), & snapshot 35 repo GitHub + Google Drive.
  6. **Settings** — Pengaturan tampilan instan & kunci sesi.

## Verifikasi Lokal
```bash
npm test
npm run lint
```
