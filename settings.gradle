package com.bro.wifisaver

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
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import android.view.View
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
    val hidden: Boolean,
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
            Toast.makeText(this, "Data berhasil diekspor (${getAllSavedRecords().size} jaringan)", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal mengekspor data: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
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

        val manualHiddenBtn = createStyledButton("+ Tambah WiFi Manual (Tersembunyi)", Color.WHITE, tealPrimary, outlined = true).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 16
            }
        }

        statusText = TextView(this).apply {
            text = "Tekan Scan WiFi atau tambah jaringan tersembunyi secara manual"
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
        root.addView(manualHiddenBtn)
        root.addView(statusText)
        root.addView(listView)
        setContentView(root)

        scanBtn.setOnClickListener { startWifiScan() }
        savedBtn.setOnClickListener { showSavedOnly() }
        exportBtn.setOnClickListener { showExportDialog() }
        manualHiddenBtn.setOnClickListener { openManualHiddenDialog() }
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
            if (saved) "Tersimpan • $ssid ($sec)" else "$ssid ($sec)"
        }

        listView.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        statusText.text = "Ditemukan ${displayedSsids.size} jaringan di sekitar"
    }

    private fun showSavedOnly() {
        val records = getAllSavedRecords()
        displayedSsids.clear()
        records.forEach {
            displayedSsids.add(it.ssid)
            securityBySsid[it.ssid] = it.security
        }

        val labels = records.map { rec ->
            val hiddenTag = if (rec.hidden) " • Tersembunyi" else ""
            "${rec.ssid} • ${rec.security}$hiddenTag • ${rec.connectCount}x terhubung"
        }
        listView.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        statusText.text = if (records.isEmpty()) {
            "Belum ada WiFi tersimpan. Tekan Scan WiFi atau tambah manual."
        } else {
            "${records.size} jaringan tersimpan terenkripsi"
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
                hidden = obj.optBoolean("hidden", false),
                lastConnectedAt = obj.optString("lastConnectedAt", ""),
                connectCount = obj.optInt("connectCount", 1)
            )
        } catch (_: Exception) {
            // Kompatibel jika sebelumnya tersimpan sebagai teks biasa
            SavedWifiRecord(ssid, raw, "WPA2", false, nowIso(), 1)
        }
    }

    private fun saveRecordAfterSuccess(ssid: String, password: String, security: String, hidden: Boolean) {
        val existing = loadSavedRecord(ssid)
        val count = (existing?.connectCount ?: 0) + 1
        val obj = JSONObject().apply {
            put("password", password)
            put("security", security)
            put("hidden", hidden)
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
            val hiddenLabel = if (saved.hidden) " • Tersembunyi" else ""
            val infoView = TextView(this).apply {
                text = if (saved.security == "OPEN") {
                    "Jaringan terbuka (tanpa kata sandi)$hiddenLabel • Terhubung ${saved.connectCount}x"
                } else {
                    "Sandi tersimpan: •••••••••••• (${saved.security}$hiddenLabel)"
                }
                textSize = 14f
            }
            container.addView(infoView)

            if (saved.security != "OPEN") {
                val showPassCheck = CheckBox(this).apply {
                    text = "Tampilkan kata sandi"
                    setOnCheckedChangeListener { _, checked ->
                        infoView.text = if (checked) {
                            "Sandi tersimpan: ${saved.password} (${saved.security}$hiddenLabel)"
                        } else {
                            "Sandi tersimpan: •••••••••••• (${saved.security}$hiddenLabel)"
                        }
                    }
                }
                container.addView(showPassCheck)
            }

            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setView(container)
                .setPositiveButton("Hubungkan") { _, _ ->
                    connectAndSaveOnSuccess(ssid, saved.password, saved.security, saved.hidden)
                }
                .setNeutralButton("Hapus") { _, _ ->
                    prefs.edit().remove(ssid).apply()
                    Toast.makeText(this, "$ssid dihapus dari brankas", Toast.LENGTH_SHORT).show()
                    showSavedOnly()
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }

        if (security == "OPEN") {
            AlertDialog.Builder(this)
                .setTitle("Hubungkan ke $ssid")
                .setMessage("Jaringan ini tidak menggunakan kata sandi. Android akan menampilkan dialog konfirmasi resmi.")
                .setPositiveButton("Hubungkan") { _, _ ->
                    connectAndSaveOnSuccess(ssid, "", "OPEN", false)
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
            .setTitle("Hubungkan ke $ssid ($security)")
            .setMessage("Password hanya akan disimpan terenkripsi setelah koneksi berhasil.")
            .setView(container)
            .setPositiveButton("Hubungkan") { _, _ ->
                val pass = input.text.toString()
                if (pass.length < 8 && security != "WEP") {
                    Toast.makeText(this, "Password WPA/WPA2/WPA3 minimal 8 karakter", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                connectAndSaveOnSuccess(ssid, pass, security, false)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun openManualHiddenDialog() {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(60, 24, 60, 12)
        }

        val ssidInput = EditText(this).apply {
            hint = "Nama WiFi / SSID (huruf besar/kecil sesuai)"
            inputType = InputType.TYPE_CLASS_TEXT
        }

        val secOptions = arrayOf("WPA2", "WPA3", "OPEN")
        val secLabels = arrayOf("WPA2 (Umum)", "WPA3", "Terbuka (Tanpa Sandi)")
        val secSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, secLabels)
        }

        val passInput = EditText(this).apply {
            hint = "Password WiFi"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }

        val showPassCheck = CheckBox(this).apply {
            text = "Tampilkan password"
            setOnCheckedChangeListener { _, checked ->
                passInput.inputType = if (checked) {
                    InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                } else {
                    InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                }
                passInput.setSelection(passInput.text.length)
            }
        }

        val hiddenCheck = CheckBox(this).apply {
            text = "Jaringan tersembunyi (Hidden SSID)"
            isChecked = true
        }

        secSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                val isOpen = secOptions[position] == "OPEN"
                passInput.visibility = if (isOpen) View.GONE else View.VISIBLE
                showPassCheck.visibility = if (isOpen) View.GONE else View.VISIBLE
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        container.addView(ssidInput)
        container.addView(secSpinner)
        container.addView(passInput)
        container.addView(showPassCheck)
        container.addView(hiddenCheck)

        AlertDialog.Builder(this)
            .setTitle("Tambah WiFi Manual")
            .setMessage("Cocok untuk jaringan yang SSID-nya disembunyikan. Sandi disimpan terenkripsi hanya setelah sukses terhubung.")
            .setView(container)
            .setPositiveButton("Hubungkan") { _, _ ->
                val ssid = ssidInput.text.toString().trim()
                val idx = secSpinner.selectedItemPosition.coerceIn(0, secOptions.lastIndex)
                val security = secOptions[idx]
                val pass = if (security == "OPEN") "" else passInput.text.toString()
                val isHidden = hiddenCheck.isChecked

                val ssidBytes = ssid.toByteArray(Charsets.UTF_8).size
                if (ssidBytes !in 1..32) {
                    Toast.makeText(this, "Nama WiFi (SSID) harus 1–32 byte", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                if (security != "OPEN" && pass.length !in 8..63) {
                    Toast.makeText(this, "Password WPA2/WPA3 harus 8–63 karakter", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                connectAndSaveOnSuccess(ssid, pass, security, isHidden)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun connectAndSaveOnSuccess(
        ssid: String,
        password: String,
        security: String,
        hidden: Boolean
    ) {
        if (!wifiManager.isWifiEnabled) {
            Toast.makeText(this, "Nyalakan WiFi terlebih dahulu", Toast.LENGTH_LONG).show()
            try {
                startActivity(Intent(Settings.ACTION_WIFI_SETTINGS))
            } catch (_: Exception) {
            }
            return
        }

        val ssidBytes = ssid.toByteArray(Charsets.UTF_8).size
        if (ssidBytes !in 1..32) {
            Toast.makeText(this, "Nama WiFi (SSID) tidak valid (1–32 byte)", Toast.LENGTH_LONG).show()
            return
        }
        if (security != "OPEN" && password.length !in 8..63 && security != "WEP") {
            Toast.makeText(this, "Password WPA2/WPA3 harus 8–63 karakter", Toast.LENGTH_LONG).show()
            return
        }

        // Lepaskan callback sebelumnya agar tidak menumpuk di sistem
        activeCallback?.let { prev ->
            runCatching { connectivityManager.unregisterNetworkCallback(prev) }
            activeCallback = null
        }

        val specifier = try {
            val specBuilder = WifiNetworkSpecifier.Builder()
                .setSsid(ssid)
            if (hidden) {
                specBuilder.setIsHiddenSsid(true)
            }
            when (security) {
                "OPEN" -> { /* tanpa passphrase */ }
                "WPA3" -> specBuilder.setWpa3Passphrase(password)
                else -> specBuilder.setWpa2Passphrase(password)
            }
            specBuilder.build()
        } catch (e: Exception) {
            statusText.text = "Format WiFi tidak didukung sistem"
            Toast.makeText(
                this,
                "Gagal membuat permintaan WiFi: ${e.localizedMessage ?: e.javaClass.simpleName}",
                Toast.LENGTH_LONG
            ).show()
            return
        }

        // Wajib removeCapability(NET_CAPABILITY_INTERNET) agar Android 10–14 cocok dengan WifiNetworkSpecifier
        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .setNetworkSpecifier(specifier)
            .build()

        statusText.text = if (hidden) {
            "Mencari & menghubungkan ke jaringan tersembunyi $ssid..."
        } else {
            "Menunggu konfirmasi sistem untuk $ssid..."
        }

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread {
                    try {
                        // PENTING: password HANYA disimpan setelah koneksi benar-benar sukses!
                        saveRecordAfterSuccess(ssid, password, security, hidden)
                        statusText.text = "Terhubung & tersimpan terenkripsi: $ssid"
                        Toast.makeText(
                            this@MainActivity,
                            "Sukses terhubung ke $ssid. Password disimpan terenkripsi.",
                            Toast.LENGTH_LONG
                        ).show()
                    } catch (e: Exception) {
                        statusText.text = "Terhubung ke $ssid (gagal enkripsi lokal)"
                        Toast.makeText(
                            this@MainActivity,
                            "Terhubung, tetapi gagal menyimpan: ${e.localizedMessage}",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }

            override fun onUnavailable() {
                runOnUiThread {
                    statusText.text = "Gagal terhubung ke $ssid"
                    Toast.makeText(
                        this@MainActivity,
                        "Gagal, waktu habis, atau dibatalkan. Pastikan SSID (huruf besar/kecil) & sandi benar.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }

        try {
            activeCallback = callback
            connectivityManager.requestNetwork(request, callback, 30_000)
        } catch (e: SecurityException) {
            activeCallback = null
            statusText.text = "Izin CHANGE_NETWORK_STATE diperlukan"
            AlertDialog.Builder(this)
                .setTitle("Izin Koneksi Ditolak")
                .setMessage("Sistem menolak permintaan koneksi (${e.localizedMessage}). Pastikan izin CHANGE_NETWORK_STATE ada di AndroidManifest.xml lalu install ulang APK.")
                .setPositiveButton("Buka Pengaturan WiFi") { _, _ ->
                    runCatching { startActivity(Intent(Settings.ACTION_WIFI_SETTINGS)) }
                }
                .setNegativeButton("Tutup", null)
                .show()
        } catch (e: Exception) {
            activeCallback = null
            statusText.text = "Gagal memulai koneksi ke $ssid"
            Toast.makeText(
                this,
                "Tidak bisa menghubungi sistem WiFi: ${e.localizedMessage ?: e.javaClass.simpleName}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun showExportDialog() {
        val count = getAllSavedRecords().size
        if (count == 0) {
            Toast.makeText(this, "Belum ada WiFi tersimpan untuk diekspor", Toast.LENGTH_SHORT).show()
            return
        }
        val stamp = SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date())
        AlertDialog.Builder(this)
            .setTitle("Ekspor Data ($count jaringan)")
            .setMessage("Pilih format ekspor cadangan. Simpan file dengan aman.")
            .setPositiveButton("Ekspor JSON") { _, _ ->
                pendingExportFormat = "json"
                createDocumentLauncher.launch("sandiwifi-$stamp.json")
            }
            .setNeutralButton("Ekspor CSV") { _, _ ->
                pendingExportFormat = "csv"
                createDocumentLauncher.launch("sandiwifi-$stamp.csv")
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
                    put("hidden", rec.hidden)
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
        sb.appendLine("SSID,Password,Keamanan,Kategori,Terakhir Terhubung,Jumlah Koneksi,Tersembunyi")
        getAllSavedRecords().forEach { rec ->
            val safeSsid = csvEscape(rec.ssid)
            val safePass = csvEscape(rec.password)
            val hidLabel = if (rec.hidden) "Ya" else "Tidak"
            sb.appendLine("$safeSsid,$safePass,${rec.security},Lainnya,${rec.lastConnectedAt},${rec.connectCount},$hidLabel")
        }
        return sb.toString()
    }

    private fun csvEscape(value: String): String {
        val safe = if (value.isNotEmpty() && value[0] in listOf('=', '+', '-', '@')) "'$value" else value
        return if (safe.contains(",") || safe.contains("\"") || safe.contains("\n")) {
            "\"${safe.replace("\"", "\"\"")}\""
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
