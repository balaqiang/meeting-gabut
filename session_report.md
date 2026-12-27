# Laporan Lengkap Sesi Pengembangan — Lakon (3D Meeting)

Dokumen ini merangkum seluruh fitur baru, migrasi arsitektur, perbaikan bug, pengujian, konfigurasi deployment, dan riwayat commit Git yang telah dikerjakan pada proyek **meeting-gabut (Lakon)** selama sesi ini (`c20d531` → `21fad8c`).

---

## 1. Arsitektur Akhir Aplikasi

Seluruh ketergantungan **Firebase** telah dihapus total dan digantikan dengan arsitektur terpisah agar sinkronisasi 10 pemain tetap ringan dan mulus di **60 FPS**:

```mermaid
flowchart LR
  B["Browser (Three.js 60 FPS Lerp)"] -- "WebSocket Biner ~18 Hz (16-20 byte)" --> C["Colyseus Server (Singapura)"]
  B -- "HTTP POST hanya saat masuk & keluar sesi" --> N["Next.js App Router (Vercel)"]
  N -- "Server-only (service_role Secret Key)" --> S["Supabase PostgreSQL (Singapura)"]
```

- **Real-time Sync:** Server [LakonRoom.js](colyseus-server/LakonRoom.js) & [index.js](colyseus-server/index.js) menerima koordinat pemain `(x, y, z, a)` dalam paket biner `Float32` 16-byte (~18 Hz / `55ms`), lalu menyiarkan 20-byte `[slot, x, y, z, a]` ke pemain lain. Klien melakukan **Client-Side Interpolation (lerp 60 FPS)** di [actor.js](src/actor.js).
- **Database Akun & Skor:** [supabase.js](lib/supabase.js) hanya dipanggil lewat Next.js API Routes saat sesi mulai ([start/route.js](app/api/session/start/route.js)), sesi berakhir ([end/route.js](app/api/session/end/route.js)), dan saat membuka **Papan Skor** ([leaderboard/route.js](app/api/leaderboard/route.js)).

---

## 2. Daftar Lengkap Fitur yang Ditambahkan

### A. Ruang, Lantai Bawah, Kamera & Kapasitas
- **Kapasitas Maksimal 10 Pemain Dinamis:** Naik dari 5 menjadi **maksimal 10 pemain**, dengan batas per ruang yang bisa diatur langsung (`2–10`) lewat menu ruang maupun daftar pemain ([shared.js](src/shared.js), [room-actions.js](room-actions.js)).
- **Lantai Bawah & Tangga 3D:** Area lantai bawah (`y = -1.83`) di bawah panggung lengkap dengan 2 tangga kiri/kanan yang bisa dinaiki/dituruni secara langsung atau lewat tombol **Lt. Bawah / Lt. Atas** (shortcut **`G`**) ([stage.js](src/stage.js)).
- **Kamera FPP & TPP Cepat:** Mode **FPP** (orang pertama) dan **TPP** (orang ketiga dengan *spring-arm wall collision* dan scroll zoom) yang bisa diganti instan dengan tombol **`V`** ([world.js](src/world.js)).

### B. 3 Lokasi Teater (Termasuk Bulan & Mars) + Pemilih Lokasi Pemilik Ruang
- **Pemilihan Lokasi Saat Create Room:** Menu **Buat ruang baru** menampilkan pilihan kartu lokasi (**Teater Utama**, **Bulan**, **Mars**) beserta pengaturan maks. pemain. Pemilik ruang (*Pemilik*) juga dapat mengganti lokasi ruang secara live ([main.js](src/main.js), [page.js](app/page.js)).
- **Lokasi Bulan (`moon`):** Langit berbintang dengan **Planet Bumi** bersinar, permukaan kawah, bendera, landing pad neon biru, kubah lunar, debu mengambang, dan **gravitasi sangat kecil** — tekan **`Spasi`** untuk **loncat & melayang** tinggi dengan animasi *zero-g* yang tersinkronisasi secara real-time ke semua pemain ([stage.js](src/stage.js), [actor.js](src/actor.js)).
- **Lokasi Mars (`mars`):** Langit & kabut merah berdebu (`FogExp2`), **Phobos & Deimos**, mesa merah, **Mars Rover**, **540 partikel badai debu Mars**, awan debu melayang, pusaran *dust devil*, dan gravitasi Mars (**`Spasi`** untuk loncat Mars).

