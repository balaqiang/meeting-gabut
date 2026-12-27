# meeting-gabut — Lakon

Panggung 3D Three.js multiplayer (maksimal 10 tamu, batas per ruang bisa diatur `2–10`) menggunakan:
- **Colyseus (Fly.io Singapura / `sin`)** untuk real-time sync posisi via paket biner `Float32Array` ~18 Hz + **Client-Side Interpolation (lerp 60 FPS)** di Three.js.
- **Supabase (Singapura / `ap-southeast-1`) + Next.js API Routes** untuk penyimpanan akun & skor yang hanya dipanggil saat sesi dimulai dan selesai.

Lihat panduan lengkap setup di [SETUP.md](./SETUP.md).

### Fitur Utama
- **Ruang & Kapasitas:** klik kode ruang untuk membuat ruang baru, bergabung lewat kode, atau mengatur batas pemain (`2–10`). Klik ikon piala di kanan atas untuk melihat **Papan Skor** dari Supabase.
- **Gerak & Lantai Bawah:** gerak dengan **WASD**, panah, klik lantai, atau joystick; **Q / R** memutar di tempat. Gunakan tangga depan kiri/kanan atau tombol **Lt. Bawah / Lt. Atas** (**G**) untuk turun ke lantai bawah di bawah panggung.
- **Kamera FPP & TPP:** tekan **V** kapan saja untuk beralih cepat antara **FPP** dan **TPP**, atau **K** untuk menu kamera lengkap (Panggung, FPP, TPP, Dari atas, Penonton, Kamera bebas).
- **Properti & Spawn:** tekan **E** angkat/taruh meja, **L** bawa/taruh laptop, **F** duduk/berdiri di bangku. Menu **Properti** bisa spawn hingga **10 bangku & 10 laptop** dalam satu ruangan.
- **Karakter & Emote:** 10 warna baju, 5 warna kulit, 5 gaya rambut, 5 aksesori, serta **16 emote** (termasuk emote looping seperti Senam, Menari, Lari tempat, Joget, Meditasi; shortcut **1–9**, **0** netral).
- **Gendong & Ghost Disconnect:** dekati pemain lalu tekan **C** untuk menggendong / menurunkan. Pemain yang terputus akan tampil pucat abu-abu selama 10 detik sebelum menghilang jika tidak menyambung ulang.
- **5 Easter Egg Ability:** ubah nama karakter ke **Gun**, **Fireball**, **Blackhole**, **Thunder**, atau **Tornado**, arahkan kursor (atau hadap kamera di FPP/TPP) lalu tekan **X**!
- **Musik & SFX:** musik latar ruang bisa di-mute/unmute dari ikon musik di kanan atas atau tombol **M**.
