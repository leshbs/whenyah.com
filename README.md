# Rally Tycoon

Rally game sekolah untuk maksimal 15 tim. Tim bermain minigame fisik pada 12 pos dan mengelola tycoon real-time melalui HP.

## Arsitektur

- React menangani halaman tim, petugas, koordinator, dashboard, dan data UI.
- Phaser menangani dunia tycoon: customer, kamera drag/zoom, animasi, dan gameplay map.
- Supabase menangani autentikasi, PostgreSQL, aturan ekonomi, serta pembaruan real-time.

## Menjalankan aplikasi

1. Salin `.env.example` menjadi `.env` dan isi kredensial Supabase bila tersedia.
2. Jalankan `npm install`.
3. Jalankan `npm run dev`.

Versi awal tetap dapat dibuka tanpa Supabase karena halaman memakai seed UI lokal. Untuk backend, lihat `docs/supabase-setup.md` (migration, seed, akun, dan peran).

## Perintah

- `npm run dev` menjalankan aplikasi lokal.
- `npm test` menjalankan unit test.
- `npm run typecheck` memeriksa TypeScript.
- `npm run build` menghasilkan build produksi.

## Konten awal

Seed database membuat satu event, 15 tim, 12 pos, 15 ronde, tycoon dengan saldo awal Rp100, serta katalog Kios, Arcade, dan Kafe.
## Versi main pertama (offline)

Buka **`/play`** (`http://localhost:5173/play` saat `npm run dev`). Halaman ini tidak butuh login maupun
Supabase: seluruh aturan tycoon berjalan di browser lewat `src/features/tycoon/economy/engine.ts`.

Cara bermain — layar hanya berisi pulau tycoon dan beberapa tombol:

1. Kiri atas: **uang**, **terlayani**, dan **parkir**. Kanan atas: tombol jeda/lanjut dan tombol
   kecepatan yang berputar 1× → 2× → 0,5× (pelanggan tetap datang 1 per detik).
2. Tombol **Shop** (kanan bawah) membuka daftar toko sebagai panel geser; harga dan syarat buka
   tertulis di barisnya. Pilih satu toko, panel menutup sendiri, lalu klik petak bata di peta.
   Petak yang tidak bisa dipakai menjelaskan alasannya lewat toast/hint.
3. Tombol **Lahan** (di atas Shop) menjelaskan tier pulau dan syarat upgrade-nya.
4. Klik bangunan untuk panel info dari bawah: upgrade (butuh pelanggan terlayani jenis itu), merge
   2 Lv2 jadi Lv3 (gratis), jual (kembali 75 %), atau pindah lewat tombol panah di kiri tombol X.
   Merge hanya menerima dua Lv2 sejenis yang berdiri bersebelahan di sayap yang sama: Lv3 hasil
   merge selalu menempati tepat dua petak yang tadi dipakai kedua Lv2 itu, tidak pernah melompat
   ke petak kosong lain. Kalau belum bersebelahan, geser dulu salah satunya dengan tombol Pindah.
   Peta lalu masuk mode pindah: petak tujuan yang sah menyala hijau, dan ketukan yang ditolak
   menjelaskan alasannya. Lv3 (satu persegi 1x2 petak) hanya bertukar utuh dengan Lv3 lain,
   sedangkan Lv1/2 hanya bertukar dengan Lv3 yang menempel di ujung strip 1x3 yang sama sehingga
   urutan [toko][Lv3][Lv3] menjadi [Lv3][Lv3][toko]. Tukar tempat selalu gratis, dan "kanan"
   selalu diukur dari sudut pandang pemain - di sayap kiri pun begitu. Panel ini hanya tertutup
   lewat tombol X-nya.
5. Kamera: **geser** peta untuk mengangkat pandangan, **cubit dua jari** (atau roda tetikus) untuk
   zoom 0,85×–4× dari ukuran pas layar. Ketuk tetap berarti memilih/membangun; geseran lebih dari
   9 px atau tekanan lebih dari 0,55 detik dianggap geser, bukan ketuk. Kamera tidak bisa
   dipindah sampai pulau hilang dari layar, dan zoom otomatis menyesuaikan lagi saat layar berubah
   ukuran (URL bar ponsel, rotasi) kecuali pemain sudah mengatur zoom sendiri.

Aturan inti (v4): 14 jenis toko, maksimal **4 petak per jenis** (Lv1/Lv2 = 1 petak, Lv3 = 2 petak),
Lv2 terbuka di 50 pelanggan terlayani, Lv3 di 120 pelanggan + merge dua Lv2 bersebelahan, kapasitas parkir
120/180/260, potensi pulau 100 % = Rp 370 000 per pelanggan.

Untuk ponsel: viewport `viewport-fit=cover` dan `maximum-scale=1` (cubitan milik peta, bukan halaman),
kanvas `touch-action: none`, kontrol HUD menghindari notch lewat `env(safe-area-inset-*)`, dan tata
letak ringkas dipakai saat tinggi layar ≤ 520 px (ponsel landscape).

Pixel art ada di `public/assets` (13 keluarga toko × 3 level × 2 sayap, plus karakter pelanggan dan
tiga ukuran pulau). Toko Elektronik untuk sementara memakai sprite Game Center dengan tint biru
(`PLACEHOLDER_TINT` di `game/assets.ts`); begitu art-nya jadi, cukup taruh `electronics_{L,R}.png` dan
hapus alias di `ART`.

Kode:

- `src/features/tycoon/economy/` — `catalog.ts` (14 toko + tier pulau), `deck.ts` (27 kartu pelanggan),
  `board.ts` (geometri isometrik), `engine.ts` (simulasi).
- `src/features/tycoon/game/` — `assets.ts` (manifest + offset sprite/shadow hasil ukur),
  `TycoonScene.ts` (Phaser), `PhaserGame.tsx` (mount).
- `src/features/tycoon/TycoonPage.tsx` + `src/styles/tycoon.css` — HUD pixel art.
- `docs/economy-balance.md` — semua angka, simulasi, dan keputusan desain.
- `node scripts/economy-sim.mjs --runs 200` — menjalankan ulang simulasi ekonomi.
