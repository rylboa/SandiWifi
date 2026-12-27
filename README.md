# 📶 WiFi Sandi Saver

Aplikasi Android sederhana untuk memindai WiFi di sekitar, menghubungkan,
dan menyimpan SSID + password secara otomatis **hanya setelah koneksi
berhasil**. Dibangun dan di-build sepenuhnya lewat GitHub Actions,
tanpa Android Studio.

## ✨ Fitur

- 🔍 **Scan WiFi** di sekitar, diurutkan dari sinyal terkuat,
  lengkap dengan band (2.4GHz / 5GHz) dan kekuatan sinyal (dBm)
- 🔐 **Simpan otomatis** SSID & password setelah sukses terhubung,
  gagal terhubung tidak akan disimpan
- 🙈 **WiFi tersembunyi**: tambah manual SSID yang tidak disiarkan,
  tetap bisa dihubungkan lagi dari daftar tersimpan tanpa scan
- 📋 **Salin password** ke clipboard dengan satu ketukan
- 📷 **QR Code WiFi** format standar, bisa dipindai kamera HP lain
  untuk langsung terhubung
- 📤 **Bagikan QR Code** sebagai gambar ke WhatsApp dan aplikasi lain
- 💾 **Cadangkan & pulihkan** daftar WiFi ke file JSON
- 🔒 Password di dalam aplikasi tersimpan **terenkripsi**
  (EncryptedSharedPreferences, AES-256)

## 📱 Cara Pakai

1. Ketuk **Scan WiFi di Sekitar**, izinkan akses perangkat WiFi terdekat
2. Ketuk nama WiFi, masukkan password, ketuk **Hubungkan**
3. Setujui dialog resmi Android untuk menyambungkan jaringan
4. Jika sukses, WiFi masuk ke daftar **WiFi Tersimpan**
5. Ketuk WiFi tersimpan untuk membuka menu: Hubungkan, Salin Password,
   Tampilkan QR Code, Bagikan QR Code, atau Hapus
6. Untuk jaringan tersembunyi, gunakan tombol
   **+ Tambah WiFi Tersembunyi** dan ketik SSID-nya persis sama

## ⚠️ Catatan

- Membutuhkan Android 10 (API 29) ke atas
- Koneksi dilakukan lewat dialog resmi Android
  (`WifiNetworkSpecifier`), sesuai aturan keamanan Android modern
- File cadangan JSON berisi password dalam teks biasa,
  simpan di tempat yang aman dan jangan dibagikan
- Pastikan WiFi dan Lokasi/GPS menyala agar scan berhasil

## 🛠️ Teknologi

- Kotlin
- AndroidX AppCompat & Core KTX
- AndroidX Security Crypto
- ZXing (pembuat QR Code)
- GitHub Actions untuk build APK

## 📦 Build

Setiap push ke branch `main` akan memicu GitHub Actions untuk
membangun APK debug. Hasilnya bisa diunduh dari tab **Actions**,
pilih run terbaru yang hijau, lalu unduh artifact-nya.
