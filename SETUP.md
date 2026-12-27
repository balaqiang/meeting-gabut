# Lakon — Panduan Setup Colyseus (Fly.io Singapura) + Supabase (Singapura) + Next.js

Aplikasi ini **tidak lagi menggunakan Firebase**. Arsitektur dibagi menjadi 2 layanan utama agar gerak 10 pemain mulus 60 FPS tanpa lag:

1. **Real-time Sync (Posisi & Aksi Pemain):** **Colyseus** di **Fly.io (region `sin` / Singapura)** — mengirim koordinat `(x, y, z, a)` dalam paket biner `Float32Array` 16–20 byte pada **~18 Hz**, lalu dihaluskan di client Three.js dengan **Client-Side Interpolation (lerp 60 FPS)**.
2. **Database Akun & Skor:** **Supabase (region Singapura / `ap-southeast-1`)** — dipanggil lewat **Next.js API Routes** (`/api/session/start` dan `/api/session/end`) **hanya saat sesi dimulai atau berakhir** (serta `/api/leaderboard` saat membuka papan skor).

---

## 1. Setup Database Supabase (Region Singapura)

1. Buka [Supabase Dashboard](https://supabase.com/dashboard) → klik **New Project**.
2. Pilih **Region: Southeast Asia (Singapore — `ap-southeast-1`)**.
3. Setelah project siap, buka menu **SQL Editor** → klik **New query**.
4. Salin seluruh isi [supabase/schema.sql](./supabase/schema.sql), tempel ke SQL Editor, lalu klik **Run**.
   - Ini membuat tabel `players` dan `sessions` lengkap dengan indeks dan Row Level Security (akses publik dikunci; hanya server Next.js via `service_role` yang baca/tulis).
5. Buka **Project Settings → API**, lalu catat dua nilai ini:
   - **Project URL** → untuk `SUPABASE_URL`
   - **`service_role` secret key** → untuk `SUPABASE_SERVICE_ROLE_KEY` *(jangan pernah taruh di variabel `NEXT_PUBLIC_*` atau commit ke Git!)*.

---

## 2. Deploy Server Real-time Colyseus ke Singapura

### Opsi A (Direkomendasikan — Gratis & Ping ~20–45ms): Google Cloud Run (`asia-southeast1`)

File [Dockerfile](./Dockerfile) dan [.dockerignore](./.dockerignore) sudah siap langsung untuk Google Cloud Run (otomatis mendengarkan `PORT` dari Cloud Run).

#### Cara 1 — Langsung dari Browser (Tanpa install CLI, Auto-Deploy dari GitHub)
1. Buka [Google Cloud Console → Cloud Run](https://console.cloud.google.com/run) (buat/pilih Google Cloud Project dan pastikan billing aktif untuk kuota *Always Free*).
2. Klik **Deploy container → Service** (atau **Create Service**).
3. Pilih **Continuously deploy from a repository (source or function)** → klik **Set up with Cloud Build**:
   - Hubungkan repo GitHub `balaqiang/meeting-gabut`, branch `^master$`.
   - **Build Type:** pilih **Dockerfile** (Source location: `/Dockerfile`).
4. Atur konfigurasi layanan berikut (penting agar **gratis/scale-to-zero** & semua pemain masuk ke instance Colyseus yang sama):
   - **Service name:** `meeting-gabut-colyseus`
   - **Region:** **`asia-southeast1` (Singapore)**
   - **Authentication:** **Allow public access / Allow unauthenticated invocations**
   - **Service scaling:**
     - **Minimum instances:** `0` *(scale-to-zero saat kosong → tetap dalam kuota Always Free)*
     - **Maximum instances:** **`1`** *(WAJIB `1` agar semua pemain terhubung ke room Colyseus yang sama)*
   - Buka **Container(s), Volumes, Networking, Security**:
     - **Container port:** `8080` *(default Cloud Run — otomatis dibaca `process.env.PORT`)*
     - **Memory:** `512 MiB`, **CPU:** `1`
     - **Request timeout:** **`3600`** detik (60 menit, maksimal untuk WebSocket)
     - **Maximum concurrent requests per instance:** `100`
     - **Session affinity:** **Aktifkan (centang)**
     - **Environment variables:** tambahkan `OFFLINE_GRACE_MS` = `10000` dan `CLOUD_REGION` = `asia-southeast1`
5. Klik **Create** dan tunggu build ~1–2 menit hingga muncul URL `https://meeting-gabut-colyseus-xxxxx-as.a.run.app`.
6. Verifikasi di browser: buka `https://<url-cloud-run-anda>/health` → harus mengembalikan `{"ok":true,"service":"lakon-colyseus","region":"asia-southeast1"}`.
7. Ganti `https://` menjadi `wss://` lalu masukkan ke Vercel (`NEXT_PUBLIC_COLYSEUS_URL=wss://<url-cloud-run-anda>`) dan klik **Redeploy** di Vercel!

#### Cara 2 — Lewat Terminal (`gcloud` CLI)
Jika `gcloud` CLI sudah terpasang di komputer Anda:
```powershell
gcloud auth login
.\scripts\deploy-cloudrun.ps1 -ProjectId "<ID-PROJECT-GCP-ANDA>"
```
Script [scripts/deploy-cloudrun.ps1](./scripts/deploy-cloudrun.ps1) otomatis mengaktifkan API, men-deploy dengan seluruh pengaturan optimal di atas, dan mencetak URL `wss://...` untuk Vercel.

---

### Opsi B (Gratis Tanpa Kartu Kredit — Ping ~30–60ms): Render (`Singapore`)

File [render.yaml](./render.yaml) sudah disiapkan langsung untuk **Render Free Tier** di region **Singapore**.

1. Buka [Render Dashboard](https://dashboard.render.com/) dan login menggunakan akun **GitHub** (tidak perlu kartu kredit).
2. Klik **New +** → pilih **Blueprint** (atau **Web Service**):
   - **Jika pakai Blueprint (paling cepat):** pilih repo **`balaqiang/meeting-gabut`** → Render otomatis membaca [render.yaml](./render.yaml) (Docker, region **Singapore**, plan **Free**, health check `/health`) → klik **Apply**.
   - **Jika pakai Web Service manual:** pilih repo **`balaqiang/meeting-gabut`** → **Language/Runtime: Docker** → **Region: Singapore** → **Instance Type: Free** → klik **Create Web Service**.
3. Tunggu build selesai (~2 menit) hingga muncul URL:
   ```text
   https://meeting-gabut-colyseus.onrender.com
   ```
4. Verifikasi dengan membuka `https://<nama-service-anda>.onrender.com/health` (harus mengembalikan `{"ok":true,"service":"lakon-colyseus","region":"singapore"}`).
5. Di **Vercel → Settings → Environment Variables**, ubah `NEXT_PUBLIC_COLYSEUS_URL` menjadi:
   ```env
   NEXT_PUBLIC_COLYSEUS_URL=wss://<nama-service-anda>.onrender.com
   ```
   lalu klik **Redeploy** di Vercel.
   *(Catatan Render Free: server tidur setelah 15 menit kosong; saat pertama dibuka lagi, butuh ~30–50 detik untuk bangun, setelah bangun ping stabil ~30–60ms dan tidak tidur selama ada pemain.)*

---

### Opsi C (Alternatif): Fly.io (Region Singapura `sin`)

File [Dockerfile](./Dockerfile) dan [fly.toml](./fly.toml) sudah disiapkan dengan `primary_region = "sin"` (Singapura) dan health check `/health`.

1. Install Fly CLI (`flyctl`):
   - **Windows (PowerShell):**
     ```powershell
     powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
     ```
   - **macOS / Linux:**
     ```bash
     curl -L https://fly.io/install.sh | sh
     ```
2. Login ke akun Fly.io:
   ```bash
   fly auth login
   ```
3. (Opsional) Ubah nama `app = "lakon-colyseus-sg"` di [fly.toml](./fly.toml) jika nama tersebut sudah dipakai orang lain (harus unik global di Fly.io).
4. Buat aplikasi di region Singapura (`sin`) dan deploy dengan **1 mesin** (`--ha=false` penting agar semua pemain selalu terhubung ke instance Colyseus yang sama):
   ```bash
   fly apps create <nama-app-unik-anda>
   fly deploy --primary-region sin --ha=false
   ```
   *(Pastikan field `app` di [fly.toml](./fly.toml) sama dengan `<nama-app-unik-anda>`. Flag `--primary-region sin` opsional karena `primary_region = "sin"` sudah terpasang di `fly.toml`.)*
5. Verifikasi server hidup dengan membuka:
   ```text
   https://<nama-app-unik-anda>.fly.dev/health
   ```
   Harus mengembalikan JSON `{"ok":true,"service":"lakon-colyseus","region":"sin"}`.
6. Alamat WebSocket Colyseus produksi Anda adalah:
   ```text
   wss://<nama-app-unik-anda>.fly.dev
   ```

---

## 3. Setup Frontend & API Next.js (Lokal & Vercel)

### A. Menjalankan secara lokal

1. Salin [.env.example](./.env.example) menjadi `.env.local` (atau bersihkan variabel `FIREBASE_*` lama dari `.env.local` Anda):
   ```env
   NEXT_PUBLIC_COLYSEUS_URL=ws://localhost:2567
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key-anda>
   COLYSEUS_PORT=2567
   OFFLINE_GRACE_MS=10000
   ```
   *(Jika `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` belum diisi saat uji lokal, game tetap berjalan normal tanpa error dan skor berjalan lokal.)*
2. Install dependensi & jalankan keduanya sekaligus (Colyseus di port `2567` + Next.js di port `3000`):
   ```bash
   npm install
   npm run dev
   ```
3. Buka [http://localhost:3000](http://localhost:3000).

### B. Deploy Next.js ke Vercel

1. Impor repositori GitHub ini di [Vercel](https://vercel.com/) (framework **Next.js** otomatis terdeteksi).
2. Di **Project → Settings → Environment Variables**, tambahkan **3 variabel** berikut:

| Nama Variabel | Nilai |
| --- | --- |
| `NEXT_PUBLIC_COLYSEUS_URL` | `wss://<nama-app-unik-anda>.fly.dev` |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key dari Supabase |

3. Hapus semua variabel `FIREBASE_*` lama di Vercel jika masih ada.
4. Klik **Deploy / Redeploy**.

---

## 4. Pembersihan File Firebase Lama (Opsional di Komputer Lokal)

File kode Firebase sudah dihapus dari repositori. Di komputer lokal Anda, silakan hapus manual file JSON service account lama (`meeting-gabut-firebase-adminsdk-*.json`) agar folder bersih.

---

## 5. Pengujian

- `npm test` — menjalankan pengujian server Colyseus (paket biner `Float32Array`, batas 10 pemain & limit dinamis, lantai bawah, spawn bangku/laptop, gendong pemain, Easter egg, dan ghost disconnect).
- `npm run build` — memverifikasi build produksi Next.js.
