package com.bro.wifisaver

import android.Manifest
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.MacAddress
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.FileProvider
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class MainActivity : AppCompatActivity() {

    private lateinit var wifi: WifiManager
    private lateinit var scanList: ListView
    private lateinit var savedList: ListView
    private val results = mutableListOf<ScanResult>()
    private val savedSsids = mutableListOf<String>()
    private var callback: ConnectivityManager.NetworkCallback? = null

    private val prefs by lazy { encryptedPrefs("wifi_saver") }
    private val metaPrefs by lazy { encryptedPrefs("wifi_meta") }

    private fun encryptedPrefs(name: String) =
        EncryptedSharedPreferences.create(
            this,
            name,
            MasterKey.Builder(this)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build(),
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )

    // Cadangkan: pengguna memilih lokasi file sendiri
    private val exportLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri -> if (uri != null) exportBackup(uri) }

    // Pulihkan: pengguna memilih file cadangan
    private val importLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> if (uri != null) importBackup(uri) }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            try {
                results.clear()
                @Suppress("DEPRECATION")
                wifi.scanResults
                    .filter { !it.SSID.isNullOrBlank() }
                    .groupBy { it.SSID.trim('"') }
                    .map { (_, list) -> list.maxByOrNull { it.level }!! }
                    .sortedByDescending { it.level }
                    .forEach { results.add(it) }
                refreshScanList()
                Toast.makeText(context, "Ditemukan ${results.size} WiFi", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(context, "Gagal membaca scan: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        val title = TextView(this).apply {
            text = "WiFi Sandi Saver"
            textSize = 24f
        }
        val scanBtn = Button(this).apply { text = "Scan WiFi di Sekitar" }
        val hiddenBtn = Button(this).apply { text = "+ Tambah WiFi Tersembunyi" }

        val backupRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }
        val exportBtn = Button(this).apply { text = "💾 Cadangkan" }
        val importBtn = Button(this).apply { text = "📂 Pulihkan" }
        backupRow.addView(
            exportBtn,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        backupRow.addView(
            importBtn,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )

        val scanLabel = TextView(this).apply {
            text = "Hasil Scan"
            textSize = 18f
            setPadding(0, 30, 0, 10)
        }
        scanList = ListView(this)
        val savedLabel = TextView(this).apply {
            text = "WiFi Tersimpan (sukses terhubung)"
            textSize = 18f
            setPadding(0, 30, 0, 10)
        }
        savedList = ListView(this)

        root.addView(title)
        root.addView(scanBtn)
        root.addView(hiddenBtn)
        root.addView(backupRow)
        root.addView(scanLabel)
        root.addView(
            scanList,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        )
        root.addView(savedLabel)
        root.addView(
            savedList,
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        )
        setContentView(root)

        scanBtn.setOnClickListener { scan() }
        hiddenBtn.setOnClickListener { addHiddenWifi() }
        exportBtn.setOnClickListener {
            if (prefs.all.isEmpty()) {
                Toast.makeText(this, "Belum ada yang bisa dicadangkan", Toast.LENGTH_SHORT).show()
            } else {
                exportLauncher.launch("wifi-saver-cadangan.json")
            }
        }
        importBtn.setOnClickListener {
            importLauncher.launch(arrayOf("application/json", "*/*"))
        }

        scanList.setOnItemClickListener { _, _, position, _ ->
            if (position in results.indices) {
                val r = results[position]
                openWifi(r.SSID.trim('"'), r)
            }
        }
        savedList.setOnItemClickListener { _, _, position, _ ->
            if (position in savedSsids.indices) {
                val ssid = savedSsids[position]
                val r = results.firstOrNull { it.SSID.trim('"') == ssid }
                openWifi(ssid, r)
            }
        }

        val filter = IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(receiver, filter, RECEIVER_EXPORTED)
        } else {
            registerReceiver(receiver, filter)
        }
        refreshSavedList()
    }

    private fun refreshScanList() {
        scanList.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_list_item_1,
            results.map { r ->
                val ssid = r.SSID.trim('"')
                val band = if (r.frequency > 4000) "5GHz" else "2.4GHz"
                val lock = if (prefs.contains(ssid)) "🔐" else "📶"
                "$lock $ssid  ($band, ${r.level} dBm)"
            }
        )
    }

    private fun refreshSavedList() {
        savedSsids.clear()
        savedSsids.addAll(prefs.all.keys.sorted())
        savedList.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_list_item_1,
            if (savedSsids.isEmpty()) listOf("Belum ada WiFi tersimpan")
            else savedSsids.map { ssid ->
                if (metaPrefs.getBoolean(ssid, false)) "🙈 $ssid (tersembunyi)"
                else "✅ $ssid"
            }
        )
    }

    private fun scan() {
        try {
            val permission = if (Build.VERSION.SDK_INT >= 33) {
                Manifest.permission.NEARBY_WIFI_DEVICES
            } else {
                Manifest.permission.ACCESS_FINE_LOCATION
            }
            if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, arrayOf(permission), 1)
                return
            }
            if (!wifi.isWifiEnabled) {
                Toast.makeText(this, "Nyalakan WiFi dulu bro", Toast.LENGTH_LONG).show()
                return
            }
            @Suppress("DEPRECATION")
            if (wifi.startScan()) {
                Toast.makeText(this, "Memindai...", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(
                    this,
                    "Scan ditolak sistem, tunggu sebentar. Pastikan Lokasi/GPS menyala",
                    Toast.LENGTH_LONG
                ).show()
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Error scan: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 1 && grantResults.isNotEmpty() &&
            grantResults[0] == PackageManager.PERMISSION_GRANTED
        ) scan()
    }

    private fun addHiddenWifi() {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(50, 20, 50, 0)
        }
        val ssidInput = EditText(this).apply { hint = "Nama SSID tersembunyi" }
        val passInput = EditText(this).apply { hint = "Password WiFi" }
        layout.addView(ssidInput)
        layout.addView(passInput)

        AlertDialog.Builder(this)
            .setTitle("WiFi Tersembunyi")
            .setView(layout)
            .setPositiveButton("Hubungkan") { _, _ ->
                val ssid = ssidInput.text.toString().trim()
                if (ssid.isEmpty()) {
                    Toast.makeText(this, "SSID tidak boleh kosong", Toast.LENGTH_SHORT).show()
                } else {
                    connect(ssid, passInput.text.toString(), null, hidden = true)
                }
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun openWifi(ssid: String, result: ScanResult?) {
        val hidden = metaPrefs.getBoolean(ssid, false) || result == null
        val saved = prefs.getString(ssid, null)
        if (saved != null) {
            val options = arrayOf(
                "🔌 Hubungkan",
                "📋 Salin Password",
                "📷 Tampilkan QR Code",
                "📤 Bagikan QR Code",
                "🗑️ Hapus"
            )
            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setMessage("Password tersimpan: $saved")
                .setItems(options) { _, which ->
                    when (which) {
                        0 -> connect(ssid, saved, result, hidden)
                        1 -> copyPassword(saved)
                        2 -> showQr(ssid, saved, hidden)
                        3 -> shareQr(ssid, saved, hidden)
                        4 -> {
                            prefs.edit().remove(ssid).apply()
                            metaPrefs.edit().remove(ssid).apply()
                            refreshSavedList()
                            refreshScanList()
                        }
                    }
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }
        val input = EditText(this).apply {
            hint = "Password WiFi (kosongkan jika terbuka)"
        }
        AlertDialog.Builder(this)
            .setTitle("Hubungkan ke $ssid")
            .setView(input)
            .setPositiveButton("Hubungkan") { _, _ ->
                connect(ssid, input.text.toString(), result, hidden = false)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun copyPassword(password: String) {
        val clipboard = getSystemService(ClipboardManager::class.java)
        clipboard.setPrimaryClip(ClipData.newPlainText("password wifi", password))
        Toast.makeText(this, "📋 Password tersalin", Toast.LENGTH_SHORT).show()
    }

    // Format QR WiFi standar, bisa dipindai kamera HP lain
    private fun wifiQrText(ssid: String, password: String, hidden: Boolean): String {
        fun esc(s: String) = s.replace("\\", "\\\\")
            .replace(";", "\\;").replace(",", "\\,")
            .replace(":", "\\:").replace("\"", "\\\"")
        val type = if (password.isEmpty()) "nopass" else "WPA"
        val h = if (hidden) "H:true;" else ""
        return "WIFI:T:$type;S:${esc(ssid)};P:${esc(password)};$h;"
    }

    private fun makeQrBitmap(text: String, size: Int = 800): Bitmap {
        val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size)
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.RGB_565)
        for (x in 0 until size) {
            for (y in 0 until size) {
                bitmap.setPixel(x, y, if (matrix[x, y]) Color.BLACK else Color.WHITE)
            }
        }
        return bitmap
    }

    private fun showQr(ssid: String, password: String, hidden: Boolean) {
        try {
            val image = ImageView(this).apply {
                setImageBitmap(makeQrBitmap(wifiQrText(ssid, password, hidden)))
                setPadding(40, 40, 40, 40)
                adjustViewBounds = true
            }
            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setMessage("Pindai dengan kamera HP lain untuk langsung terhubung")
                .setView(image)
                .setPositiveButton("Bagikan") { _, _ -> shareQr(ssid, password, hidden) }
                .setNegativeButton("Tutup", null)
                .show()
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal membuat QR: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun shareQr(ssid: String, password: String, hidden: Boolean) {
        try {
            val dir = File(cacheDir, "qr").apply { mkdirs() }
            val file = File(dir, "wifi-qr.png")
            FileOutputStream(file).use { out ->
                makeQrBitmap(wifiQrText(ssid, password, hidden))
                    .compress(Bitmap.CompressFormat.PNG, 100, out)
            }
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_TEXT, "WiFi: $ssid")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(intent, "Bagikan QR WiFi"))
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal membagikan: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun exportBackup(uri: Uri) {
        try {
            val array = JSONArray()
            for ((ssid, value) in prefs.all) {
                array.put(
                    JSONObject()
                        .put("ssid", ssid)
                        .put("password", value.toString())
                        .put("hidden", metaPrefs.getBoolean(ssid, false))
                )
            }
            val root = JSONObject()
                .put("app", "WiFi Sandi Saver")
                .put("version", 1)
                .put("networks", array)
            contentResolver.openOutputStream(uri)?.use { out ->
                out.write(root.toString(2).toByteArray())
            }
            Toast.makeText(this, "💾 Cadangan tersimpan (${array.length()} WiFi)", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal mencadangkan: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun importBackup(uri: Uri) {
        try {
            val text = contentResolver.openInputStream(uri)
                ?.bufferedReader()?.readText()
                ?: throw Exception("File kosong")
            val array = JSONObject(text).getJSONArray("networks")
            var count = 0
            for (i in 0 until array.length()) {
                val item = array.getJSONObject(i)
                val ssid = item.getString("ssid")
                prefs.edit().putString(ssid, item.optString("password")).apply()
                metaPrefs.edit().putBoolean(ssid, item.optBoolean("hidden", false)).apply()
                count++
            }
            refreshSavedList()
            refreshScanList()
            Toast.makeText(this, "📂 $count WiFi berhasil dipulihkan", Toast.LENGTH_LONG).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Gagal memulihkan: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    private fun connect(
        ssid: String,
        password: String,
        result: ScanResult?,
        hidden: Boolean
    ) {
        try {
            if (password.isNotEmpty() && password.length < 8) {
                Toast.makeText(this, "Password WiFi minimal 8 karakter bro", Toast.LENGTH_LONG).show()
                return
            }

            val caps = result?.capabilities ?: ""
            val builder = WifiNetworkSpecifier.Builder()
                .setSsid(ssid)
                .setIsHiddenSsid(hidden)

            result?.BSSID?.let { bssid ->
                try { builder.setBssid(MacAddress.fromString(bssid)) } catch (_: Exception) {}
            }

            if (password.isNotEmpty()) {
                if (caps.contains("SAE") && !caps.contains("PSK")) {
                    builder.setWpa3Passphrase(password)
                } else {
                    builder.setWpa2Passphrase(password)
                }
            }

            val request = NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .setNetworkSpecifier(builder.build())
                .build()

            val cm = getSystemService(ConnectivityManager::class.java)
            callback?.let {
                try { cm.unregisterNetworkCallback(it) } catch (_: Exception) {}
            }

            val cb = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    runOnUiThread {
                        prefs.edit().putString(ssid, password).apply()
                        metaPrefs.edit().putBoolean(ssid, hidden).apply()
                        refreshSavedList()
                        refreshScanList()
                        Toast.makeText(
                            this@MainActivity,
                            "✅ Sukses terhubung ke $ssid\nSSID & password tersimpan",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }

                override fun onUnavailable() {
                    runOnUiThread {
                        Toast.makeText(
                            this@MainActivity,
                            "Gagal terhubung, tidak disimpan",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
            callback = cb

            Toast.makeText(this, "Tunggu dialog sistem, pilih jaringannya", Toast.LENGTH_LONG).show()
            cm.requestNetwork(request, cb, 30000)
        } catch (e: Exception) {
            Toast.makeText(this, "Error: ${e.javaClass.simpleName} - ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    override fun onDestroy() {
        try { unregisterReceiver(receiver) } catch (_: Exception) {}
        callback?.let {
            try {
                getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it)
            } catch (_: Exception) {}
        }
        super.onDestroy()
    }
}
