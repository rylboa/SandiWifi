export interface AndroidProjectFile {
  path: string;
  label: string;
  language: string;
  description: string;
  content: string;
}

const SETTINGS_GRADLE = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "WifiSandiSaver"
include ":app"
`;

const ROOT_BUILD_GRADLE = `plugins {
    id "com.android.application" version "8.5.2" apply false
    id "org.jetbrains.kotlin.android" version "2.0.20" apply false
}
`;

const GRADLE_PROPERTIES = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
`;

const APP_BUILD_GRADLE = `plugins {
    id "com.android.application"
    id "org.jetbrains.kotlin.android"
}

android {
    namespace "com.bro.wifisaver"
    compileSdk 34

    defaultConfig {
        applicationId "com.bro.wifisaver"
        minSdk 29
        targetSdk 34
        versionCode 1
        versionName "1.1"
    }

    buildTypes {
        release {
            minifyEnabled false
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation "androidx.core:core-ktx:1.13.1"
    implementation "androidx.appcompat:appcompat:1.7.0"
    implementation "androidx.activity:activity-ktx:1.9.2"
    implementation "androidx.security:security-crypto:1.1.0-alpha06"
}
`;

const ANDROID_MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.NEARBY_WIFI_DEVICES" />

    <application
        android:label="WiFi Sandi Saver"
        android:allowBackup="false"
        android:theme="@style/Theme.AppCompat.Light.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

