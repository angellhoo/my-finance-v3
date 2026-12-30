# My Finance V3 — PWA (Android + Windows)

Paket ini berisi aplikasi Google Apps Script V3 dan PWA launcher yang bisa di-install di Android serta Windows. Mode offline **tidak diaktifkan**. Data tetap berada di Google Spreadsheet.

## Isi paket
- `Code.gs` — backend + fungsi database Google Sheets.
- `Index.html` — aplikasi keuangan V3.
- `index.html` — PWA launcher yang menampilkan Web App Apps Script.
- `manifest.webmanifest`, `sw.js`, `icons/` — aset instalasi PWA.
- `app-config.js` — konfigurasi URL Web App Apps Script.

## Bagian A — Buat backend Google Sheets
1. Buat Google Spreadsheet kosong.
2. Buka **Extensions → Apps Script**.
3. Ganti isi `Code.gs` dengan file dari paket ini.
4. Buat file HTML bernama **Index** (tanpa ekstensi) lalu salin `Index.html`.
5. Pilih fungsi `setup` dan klik Run. Berikan izin Google yang diminta.
6. Pastikan zona waktu project Apps Script adalah `Asia/Jakarta` (Project Settings).
7. Klik **Deploy → New deployment → Web app**.
8. Execute as: **Me**. Who has access: **Only myself** untuk pemakaian pribadi.
9. Klik Deploy dan salin URL yang berakhiran `/exec`.

> Jangan bagikan URL deployment atau spreadsheet. PIN aplikasi hanya lapisan tambahan, bukan pengganti kontrol akses Google.

## Bagian B — Hubungkan PWA
1. Buka `app-config.js`.
2. Ganti `PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE` dengan URL `/exec` hasil deployment.
3. Simpan file.
4. Upload seluruh isi folder paket (termasuk subfolder `icons`) ke hosting HTTPS statis.

### Hosting yang disarankan: GitHub Pages
1. Login / buat akun GitHub.
2. Buat repository baru, misalnya `my-finance-pwa`.
3. Upload semua file di folder ini ke root repository.
4. Buka **Settings → Pages**.
5. Pada Build and deployment, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu Save.
6. Tunggu sampai GitHub Pages menampilkan URL HTTPS situs.

Alternatif: Firebase Hosting atau hosting statis HTTPS lain. Jangan mengunggah spreadsheet, data transaksi, atau kredensial ke repository.

## Bagian C — Instal di Android
1. Buka URL GitHub Pages melalui Chrome.
2. Tekan **Buka My Finance** jika URL Apps Script belum otomatis terisi.
3. Jika browser menampilkan layar Google sign-in, login ke akun yang diberi akses.
4. Setelah aplikasi tampil, buka menu Chrome (⋮) → **Install app** atau **Add to Home screen** → Install.

## Bagian D — Instal di Windows
1. Buka URL GitHub Pages melalui Chrome atau Edge.
2. Pastikan aplikasi launcher terbuka.
3. Klik ikon Install di address bar, atau menu browser → **Install My Finance**.
4. Aplikasi akan muncul di Start Menu dan dapat dipin ke taskbar.

## Catatan penting tentang iframe
PWA launcher menampilkan Apps Script Web App di dalam iframe. `Code.gs` sudah mengaktifkan `ALLOWALL` agar dapat di-embed. Jika browser menolak iframe, gunakan tautan **Buka langsung** pada layar awal. Penggunaan iframe dapat dipengaruhi pengaturan third-party cookies/login Google pada browser; jika terjadi masalah, buka langsung URL Apps Script di tab baru.

## Keamanan dan data
- PWA ini online-only. Service worker hanya membantu instalasi shell; tidak menyimpan data transaksi untuk offline.
- Google Apps Script dan Spreadsheet tetap menjadi backend/database.
- Untuk penggunaan pribadi, pertahankan akses deployment **Only myself**.
- Jangan mengubah akses menjadi publik untuk mengatasi masalah login iframe.
- Lakukan uji transaksi kecil dan cek spreadsheet sebelum penggunaan rutin.

## Isi anggaran awal
Gaji acuan Rp8.000.000. Anggaran default: kost Rp1.180.000; makan Rp940.000; listrik/pulsa/internet Rp300.000; laundry/perlengkapan mandi Rp300.000; kebutuhan pribadi Rp400.000; kesehatan Rp200.000; hiburan Rp500.000; dana tahunan Rp680.000. Transport tetap di luar anggaran. Saldo awal rekening perlu diisi sesuai saldo sebenarnya.
