# meeting-gabut

## Lakon

Panggung Three.js untuk latihan drama bersama hingga sepuluh tamu (batas pemain per ruang bisa diatur `2–10`). Jalankan `npm ci` dan `npm run dev`. Lihat [pengaturan Firebase dan Vercel](./SETUP.md) sebelum deployment.

- Buka situs untuk langsung masuk. Klik kode ruang untuk membuat ruang lain, bergabung dengan kode, atau mengatur **maks. pemain ruang** (`2–10`, default `10`). Bagikan tautan dari **Undang**. Untuk perangkat lain di Wi-Fi yang sama, buka alamat IP LAN komputer server dengan port yang sama.
- Bergerak dengan **WASD**, tombol panah, klik lantai, atau joystick. **Q / R** memutar di tempat. **1–9** memilih gestur (lengkap 16 emote di menu **Gestur**, termasuk emote looping seperti Tepuk tangan, Menari, Sorak, Senam, Lari tempat, Joget, Meditasi, Hormat, Mikir, dan Hati) dan **0** menetralkan.
- Gunakan tangga di kiri/kanan depan panggung, klik **Lt. Bawah / Lt. Atas**, atau tekan **G** untuk turun ke **lantai bawah** di bawah panggung maupun kembali naik ke panggung.
- Tekan **Samping** untuk mendatangi meja cadangan. Ada empat meja. **E** mengangkat meja terdekat atau meletakkan barang yang dibawa. Hijau berarti posisi tersedia. **L** membawa atau menaruh laptop, termasuk ke meja lain. Laptop di meja ikut berpindah. **F** duduk di bangku atau berdiri. Di ponsel, ketuk aksi yang muncul.
- **Properti** memilih meja/laptop, menggeser dekorasi, serta **spawn hingga 10 bangku dan 10 laptop** dalam satu ruangan. **Karakter** mengatur nama, 10 warna baju, 5 warna kulit, 5 gaya rambut, dan 5 aksesori.
- Dekati pemain lain dan tekan **C** untuk **menggendong / menurunkan** pemain. Jika pemain terputus, karakternya berubah pucat/abu-abu selama 10 detik agar bisa menyambung ulang sebelum menghilang otomatis.
- **Easter Egg (5 nama unik):** ubah nama karakter ke **Gun**, **Fireball**, **Blackhole**, **Thunder**, atau **Tornado**, lalu arahkan kursor (atau hadap kamera di FPP/TPP) dan tekan **X** untuk tembak bebas / spawn di koordinat target dengan efek fisika terpental atau tersedot!
- **Musik & efek suara:** musik latar ruang otomatis menyala pelan dan bisa di-mute/unmute kapan saja lewat tombol musik di kanan atas atau tombol **M** (efek suara interaksi & ability tetap aktif).
- Tekan **V** kapan saja untuk beralih cepat antara **FPP (Orang pertama)** dan **TPP (Orang ketiga)**. **K** atau **Kamera** membuka tampilan panggung, FPP, TPP, tampak atas, penonton, atau kamera bebas. Dalam FPP/TPP seret layar untuk memutar kamera (roda mouse untuk zoom di TPP). Dalam kamera bebas seret untuk memutar, geser dengan klik kanan atau dua jari, dan zoom dengan gulir atau cubit. Penonton tidak menempati panggung. Pilih **Kembali bermain** untuk tampil lagi.