const MAIN_ACTIVITY_KT = `package com.bro.wifisaver

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class SavedWifiRecord(
    val ssid: String,
    val password: String,
    val security: String,
    val lastConnectedAt: String,
    val connectCount: Int
)

class MainActivity : AppCompatActivity() {

    private lateinit var wifiManager: WifiManager
    private lateinit var connectivityManager: ConnectivityManager
    private lateinit var listView: ListView
    private lateinit var statusText: TextView

    private val displayedSsids = mutableListOf<String>()
    private val securityBySsid = mutableMapOf<String, String>()
    private var activeCallback: ConnectivityManager.NetworkCallback? = null
    private var pendingExportFormat: String = "json"
    private var receiverRegistered = false

    private val prefs by lazy {
        val masterKey = MasterKey.Builder(this)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            this,
            "wifi_sandi_saver_vault",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    private val createDocumentLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("*/*")
    ) { uri ->
        if (uri == null) return@registerForActivityResult
        try {
            val content = if (pendingExportFormat == "csv") buildCsvExport() else buildJsonExport()
            contentResolver.openOutputStream(uri)?.use { stream ->
                stream.write(content.toByteArray(Charsets.UTF_8))
            }
            Toast.makeText(this, "Data berhasil diekspor (\${getAllSavedRecords().size} jaringan)", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal mengekspor data: \${e.localizedMessage}", Toast.LENGTH_LONG).show()
        }
    }

    private val scanReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            refreshNetworkList()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        connectivityManager = getSystemService(ConnectivityManager::class.java)

        val tealPrimary = Color.parseColor("#0F766E")
        val surfaceBg = Color.parseColor("#F3F5F8")
        val darkInk = Color.parseColor("#0F172A")
        val mutedInk = Color.parseColor("#526071")

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(surfaceBg)
            setPadding(40, 56, 40, 32)
        }

        val title = TextView(this).apply {
            text = "WiFi Sandi Saver"
            textSize = 24f
            setTextColor(darkInk)
            paint.isFakeBoldText = true
        }

        val subtitle = TextView(this).apply {
            text = "Enkripsi lokal AES-256-GCM • Simpan hanya setelah koneksi sukses"
            textSize = 12f
            setTextColor(mutedInk)
            setPadding(0, 6, 0, 24)
        }

        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }

        val scanBtn = createStyledButton("Scan WiFi", tealPrimary, Color.WHITE).apply {
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.3f).apply {
                marginEnd = 16
            }
        }

        val savedBtn = createStyledButton("Tersimpan", Color.WHITE, darkInk, outlined = true).apply {
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = 16
            }
        }

        val exportBtn = createStyledButton("Ekspor", Color.WHITE, darkInk, outlined = true).apply {
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 0.9f)
        }

        actionRow.addView(scanBtn)
        actionRow.addView(savedBtn)
        actionRow.addView(exportBtn)

        statusText = TextView(this).apply {
            text = "Tekan Scan WiFi untuk memindai jaringan di sekitar"
            textSize = 13f
            setTextColor(mutedInk)
            setPadding(0, 24, 0, 12)
        }

        listView = ListView(this).apply {
            dividerHeight = 2
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        root.addView(title)
        root.addView(subtitle)
        root.addView(actionRow)
        root.addView(statusText)
        root.addView(listView)
        setContentView(root)

        scanBtn.setOnClickListener { startWifiScan() }
        savedBtn.setOnClickListener { showSavedOnly() }
        exportBtn.setOnClickListener { showExportDialog() }
        listView.setOnItemClickListener { _, _, position, _ ->
            if (position in displayedSsids.indices) {
                openWifiDialog(displayedSsids[position])
            }
        }

        // Android 14 (targetSdk 34) mewajibkan flag RECEIVER_EXPORTED / RECEIVER_NOT_EXPORTED
        ContextCompat.registerReceiver(
            this,
            scanReceiver,
            IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION),
            ContextCompat.RECEIVER_EXPORTED
        )
        receiverRegistered = true

        showSavedOnly()
    }

    private fun createStyledButton(
        label: String,
        bgColor: Int,
        textColor: Int,
        outlined: Boolean = false
    ): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            textSize = 13f
            setTextColor(textColor)
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 24f
                setColor(bgColor)
                if (outlined) {
                    setStroke(2, Color.parseColor("#CBD5E1"))
                }
            }
            setPadding(24, 24, 24, 24)
        }
    }

    private fun requiredPermissions(): Array<String> {
        val perms = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) {
            perms.add(Manifest.permission.NEARBY_WIFI_DEVICES)
        }
        return perms.toTypedArray()
    }

    private fun hasAllPermissions(): Boolean {
        return requiredPermissions().all {
            ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED
        }
    }

    private fun isLocationEnabled(): Boolean {
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            lm.isLocationEnabled
        } else {
            @Suppress("DEPRECATION")
            lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
        }
    }

    private fun startWifiScan() {
        if (!hasAllPermissions()) {
            ActivityCompat.requestPermissions(this, requiredPermissions(), REQ_WIFI_PERMS)
            return
        }
        if (!wifiManager.isWifiEnabled) {
            Toast.makeText(this, "Nyalakan WiFi terlebih dahulu", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_WIFI_SETTINGS))
            return
        }
        if (!isLocationEnabled()) {
            AlertDialog.Builder(this)
                .setTitle("Aktifkan Lokasi (GPS)")
                .setMessage("Android mewajibkan layanan Lokasi aktif agar daftar WiFi di sekitar dapat terbaca.")
                .setPositiveButton("Buka Pengaturan") { _, _ ->
                    startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                }
                .setNegativeButton("Batal", null)
                .show()
            return
        }

        statusText.text = "Memindai WiFi di sekitar..."
        @Suppress("DEPRECATION")
        val started = wifiManager.startScan()
        if (!started) {
            Toast.makeText(this, "Scan dibatasi sistem, menampilkan hasil terakhir", Toast.LENGTH_SHORT).show()
            refreshNetworkList()
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_WIFI_PERMS) {
            if (grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }) {
                startWifiScan()
            } else {
                Toast.makeText(this, "Izin lokasi & perangkat terdekat diperlukan untuk scan WiFi", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun detectSecurity(result: ScanResult): String {
        val caps = result.capabilities.uppercase(Locale.ROOT)
        return when {
            caps.contains("SAE") -> "WPA3"
            caps.contains("WPA2") -> "WPA2"
            caps.contains("WPA") -> "WPA"
            caps.contains("WEP") -> "WEP"
            else -> "OPEN"
        }
    }

    @Suppress("MissingPermission")
    private fun refreshNetworkList() {
        val results = try {
            wifiManager.scanResults
        } catch (_: SecurityException) {
            emptyList()
        }

        displayedSsids.clear()
        val seen = linkedSetOf<String>()

        results
            .sortedByDescending { it.level }
            .forEach { scan ->
                @Suppress("DEPRECATION")
                val ssid = scan.SSID.orEmpty()
                if (ssid.isNotBlank() && seen.add(ssid)) {
                    displayedSsids.add(ssid)
                    securityBySsid[ssid] = detectSecurity(scan)
                }
            }

        val labels = displayedSsids.map { ssid ->
            val sec = securityBySsid[ssid] ?: "WPA2"
            val saved = loadSavedRecord(ssid) != null
            if (saved) "Tersimpan • \$ssid (\$sec)" else "\$ssid (\$sec)"
        }

        listView.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        statusText.text = "Ditemukan \${displayedSsids.size} jaringan di sekitar"
    }

    private fun showSavedOnly() {
        val records = getAllSavedRecords()
        displayedSsids.clear()
        records.forEach {
            displayedSsids.add(it.ssid)
            securityBySsid[it.ssid] = it.security
        }

        val labels = records.map { rec ->
            "\${rec.ssid} • \${rec.security} • \${rec.connectCount}x terhubung"
        }
        listView.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        statusText.text = if (records.isEmpty()) {
            "Belum ada WiFi tersimpan. Tekan Scan WiFi untuk mulai."
        } else {
            "\${records.size} jaringan tersimpan terenkripsi"
        }
    }

    private fun loadSavedRecord(ssid: String): SavedWifiRecord? {
        val raw = prefs.getString(ssid, null) ?: return null
        return try {
            val obj = JSONObject(raw)
            SavedWifiRecord(
                ssid = ssid,
                password = obj.optString("password", ""),
                security = obj.optString("security", "WPA2"),
                lastConnectedAt = obj.optString("lastConnectedAt", ""),
                connectCount = obj.optInt("connectCount", 1)
            )
        } catch (_: Exception) {
            // Kompatibel jika sebelumnya tersimpan sebagai teks biasa
            SavedWifiRecord(ssid, raw, "WPA2", nowIso(), 1)
        }
    }

    private fun saveRecordAfterSuccess(ssid: String, password: String, security: String) {
        val existing = loadSavedRecord(ssid)
        val count = (existing?.connectCount ?: 0) + 1
        val obj = JSONObject().apply {
            put("password", password)
            put("security", security)
            put("lastConnectedAt", nowIso())
            put("connectCount", count)
        }
        prefs.edit().putString(ssid, obj.toString()).apply()
    }

    private fun getAllSavedRecords(): List<SavedWifiRecord> {
        return prefs.all.keys
            .mapNotNull { loadSavedRecord(it) }
            .sortedByDescending { it.lastConnectedAt }
    }

    private fun openWifiDialog(ssid: String) {
        val saved = loadSavedRecord(ssid)
        val security = saved?.security ?: securityBySsid[ssid] ?: "WPA2"

        if (saved != null) {
            val container = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(60, 24, 60, 12)
            }
            val infoView = TextView(this).apply {
                text = if (saved.security == "OPEN") {
                    "Jaringan terbuka (tanpa kata sandi) • Terhubung \${saved.connectCount}x"
                } else {
                    "Sandi tersimpan: •••••••••••• (\${saved.security})"
                }
                textSize = 14f
            }
            container.addView(infoView)

            if (saved.security != "OPEN") {
                val showPassCheck = CheckBox(this).apply {
                    text = "Tampilkan kata sandi"
                    setOnCheckedChangeListener { _, checked ->
                        infoView.text = if (checked) {
                            "Sandi tersimpan: \${saved.password} (\${saved.security})"
                        } else {
                            "Sandi tersimpan: •••••••••••• (\${saved.security})"
                        }
                    }
                }
                container.addView(showPassCheck)
            }

            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setView(container)
                .setPositiveButton("Hubungkan") { _, _ ->
                    connectAndSaveOnSuccess(ssid, saved.password, saved.security)
                }
                .setNeutralButton("Hapus") { _, _ ->
                    prefs.edit().remove(ssid).apply()
                    Toast.makeText(this, "\$ssid dihapus dari brankas", Toast.LENGTH_SHORT).show()
                    showSavedOnly()
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }

        if (security == "OPEN") {
            AlertDialog.Builder(this)
                .setTitle("Hubungkan ke \$ssid")
                .setMessage("Jaringan ini tidak menggunakan kata sandi. Android akan menampilkan dialog konfirmasi resmi.")
                .setPositiveButton("Hubungkan") { _, _ ->
                    connectAndSaveOnSuccess(ssid, "", "OPEN")
                }
                .setNegativeButton("Batal", null)
                .show()
            return
        }

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(60, 24, 60, 12)
        }
        val input = EditText(this).apply {
            hint = "Masukkan password WiFi"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val toggle = CheckBox(this).apply {
            text = "Tampilkan password"
            setOnCheckedChangeListener { _, checked ->
                input.inputType = if (checked) {
                    InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                } else {
                    InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                }
                input.setSelection(input.text.length)
            }
        }
        container.addView(input)
        container.addView(toggle)

        AlertDialog.Builder(this)
            .setTitle("Hubungkan ke \$ssid (\$security)")
            .setMessage("Password hanya akan disimpan terenkripsi setelah koneksi berhasil.")
            .setView(container)
            .setPositiveButton("Hubungkan") { _, _ ->
                val pass = input.text.toString()
                if (pass.length < 8 && security != "WEP") {
                    Toast.makeText(this, "Password WPA/WPA2/WPA3 minimal 8 karakter", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                connectAndSaveOnSuccess(ssid, pass, security)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun connectAndSaveOnSuccess(ssid: String, password: String, security: String) {
        // Lepaskan callback sebelumnya agar tidak menumpuk di sistem
        activeCallback?.let { prev ->
            try {
                connectivityManager.unregisterNetworkCallback(prev)
            } catch (_: Exception) {
            }
        }

        val specBuilder = WifiNetworkSpecifier.Builder().setSsid(ssid)
        when (security) {
            "OPEN" -> { /* tanpa passphrase */ }
            "WPA3" -> specBuilder.setWpa3Passphrase(password)
            else -> specBuilder.setWpa2Passphrase(password)
        }

        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .setNetworkSpecifier(specBuilder.build())
            .build()

        statusText.text = "Menunggu konfirmasi sistem untuk \$ssid..."

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                // PENTING: password HANYA disimpan setelah koneksi benar-benar sukses!
                saveRecordAfterSuccess(ssid, password, security)
                runOnUiThread {
                    statusText.text = "Terhubung & tersimpan terenkripsi: \$ssid"
                    Toast.makeText(
                        this@MainActivity,
                        "Sukses terhubung ke \$ssid. Password disimpan terenkripsi.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }

            override fun onUnavailable() {
                runOnUiThread {
                    statusText.text = "Gagal terhubung ke \$ssid"
                    Toast.makeText(
                        this@MainActivity,
                        "Gagal atau dibatalkan. Password tidak disimpan.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }

        activeCallback = callback
        connectivityManager.requestNetwork(request, callback)
    }

    private fun showExportDialog() {
        val count = getAllSavedRecords().size
        if (count == 0) {
            Toast.makeText(this, "Belum ada WiFi tersimpan untuk diekspor", Toast.LENGTH_SHORT).show()
            return
        }
        val stamp = SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date())
        AlertDialog.Builder(this)
            .setTitle("Ekspor Data (\$count jaringan)")
            .setMessage("Pilih format ekspor cadangan. Simpan file dengan aman.")
            .setPositiveButton("Ekspor JSON") { _, _ ->
                pendingExportFormat = "json"
                createDocumentLauncher.launch("sandiwifi-\$stamp.json")
            }
            .setNeutralButton("Ekspor CSV") { _, _ ->
                pendingExportFormat = "csv"
                createDocumentLauncher.launch("sandiwifi-\$stamp.csv")
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun buildJsonExport(): String {
        val arr = JSONArray()
        getAllSavedRecords().forEach { rec ->
            arr.put(
                JSONObject().apply {
                    put("ssid", rec.ssid)
                    put("password", rec.password)
                    put("security", rec.security)
                    put("category", "Lainnya")
                    put("lastConnectedAt", rec.lastConnectedAt)
                    put("connectCount", rec.connectCount)
                    put("loginSuccessVerified", true)
                }
            )
        }
        return JSONObject().apply {
            put("app", "SandiWiFi")
            put("exportedAt", nowIso())
            put("total", arr.length())
            put("entries", arr)
        }.toString(2)
    }

    private fun buildCsvExport(): String {
        val sb = StringBuilder()
        sb.appendLine("SSID,Password,Keamanan,Kategori,Terakhir Terhubung,Jumlah Koneksi")
        getAllSavedRecords().forEach { rec ->
            val safeSsid = csvEscape(rec.ssid)
            val safePass = csvEscape(rec.password)
            sb.appendLine("\$safeSsid,\$safePass,\${rec.security},Lainnya,\${rec.lastConnectedAt},\${rec.connectCount}")
        }
        return sb.toString()
    }

    private fun csvEscape(value: String): String {
        val safe = if (value.isNotEmpty() && value[0] in listOf('=', '+', '-', '@')) "'\$value" else value
        return if (safe.contains(",") || safe.contains("\\"") || safe.contains("\\n")) {
            "\\"\${safe.replace("\\"", "\\"\\"")}\\""
        } else safe
    }

    private fun nowIso(): String {
        return SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).format(Date())
    }

    override fun onDestroy() {
        if (receiverRegistered) {
            try {
                unregisterReceiver(scanReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
        activeCallback?.let {
            try {
                connectivityManager.unregisterNetworkCallback(it)
            } catch (_: Exception) {
            }
        }
        super.onDestroy()
    }

    companion object {
        private const val REQ_WIFI_PERMS = 1001
    }
}
`;

