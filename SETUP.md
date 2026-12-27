# Lakon — pengaturan Firebase dan Vercel

## 1. Siapkan Firebase Realtime Database

1. Di [Firebase Console](https://console.firebase.google.com/), buat proyek khusus Lakon. Buka **Build → Realtime Database → Create Database**. Pilih **Singapore (asia-southeast1)** jika pemain di Indonesia, lalu **Locked mode**.
2. Di tab **Rules**, tempel seluruh isi [database.rules.json](./database.rules.json), lalu pilih **Publish**. Aturan berikut menolak baca dan tulis langsung dari browser. Server menggunakan Firebase Admin. Jangan terapkan aturan ini ke database bersama aplikasi lain.

   ```json
   {
     "rules": {
       ".read": false,
       ".write": false,
       "lakon": { "rooms": { ".indexOn": ["until"] } }
     }
   }
   ```

3. Salin URL HTTPS dari tab **Data**. Gunakan URL persis yang ditampilkan, tanpa akhiran `.json`. Server otomatis membuat data di `lakon/rooms/{kode}`. Tidak perlu membuat tabel, mengaktifkan Authentication, atau memasukkan Firebase Web SDK.
4. Di **Project settings → Service accounts → Firebase Admin SDK**, pilih **Generate new private key**. Simpan JSON di luar folder proyek. Perlakukan seperti kata sandi. [Panduan Firebase Admin](https://firebase.google.com/docs/database/admin/start)

## 2. Simpan empat variabel

Di Vercel, buka **Project → Settings → Environment Variables**. Tambahkan empat nilai berikut untuk **Production**. Untuk **Preview**, gunakan database uji terpisah.

| Nama | Sumber |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `project_id` dari JSON |
| `FIREBASE_DATABASE_URL` | URL Realtime Database dari tab Data |
| `FIREBASE_CLIENT_EMAIL` | `client_email` dari JSON |
| `FIREBASE_PRIVATE_KEY` | Seluruh `private_key` dari JSON termasuk BEGIN dan END, tanpa tanda kutip JSON |

Kunci dapat memakai baris baru asli atau teks literal `\n`. Server otomatis mengubah `\n` menjadi baris baru. Jangan simpan kunci dalam kode, Git, `vercel.json`, atau variabel publik. Jangan set `FIREBASE_DATABASE_EMULATOR_HOST` di Vercel.

## 3. Unggah ke Vercel

Ekstrak ZIP. Impor folder yang berisi `package.json` dan `vercel.json` melalui repositori Git di Vercel, atau jalankan `npx vercel` dari folder ini. Pilih preset **Other** dan Node.js **24.x**. [vercel.json](./vercel.json) sudah menetapkan `npm ci`, `npm run build`, folder `dist`, serta Fluid Compute. Sertakan semua berkas sumber termasuk folder `api`. Mengunggah hanya `dist` akan menghilangkan server ruang.

Setelah variabel disimpan, pilih **Redeploy** atau jalankan `npx vercel --prod`. Buka alamat HTTPS proyek. Salin tautan lewat **Undang** dan uji di browser lain. Cek apakah kedua pemain melihat gerakan dan meja yang sama. Browser terhubung ke `/api/room` di domain yang sama. [WebSocket Vercel](https://vercel.com/docs/functions/websockets) dibatasi durasi fungsi. Aplikasi otomatis menyambung ulang dan memuat posisi properti. Barang yang dipegang dan kursi dilepas saat terputus.

## Menjalankan secara lokal

Gunakan Node.js 24 dan jalankan `npm ci` lalu `npm run dev` dari folder proyek. Buka [localhost:3000](http://localhost:3000/). Tanpa variabel Firebase, ruang tersimpan di memori selama server berjalan. Maksimal sepuluh tamu termasuk penonton (batas per ruang bisa diatur `2–10`, dan `MAX_ROOMS` opsional untuk membatasi jumlah ruang lokal). Ruang kedaluwarsa sekitar sepuluh menit setelah ditinggal.

Untuk Firebase lokal, salin [.env.example](./.env.example) menjadi `.env.local` di samping `package.json`. Isi empat nilai lalu jalankan ulang `npm run dev`. Tulis nilai kunci satu baris dengan `\n` di antara baris. File ini dibaca otomatis oleh `npm start`. Jangan unggah file tersebut.

## Pengujian

- `npm test` menguji aturan ruang dan sinkronisasi lokal.
- Jalankan `node tests/browser.js`, `node tests/furniture.js`, dan `node tests/interface.js` saat server aktif di port 3000. Uji memakai Chrome yang terpasang.
- Dengan Java 21 dan Firebase CLI, jalankan `firebase emulators:exec --only database --project demo-lakon "node tests/firebase.js"` untuk menguji dua endpoint dan aturan database tanpa menyentuh data produksi.