### C. Karakter, Emote, Interaksi & Properti
- **Kustomisasi Karakter Lebih Beragam:** 10 warna baju, 5 warna kulit, 5 gaya rambut (*Ikal, Cepol, Bob, Spiky, Kuncir*), dan 5 aksesori (*Polos, Kacamata, Shades, Mahkota, Headphone*).
- **16 Emote (Termasuk Looping Emotes):** Menambahkan 10 emote baru termasuk emote berulang (*Senam, Lari tempat, Joget, Meditasi, Menari, Sorak, Tepuk tangan, Hormat, Mikir, Hati*) dengan grid 2 kolom dan shortcut **`0–9`**.
- **Gendong Pemain (`C`):** Pemain dapat mendekati pemain lain lalu menekan **`C`** untuk menggendong atau menurunkan di bahu, tersinkronisasi penuh antar pemain.
- **Spawn Properti Maks. 10:** Menu **Properti** mendukung spawn hingga **10 bangku** dan **10 laptop** dalam satu ruangan.
- **Offline Ghost Grace Period:** Pemain yang terputus tidak langsung hilang, melainkan tampil **pucat abu-abu** (`terputus`) selama 10 detik sebelum menghilang jika tidak menyambung kembali.

### D. 5 Easter Egg Ability + Fisika & Animasi
Aktif otomatis saat mengganti nama karakter ke salah satu dari 5 nama berikut, diarahkan dengan kursor/kamera lalu tekan **`X`**:
1. **`Gun`:** Membawa pistol menghadap depan, menembak bebas (*free-fire*) ke segala arah; peluru yang mengenai pemain membuat target terpental.
2. **`Fireball`:** Melempar bola api meledak; pemain yang terkena menjadi **gosong + berasap** selama 2,5 detik lalu respawn.
3. **`Blackhole`:** Muncul di titik koordinat kursor target dan **menyedot pemain di sekitar** selama beberapa detik.
4. **`Thunder` / `Petir`:** Menyambar petir di titik target; pemain yang terkena tersengat **gosong + berasap** selama 2,5 detik lalu respawn.
5. **`Tornado` / `Angin`:** Melepas pusaran angin; pemain di dalam area **berputar-putar** terangkat oleh pusaran.

### E. Audio & Indikator Jaringan
- **Musik Latar (BGM) & SFX Prosedural:** [audio.js](src/audio.js) menghasilkan BGM ruangan (bisa di-mute/unmute via tombol ikon musik atau **`M`**) serta efek suara langkah, loncat/mendarat, emote, gendong, dan 5 ability tanpa aset eksternal.
- **Ping Real-time di Setiap Pemain:** Indikator ping (`ms`) tampil langsung di sebelah setiap nama pemain pada *nameplate* 3D dan daftar pemain (hijau `< 85ms`, kuning `< 170ms`, merah `≥ 170ms`).

---

## 3. Perbaikan Bug & Optimasi Kritis

| Masalah | Akar Penyebab | Perbaikan |
| :--- | :--- | :--- |
| **Bug transisi FPP → TPP** | Pitch/euler saling menimpa & kamera menembus dinding | Memisahkan `fppPitch`/`tppPitch`, `rotation.order` eksplisit, & *spring-arm collision* ([world.js](src/world.js)). |
| **Lag di 9–10 pemain & drag properti patah-patah** | Overhead sync & state lama menimpa posisi properti saat di-drag | Migrasi ke **Colyseus biner 18 Hz + lerp 60 FPS** serta `draggingProp` + `propGuard` ([main.js](src/main.js)). |
| **Error Vercel `document is not defined`** | Framework Preset Vercel masih `Other` (menjalankan `src/main.js` sebagai serverless function) & tekstur `soft` dievaluasi top-level | Menambahkan [vercel.json](vercel.json) (`"framework": "nextjs"`) dan inisialisasi *lazy* `softTex()` di [shapes.js](src/shapes.js). |
| **Supabase `permission denied for table players` (`42501`)** | Proyek Supabase baru tidak lagi memberi `GRANT` otomatis ke `service_role` | Menambahkan perintah eksplisit `grant ... to service_role` dan kolom `venue` di [schema.sql](supabase/schema.sql). |
| **Pemain diam kena disconnect, karakter menghilang, & gagal reconnect** | Sisa timeout 70 detik Firebase di `room-actions.js`, paket `left` terkirim ke diri sendiri, & room solo langsung dispose sebelum reconnect | Menghapus kick idle pada WebSocket aktif, menambah keepalive (`15s × 6`), menahan room selama grace 10 detik, guard aktor lokal, serta auto-reconnect cepat + *fallback* recreate room ([LakonRoom.js](colyseus-server/LakonRoom.js), [room-actions.js](room-actions.js), [main.js](src/main.js)). |
| **Ping merah ~185 ms di Fly.io** | Investigasi live header `fly-request-id: ...-nrt` menunjukkan ISP membelokkan Anycast Fly.io lewat **Tokyo** sebelum ke Singapura | Menyiapkan konfigurasi deployment gratis alternatif Singapura non-Anycast untuk **Google Cloud Run** ([deploy-cloudrun.ps1](scripts/deploy-cloudrun.ps1), [.dockerignore](.dockerignore)) dan **Render** ([render.yaml](render.yaml)). |