const GITHUB_WORKFLOW_YML = `name: Build APK
on: [push, workflow_dispatch]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      - name: Setup Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.7

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: wifi-sandi-saver-apk
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`;

const README_MD = `# WiFi Sandi Saver (Android Kotlin)

Aplikasi Android native untuk memindai Wi-Fi di sekitar, menyambung lewat dialog konfirmasi resmi Android, menyimpan password terenkripsi (**AES-256-GCM** lewat \`EncryptedSharedPreferences\`) **hanya setelah koneksi berhasil**, serta mengekspor cadangan **JSON / CSV** yang kompatibel dengan aplikasi web **SandiWiFi**.

## Cara Build APK Otomatis di GitHub Actions

1. Buat repository baru di GitHub (mis. \`wifi-sandi-saver\`).
2. Ekstrak seluruh isi file ZIP ini lalu upload / push ke branch \`main\`.
3. Buka tab **Actions** → tunggu workflow **Build APK** selesai (ikon centang hijau).
4. Klik workflow tersebut → unduh \`wifi-sandi-saver-apk\` di bagian **Artifacts** → ekstrak \`app-debug.apk\` → install di HP Android Anda.

## Perbaikan Penting di Versi Ini

- \`gradle.properties\` ditambahkan (\`android.useAndroidX=true\`) agar build Gradle tidak gagal.
- \`ContextCompat.registerReceiver(..., RECEIVER_EXPORTED)\` agar tidak crash \`SecurityException\` di Android 14+.
- Password **hanya disimpan di callback \`onAvailable()\`** setelah benar-benar berhasil terhubung.
- Dukungan **WPA3**, **WPA2**, dan jaringan **Terbuka (OPEN)** + cek layanan Lokasi/GPS.
- Password disembunyikan secara default dengan tombol **Tampilkan kata sandi**.
- Fitur **Ekspor JSON / CSV** langsung kompatibel untuk diimpor ke aplikasi web **SandiWiFi**.
`;

