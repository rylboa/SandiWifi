# WiFi Sandi Saver (Android Kotlin)

Aplikasi Android native untuk memindai Wi-Fi di sekitar, menyambung lewat dialog konfirmasi resmi Android, menyimpan password terenkripsi (**AES-256-GCM** lewat `EncryptedSharedPreferences`) **hanya setelah koneksi berhasil**, serta mengekspor cadangan **JSON / CSV** yang kompatibel dengan aplikasi web **SandiWiFi**.

## Cara Build APK Otomatis di GitHub Actions

1. Buat repository baru di GitHub (mis. `wifi-sandi-saver`).
2. Ekstrak seluruh isi file ZIP ini lalu upload / push ke branch `main`.
3. Buka tab **Actions** → tunggu workflow **Build APK** selesai (ikon centang hijau).
4. Klik workflow tersebut → unduh `wifi-sandi-saver-apk` di bagian **Artifacts** → ekstrak `app-debug.apk` → install di HP Android Anda.

## Perbaikan Penting di Versi Ini

- `gradle.properties` ditambahkan (`android.useAndroidX=true`) agar build Gradle tidak gagal.
- `ContextCompat.registerReceiver(..., RECEIVER_EXPORTED)` agar tidak crash `SecurityException` di Android 14+.
- Password **hanya disimpan di callback `onAvailable()`** setelah benar-benar berhasil terhubung.
- Dukungan **WPA3**, **WPA2**, dan jaringan **Terbuka (OPEN)** + cek layanan Lokasi/GPS.
- Password disembunyikan secara default dengan tombol **Tampilkan kata sandi**.
- Fitur **Ekspor JSON / CSV** langsung kompatibel untuk diimpor ke aplikasi web **SandiWiFi**.