---

## 4. Riwayat Lengkap Commit Git (14 Commit)

| Commit | Ringkasan Perubahan |
| :--- | :--- |
| `c20d531` | Fallback memory mode untuk setup awal Firebase lokal |
| `9f92fad` | Lantai bawah + tangga 3D, FPP/TPP (`V`), dan batas pemain maks. 10 dinamis |
| `1cc5883` | Perbaikan transisi kamera FPP → TPP & *spring-arm wall collision* |
| `8f39956` | Optimasi sync 10 pemain & perbaikan lag drag properti |
| `bd08faf` | Penambahan 10 emote ekspresif & looping emote (`0–9`, grid 2 kolom) |
| `0b2fcca` | 5 Easter egg ability, spawn bangku/laptop maks. 10, gendong pemain, variasi karakter, & ghost disconnect |
| `03d544d` | Web Audio BGM (mutable) + SFX, free-fire Gun, target kursor Blackhole, gosong+respawn Thunder/Fireball, spin Tornado |
| `7137141` | **Migrasi total dari Firebase ke Colyseus (biner 18 Hz + lerp 60 FPS) & Supabase via Next.js API Routes** |
| `99d8bd7` | Update [fly.toml](fly.toml), [SETUP.md](SETUP.md), & izin `GRANT` `service_role` di [schema.sql](supabase/schema.sql) |
| `8638348` | Fix deploy Vercel ([vercel.json](vercel.json) Next.js + *lazy* canvas texture di [shapes.js](src/shapes.js)) |
| `d46e978` | Ping real-time di tiap pemain, lokasi **Bulan** (gravitasi rendah + loncat melayang) & **Mars** (badai debu), serta pemilih lokasi pemilik ruang |
| `1aef26b` | Fix anti-idle-disconnect, bug karakter lokal hilang, dan auto-reconnect otomatis |
| `a815aa8` | Konfigurasi **Google Cloud Run (`asia-southeast1`)** ([.dockerignore](.dockerignore), [deploy-cloudrun.ps1](scripts/deploy-cloudrun.ps1)) |
| `21fad8c` | Konfigurasi **Render Free Singapore Blueprint** ([render.yaml](render.yaml)) & panduan di [SETUP.md](SETUP.md) |

---

## 5. Status Pengujian & Checklist Akhir

> [!NOTE]
> **Seluruh verifikasi otomatis lulus:**
> - **Unit Test Server (`npm test`):** **6/6 pass** (sinkronisasi biner `Float32`, batas 2–10 pemain, spawn 10 bangku/laptop + gendong + Easter egg, ghost offline, lokasi Bulan/Mars + jump `Y` + ping, serta solo disconnect & auto-reconnect dengan token).
> - **Production Build (`npm run build`):** Sukses tanpa error.
> - **Playwright E2E Visual:** Lolos untuk 2 pemain (picker lokasi, Bulan + loncat melayang + ping badge, Mars + badai debu, 0 page error).

> [!IMPORTANT]
> **Checklist Produksi yang Perlu Anda Pastikan:**
> 1. **Supabase SQL Editor:** Jalankan blok `alter table public.sessions add column if not exists venue ...` dan 3 baris `grant ... to service_role;` dari [schema.sql](supabase/schema.sql).
> 2. **Server Colyseus (Pilih salah satu):**
>    - **Render Free (Singapore, tanpa kartu kredit):** Deploy Blueprint dari [render.yaml](render.yaml).
>    - **Google Cloud Run (`asia-southeast1`, Always Free):** Deploy dari GitHub sesuai [SETUP.md](SETUP.md#L23-L61).
>    - **Fly.io (`sin`):** Jalankan `fly deploy --primary-region sin --ha=false`.
> 3. **Vercel Environment Variables:** Pastikan `NEXT_PUBLIC_COLYSEUS_URL` menggunakan protokol **`wss://`** yang mengarah ke server Colyseus aktif Anda, `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` (Secret Key) terisi, lalu **Redeploy**.
> 4. **Kebersihan Lokal:** File lama `*firebase-adminsdk*.json` di folder lokal sudah tidak dipakai dan aman dihapus secara manual.
