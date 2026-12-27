package com.bro.wifisaver

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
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
    private lateinit var list: ListView
    private val ssids = mutableListOf<String>()
    private var callback: ConnectivityManager.NetworkCallback? = null

    private val prefs by lazy {
        val key = MasterKey.Builder(this)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            this,
            "wifi_saver",
            key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            try {
                ssids.clear()
                @Suppress("DEPRECATION")
                wifi.scanResults
                    .map { it.SSID?.trim('"') ?: "" }
                    .filter { it.isNotBlank() }
                    .distinct()
                    .forEach { ssids.add(it) }

                list.adapter = ArrayAdapter(
                    this@MainActivity,
                    android.R.layout.simple_list_item_1,
                    ssids.map { ssid ->
                        if (prefs.contains(ssid)) "🔐 $ssid (tersimpan)"
                        else "📶 $ssid"
                    }
                )
                Toast.makeText(
                    context,
                    "Ditemukan ${ssids.size} WiFi",
                    Toast.LENGTH_SHORT
                ).show()
            } catch (e: Exception) {
                Toast.makeText(
                    context,
                    "Gagal membaca hasil scan: ${e.message}",
                    Toast.LENGTH_LONG
                ).show()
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

        val scanBtn = Button(this).apply {
            text = "Scan WiFi di Sekitar"
        }

        list = ListView(this)

        root.addView(title)
        root.addView(scanBtn)
        root.addView(list)
        setContentView(root)

        scanBtn.setOnClickListener { scan() }

        list.setOnItemClickListener { _, _, position, _ ->
            if (position in ssids.indices) openWifi(ssids[position])
        }

        val filter = IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(receiver, filter, RECEIVER_EXPORTED)
        } else {
            registerReceiver(receiver, filter)
        }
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
            val started = wifi.startScan()
            if (started) {
                Toast.makeText(this, "Memindai...", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(
                    this,
                    "Scan ditolak sistem, tunggu sebentar lalu coba lagi. Pastikan Lokasi/GPS menyala",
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
        if (requestCode == 1 &&
            grantResults.isNotEmpty() &&
            grantResults[0] == PackageManager.PERMISSION_GRANTED
        ) {
            scan()
        } else if (requestCode == 1) {
            Toast.makeText(
                this,
                "Izin ditolak, aplikasi tidak bisa scan WiFi",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun openWifi(ssid: String) {
        val saved = prefs.getString(ssid, null)

        if (saved != null) {
            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setMessage("Password tersimpan: $saved")
                .setPositiveButton("Hubungkan") { _, _ ->
                    connect(ssid, saved, isNewPassword = false)
                }
                .setNeutralButton("Hapus") { _, _ ->
                    prefs.edit().remove(ssid).apply()
                    Toast.makeText(this, "Password dihapus", Toast.LENGTH_SHORT).show()
                    scan()
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }

        val input = EditText(this).apply {
            hint = "Password WiFi (kosongkan jika jaringan terbuka)"
        }

        AlertDialog.Builder(this)
            .setTitle("Hubungkan ke $ssid")
            .setView(input)
            .setPositiveButton("Hubungkan") { _, _ ->
                val pass = input.text.toString()
                connect(ssid, pass, isNewPassword = true)
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun connect(ssid: String, password: String, isNewPassword: Boolean) {
        try {
            if (password.isNotEmpty() && password.length < 8) {
                Toast.makeText(
                    this,
                    "Password WiFi minimal 8 karakter bro",
                    Toast.LENGTH_LONG
                ).show()
                return
            }

            val builder = WifiNetworkSpecifier.Builder().setSsid(ssid)
            if (password.isNotEmpty()) {
                builder.setWpa2Passphrase(password)
            }

            val request = NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .setNetworkSpecifier(builder.build())
                .build()

            val cm = getSystemService(ConnectivityManager::class.java)

            // Batalkan permintaan koneksi sebelumnya kalau masih ada
            callback?.let {
                try { cm.unregisterNetworkCallback(it) } catch (_: Exception) {}
            }

            val cb = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    runOnUiThread {
                        // Password hanya disimpan setelah benar-benar berhasil terhubung
                        prefs.edit().putString(ssid, password).apply()
                        Toast.makeText(
                            this@MainActivity,
                            "Berhasil terhubung ke $ssid, password tersimpan",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }

                override fun onUnavailable() {
                    runOnUiThread {
                        Toast.makeText(
                            this@MainActivity,
                            "Gagal terhubung. Password salah, dibatalkan, atau waktu habis",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
            callback = cb

            Toast.makeText(
                this,
                "Tunggu dialog dari sistem, lalu klik Hubungkan/Sambungkan",
                Toast.LENGTH_LONG
            ).show()

            cm.requestNetwork(request, cb)
        } catch (e: Exception) {
            Toast.makeText(
                this,
                "Error: ${e.javaClass.simpleName} - ${e.message}",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    override fun onDestroy() {
        try { unregisterReceiver(receiver) } catch (_: Exception) {}
        callback?.let {
            try {
                getSystemService(ConnectivityManager::class.java)
                    .unregisterNetworkCallback(it)
            } catch (_: Exception) {}
        }
        super.onDestroy()
    }
}
