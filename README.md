# meeting-gabut · Lakon

Lakon adalah ruang latihan drama 3D untuk 2–10 orang. Masuk sebagai tamu, bagikan kode ruang, lalu coba posisi pemain, gestur, dan perpindahan properti bersama. Kamu juga bisa berlatih sendiri atau menonton dari kursi penonton.

![Teater Utama dengan karakter, meja latihan, dan kontrol panggung](docs/screenshots/teater.png)

## Tiga lokasi latihan

| Bulan | Mars |
| --- | --- |
| ![Panggung Bulan dengan Bumi di langit](docs/screenshots/bulan.png) | ![Panggung Mars dengan latar ngarai merah](docs/screenshots/mars.png) |
| Gravitasi rendah membuat pemain melayang lebih lama. | Lompatan lebih pendek di bawah langit berdebu. |

Pemilik ruang bisa berpindah lokasi lewat menu **kode ruang**. Semua pemain mengikuti perpindahan itu. Di **Teater**, tombol loncat disembunyikan.

## Instalasi lokal

Siapkan **Node.js 22.9+**, npm, Git, dan browser dengan WebGL 2. Jalankan perintah berikut di terminal.

```sh
git clone https://github.com/balaqiang/meeting-gabut.git
cd meeting-gabut
npm ci
npm run dev
```

Jika sudah mengunduh ZIP, ekstrak dahulu. Buka terminal di folder yang memuat `package.json`, lalu jalankan dua perintah terakhir.

Buka [localhost:3000](http://localhost:3000). Satu perintah `npm run dev` menjalankan Next.js di port `3000` dan Colyseus di port `2567`. Untuk latihan lokal, kamu bisa langsung bermain tanpa membuat akun atau mengisi file konfigurasi. Tekan **Ctrl+C** untuk menghentikan server.

## Mulai latihan

1. Buka halaman untuk langsung masuk ke ruang. Klik **kode ruang → Buat ruang baru** untuk memilih lokasi dan batas pemain.
2. Klik **Undang** untuk menyalin tautan. Teman juga bisa memilih **Gabung dengan kode** dan memasukkan enam karakter kode ruang.
3. Buka **Karakter** untuk mengatur nama, pakaian, warna kulit, rambut, dan aksesori. Pilih **Gestur** untuk mencoba 16 gerakan.
4. Pindahkan salah satu dari empat meja dari **Samping** ke panggung. Ikuti penanda posisi sebelum meletakkannya. Laptop bisa ditaruh di atas meja. Menu **Properti** juga bisa menambah bangku dan laptop hingga masing-masing 10 buah.
5. Buka **Kamera** untuk memilih Panggung, Orang pertama, Orang ketiga, Dari atas, Penonton, atau Kamera bebas. Dua mode terakhir menyembunyikan karaktermu. Tekan **Kembali bermain** untuk tampil lagi.

Untuk mencoba dua pemain di komputer yang sama, buka tautan undangan di jendela privat. Untuk perangkat lain di Wi-Fi yang sama, buka alamat IP lokal komputer server di port `3000` sebelum menyalin undangan. Pastikan kedua port dapat diakses dari jaringan tersebut.

## Kontrol

| Tombol | Aksi |
| --- | --- |
| WASD, panah, atau klik lantai | Berjalan |
| Q / R | Putar badan di tempat |
| Spasi | Loncat di Bulan dan Mars |
| G | Pindah lantai |
| K / V | Buka menu kamera / beralih antara orang pertama dan ketiga |
| E / L | Angkat atau taruh meja / laptop |
| F / C | Duduk atau berdiri / gendong atau turunkan pemain |
| 1–9 / 0 | Pilih gestur / kembali netral |
| M | Nyalakan atau matikan musik |
| Esc | Tutup menu |

### Bermain di ponsel

Gunakan joystick kiri untuk berjalan, tombol panah melingkar di kanan untuk berputar, dan tombol aksi yang muncul saat kamu mendekati objek. Ketuk ikon tanda tanya untuk membuka panduan.

<img src="docs/screenshots/ponsel.png" width="280" alt="Tampilan ponsel di Mars dengan joystick dan tombol loncat">

<details>
<summary>Lima kemampuan tersembunyi</summary>

Ubah nama panggung menjadi **Gun**, **Fireball**, **Blackhole**, **Thunder**, atau **Tornado**. Arahkan ke sasaran lalu tekan **X** atau ketuk tombol kemampuan.

</details>

## Konfigurasi dan produksi

Three.js merender panggung, Colyseus menyinkronkan pemain dan properti, sedangkan Next.js melayani halaman dan API. Supabase bersifat opsional untuk menyimpan sesi dan skor antarkunjungan.

Salin [`.env.example`](.env.example) menjadi `.env.local` di samping `package.json` jika perlu mengubah konfigurasi. Jalankan ulang server setelah mengubahnya.

| Variabel | Kegunaan |
| --- | --- |
| `NEXT_PUBLIC_COLYSEUS_URL` | Alamat WebSocket yang bisa dijangkau pemain. Jika kosong, browser memakai host halaman dan port 2567. Gunakan `wss://` untuk situs HTTPS. |
| `COLYSEUS_PORT` | Port server permainan, bawaan `2567`. |
| `OFFLINE_GRACE_MS` | Waktu tunggu sambungan ulang, bawaan `10000` milidetik. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Konfigurasi API untuk penyimpanan sesi dan skor. Simpan kunci hanya di server. |

**Jangan commit `.env.local` atau membagikan kunci layanan.** Jika bermain lewat jaringan lokal, jangan isi alamat WebSocket dengan `localhost` milik komputer server.

Untuk menguji produksi, hentikan mode pengembangan lalu jalankan `npm run build`. Jalankan `npm run start:colyseus` di terminal pertama dan `npm start` di terminal kedua. Untuk Vercel, siapkan server Colyseus terpisah dan setel alamat WebSocket sebelum build. Ikuti [panduan deployment dan Supabase](SETUP.md).

## Pengujian

Jalankan `npm test` untuk menguji server. Untuk pengujian antarmuka, pasang Google Chrome, jalankan aplikasi lokal, lalu buka terminal kedua.

```sh
node tests/interface.js
node tests/browser.js
node tests/touch.js
```

- `interface.js` memeriksa pergantian lokasi, lompatan, tata letak, kamera, dan properti.
- `browser.js` memeriksa sinkronisasi gerak, gestur, dan mode penonton untuk dua tamu.
- `touch.js` menyimulasikan ketukan dan penggunaan joystick di layar ponsel tegak dan mendatar.

Jalankan `node tests/interface.js --screenshots` untuk memperbarui empat gambar di [docs/screenshots](docs/screenshots).
