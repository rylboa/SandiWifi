package com.bro.wifisaver

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.MacAddress
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class MainActivity : AppCompatActivity() {

    private lateinit var wifi: WifiManager
    private lateinit var scanList: ListView
    private lateinit var savedList: ListView
    private val results = mutableListOf<ScanResult>()
    private val savedSsids = mutableListOf<String>()
    private var callback: ConnectivityManager.NetworkCallback? = null

    // SSID -> password
    private val prefs by lazy { encryptedPrefs("wifi_saver") }
    // SSID -> true kalau jaringan tersembunyi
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

    // Tambah manual jaringan yang SSID-nya disembunyikan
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
        // Kalau tidak ada di hasil scan tapi pernah ditandai tersembunyi,
        // atau memang tidak terbaca scan, anggap tersembunyi
        val hidden = metaPrefs.getBoolean(ssid, false) || result == null
        val saved = prefs.getString(ssid, null)
        if (saved != null) {
            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setMessage("Password tersimpan: $saved")
                .setPositiveButton("Hubungkan") { _, _ ->
                    connect(ssid, saved, result, hidden)
                }
                .setNeutralButton("Hapus") { _, _ ->
                    prefs.edit().remove(ssid).apply()
                    metaPrefs.edit().remove(ssid).apply()
                    refreshSavedList()
                    refreshScanList()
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
