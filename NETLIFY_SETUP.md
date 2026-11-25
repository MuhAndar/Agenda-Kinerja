# 🚀 Panduan Setup Netlify (Branch: netlify-preview)

Branch ini khusus disiapkan untuk deployment dan pengetesan live display pada **Netlify** sebelum digabungkan ke server lokal.

---

## 🌟 Keunggulan Deployment Netlify:
1. **Frontend & Serverless Backend Otomatis Aktif**: `index.html` dan `proxy.js` berjalan dalam satu domain.
2. **Kunci API & Dokumen Aman**: Semua kunci rahasia disimpan di menu *Environment Variables* Netlify, tidak terekspos di kode publik.
3. **Kompatibilitas Penuh**: Permintaan dari browser ke `proxy.php` otomatis dialihkan ke fungsi serverless `/.netlify/functions/proxy` secara transparan.

---

## 🛠️ Langkah-Langkah Menghubungkan ke Netlify:

### 1. Masuk / Daftar ke Netlify
- Buka [https://app.netlify.com](https://app.netlify.com) dan masuk menggunakan akun **GitHub** Anda.

### 2. Tambahkan Proyek Baru (*Add new site*)
1. Klik tombol **"Add new site"** > **"Import an existing project"**.
2. Pilih **GitHub** dan berikan otorisasi jika diminta.
3. Cari dan pilih repositori: **`MuhAndar/Agenda-Kinerja`**.

### 3. Konfigurasi Deployment
- **Branch to deploy**: Pilih branch **`netlify-preview`** (jangan pilih `main` agar pengujian terpisah).
- **Base directory**: Biarkan kosong (root).
- **Build command**: Biarkan kosong.
- **Publish directory**: `.` (titik / root).

---

### 4. Masukkan Kunci Rahasia (*Environment Variables*)
Sebelum klik Deploy (atau setelah deploy di menu *Site configuration* > *Environment variables*), tambahkan variabel berikut:

| Key / Nama Variabel | Deskripsi | Contoh Nilai |
|---|---|---|
| `API_KEY` | Google Drive API Key | `AIzaSyC236...` |
| `FOLDER_ID` | ID Folder Google Drive PDF | `1vDGd9QcjKDzlYFCMFs3lnWrwi78jOHXy` |
| `WEATHER_KEY` | OpenWeatherMap API Key | `409e661252f8...` |
| `CITY` | Kota Widget Cuaca | `Makassar` |
| `SHEET_URL` | CSV Sheet Agenda | `https://docs.google.com/spreadsheets/...` |
| `SETTINGS_URL` | CSV Sheet Pengaturan | `https://docs.google.com/spreadsheets/...` |
| `PUB_SHEET_URL` | CSV Sheet Publikasi IG | `https://docs.google.com/spreadsheets/...` |
| `MORNING_URL` | CSV Sheet Morning Person | `https://docs.google.com/spreadsheets/...` |
| `PEGAWAI_URL` | CSV Sheet Data Pegawai | `https://docs.google.com/spreadsheets/...` |
| `BANGKOM_URL` | Endpoint Data Bangkom | `https://bblsdmkomdigimks.id/agenda/proxy.php?action=bangkom` |
| `APPS_SCRIPT_URL` | Webhook Status Pimpinan | `https://script.google.com/macros/s/.../exec` |
| `MODE` | Mode Signage (`full` atau `lite`) | `full` |

*(Catatan: Jika variabel belum diisi, fungsi serverless memiliki fallback nilai default bawaan sehingga proyek tetap bisa berjalan).*

---

### 5. Deploy & Tes di TV
1. Klik tombol **Deploy site**.
2. Tunggu proses build (~20–30 detik).
3. Anda akan mendapatkan URL publik, contohnya:  
   👉 **`https://agenda-kinerja-preview.netlify.app`**
4. Buka URL tersebut langsung melalui browser di TV 75–100 inci Anda untuk memeriksa tampilan!
