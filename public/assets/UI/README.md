# Rally Tycoon – UI Kit (pixel art)

Semua ukuran dalam **pixel native**. Tampilkan dengan skala bilangan bulat (2x, 3x, 4x) dan `image-rendering: pixelated`.
Outline memakai navy `#1e1d39` yang sama dengan sprite toko, jadi UI dan game satu palet.

## Cara pakai cepat (web)
```html
<link rel="stylesheet" href="ui.css">
<style>:root{--s:3}</style>   <!-- 1 pixel native = 3 pixel layar -->
<div class="ui ui-popup-wood" style="width:calc(160px*var(--s));height:calc(90px*var(--s))">...</div>
<button class="ui btn orange"><span class="t b">Upgrade</span></button>
<span class="t b">Rp 645.000</span>
```
Buka `ui_demo.html` untuk contoh lengkap (HUD, panel, popup, tombol, seleksi). Contoh berjalan langsung di browser tanpa build.

## 9-slice (ukuran dinamis) – folder `nine_slice/`
Semua panel/bar/tombol adalah gambar kecil 9-slice. Nilai slice (atas, kanan, bawah, kiri) ada di
`nine_slice_manifest.json`. Di Canvas/engine lain: regangkan bagian tengah dan sisi, jangan regangkan sudut.
CSS: `border-image: url(x.png) T R B L fill / (T R B L)*scale stretch;`

| Asset | Slice T,R,B,L | Fungsi |
|---|---|---|
| popup_wood | 7,7,7,7 | Popup/jendela, bingkai kayu + isi inset |
| popup_card | 4,4,4,4 | Kartu terang / tooltip / info card |
| tab_left / tab_right / tab_down / tab_up | sisi menempel layar = 0, lainnya 7 | Panel yang menempel di tepi layar |
| tab_header_active / inactive | 5,5,0,5 / 5,5,5,5 | Tab judul (Items / Tools) |
| stat_bar | 5,5,5,5 | Bar HUD polos (kayu + isi krem) |
| stat_bar_icon | 0,6,0,25 | Bar HUD dengan soket ikon. **Tinggi tetap 24px**, hanya melebar. Ikon 16x16 diletakkan di x=4,y=4 dari tepi luar bar |
| progress_track | 3,3,3,3 | Wadah progress bar |
| progress_fill_orange/green/blue/red | 3,3,3,3 | Isi progress bar (beri padding 1px di dalam track) |
| button_{orange,green,red,wood,card}_{normal,hover,pressed,disabled} | 6,6,6,6 | Tombol. Saat pressed, geser label 1px ke bawah |
| slot_{normal,hover,selected,locked} | 4,4,4,4 | Item list / slot inventory |

Tombol persegi (X, move, pause, gear) memakai 9-slice tombol yang sama dengan ukuran 22x22 native.

## Ikon – folder `icons/` (16x16 kecuali dicatat)
money_bundle (uang terjilid) · customer_served · customer · parking_p · shop_stand (24x24) · close_x · pause · play (resume) ·
speed (fast forward) · move · clock · gear · ground_5x5 (40x23) · ground_6x6 (48x27)

## Seleksi isometrik – folder `selection/`
Sisi putus-putus, sudut solid. Frame `_a` dan `_b` bergantian tiap ~0.5 dtk untuk efek dash bergerak (lihat `ui.css`).
Ukuran canvas = bounding box footprint, jadi letakkan sudut kiri-atas gambar pada bounding box tile.
- `selection_1x1` : 64x32 (1 tile)
- `selection_1x2` : 96x48, memanjang ke kiri-bawah (gx=1, gy=2, plot sayap kiri)
- `selection_2x1` : 96x48, mirror dari 1x2, memanjang ke kanan-bawah (gx=2, gy=1, plot sayap kanan)

## Font – folder `font/`
- `rally_pixel_regular.ttf/.woff`, `rally_pixel_bold.ttf/.woff` (family `RallyPixel`). 1 pixel font = 1/10 em, jadi
  **pakai font-size kelipatan 10px** (10px = 1x, 20px = 2x, 30px = 3x), `line-height` = 11px × skala.
- Atlas bitmap: `pixel_font_*_atlas.png` + `.json` (untuk Canvas/Phaser/Pixi). Putih di atas transparan, warnai via tint.
- Karakter: A–Z, a–z, 0–9 dan `. , : ; ! ? + - / % ( ) ' " = * _ # < > [ ] | & $ @ ~`

## Background – folder `background/`
- `bg_game_480x270.png` : latar rumput isometrik 16:9 dengan vinyet halus dan sedikit dekorasi di tepi. Skala `cover` saja.
- `bg_grass_tile_64x32.png` : tile seamless untuk `background-repeat`, agar bisa dipakai di resolusi apa pun.

## Folder `demo_assets/`
Hanya untuk `ui_demo.html` (peta dan sprite toko dari aset Anda). Boleh dihapus.
