package com.bro.wifisaver

import android.Manifest
import android.content.*
import android.content.pm.PackageManager
import android.net.*
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.os.Bundle
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var wifi: WifiManager
    private lateinit var list: ListView
    private val ssids = mutableListOf<String>()

    private val prefs by lazy {
        val key = MasterKey.Builder(this)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            this, "wifi_saver", key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            ssids.clear()
            wifi.scanResults.map { it.SSID }
                .filter { it.isNotBlank() }.distinct()
                .forEach { ssids.add(it) }
            list.adapter = ArrayAdapter(
                this@MainActivity,
                android.R.layout.simple_list_item_1,
                ssids.map { ssid ->
                    if (prefs.contains(ssid)) "🔐 $ssid (tersimpan)" else "📶 $ssid"
                }
            )
            Toast.makeText(c, "Ditemukan ${ssids.size} WiFi", Toast.LENGTH_SHORT).show()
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
        list = ListView(this)

        root.addView(title)
        root.addView(scanBtn)
        root.addView(list)
        setContentView(root)

        scanBtn.setOnClickListener { scan() }
        list.setOnItemClickListener { _, _, pos, _ -> openWifi(ssids[pos]) }

        registerReceiver(
            receiver,
            IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
        )
    }

    private fun scan() {
        val permission = if (android.os.Build.VERSION.SDK_INT >= 33)
            Manifest.permission.NEARBY_WIFI_DEVICES
        else Manifest.permission.ACCESS_FINE_LOCATION

        if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(permission), 1)
            return
        }
        if (!wifi.isWifiEnabled) {
            Toast.makeText(this, "Nyalakan WiFi dulu bro", Toast.LENGTH_LONG).show()
            return
        }
        @Suppress("DEPRECATION")
        wifi.startScan()
        Toast.makeText(this, "Memindai...", Toast.LENGTH_SHORT).show()
    }

    private fun openWifi(ssid: String) {
        val saved = prefs.getString(ssid, null)
        if (saved != null) {
            AlertDialog.Builder(this)
                .setTitle(ssid)
                .setMessage("Password tersimpan: $saved")
                .setPositiveButton("Hubungkan") { _, _ -> connect(ssid, saved) }
                .setNeutralButton("Hapus") { _, _ ->
                    prefs.edit().remove(ssid).apply(); scan()
                }
                .setNegativeButton("Tutup", null)
                .show()
            return
        }

        val input = EditText(this).apply { hint = "Password WiFi" }
        AlertDialog.Builder(this)
            .setTitle("Hubungkan ke $ssid")
            .setView(input)
            .setPositiveButton("Hubungkan & Simpan") { _, _ ->
                val pass = input.text.toString()
                connect(ssid, pass)
                prefs.edit().putString(ssid, pass).apply()
            }
            .setNegativeButton("Batal", null)
            .show()
    }

    private fun connect(ssid: String, password: String) {
        val specifier = WifiNetworkSpecifier.Builder()
            .setSsid(ssid)
            .setWpa2Passphrase(password)
            .build()

        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .setNetworkSpecifier(specifier)
            .build()

        val cm = getSystemService(ConnectivityManager::class.java)
        cm.requestNetwork(request, object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "Berhasil terhubung ke $ssid",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
            override fun onUnavailable() {
                runOnUiThread {
                    Toast.makeText(
                        this@MainActivity,
                        "Gagal. Password salah atau dibatalkan",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        })
    }

    override fun onDestroy() {
        unregisterReceiver(receiver)
        super.onDestroy()
    }
}