export const ANDROID_PROJECT_FILES: AndroidProjectFile[] = [
  {
    path: 'settings.gradle',
    label: 'settings.gradle',
    language: 'gradle',
    description: 'Konfigurasi repositori Google & Maven Central',
    content: SETTINGS_GRADLE,
  },
  {
    path: 'build.gradle',
    label: 'build.gradle',
    language: 'gradle',
    description: 'Versi Android Gradle Plugin 8.5.2 & Kotlin 2.0.20',
    content: ROOT_BUILD_GRADLE,
  },
  {
    path: 'gradle.properties',
    label: 'gradle.properties',
    language: 'properties',
    description: 'Wajib ditambahkan agar AndroidX aktif saat build',
    content: GRADLE_PROPERTIES,
  },
  {
    path: 'app/build.gradle',
    label: 'app/build.gradle',
    language: 'gradle',
    description: 'Konfigurasi SDK 29–34, JDK 17, dan dependensi security-crypto',
    content: APP_BUILD_GRADLE,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    label: 'AndroidManifest.xml',
    language: 'xml',
    description: 'Izin scan Wi-Fi, lokasi, & perangkat terdekat Android 13+',
    content: ANDROID_MANIFEST,
  },
  {
    path: 'app/src/main/java/com/bro/wifisaver/MainActivity.kt',
    label: 'MainActivity.kt',
    language: 'kotlin',
    description: 'Scan Wi-Fi, simpan setelah sukses (onAvailable), mask sandi, & ekspor JSON/CSV',
    content: MAIN_ACTIVITY_KT,
  },
  {
    path: '.github/workflows/build.yml',
    label: 'build.yml',
    language: 'yaml',
    description: 'Workflow GitHub Actions otomatis membuat file APK',
    content: GITHUB_WORKFLOW_YML,
  },
  {
    path: 'README.md',
    label: 'README.md',
    language: 'markdown',
    description: 'Panduan ringkas upload ke GitHub dan unduh APK',
    content: README_MD,
  },
];
