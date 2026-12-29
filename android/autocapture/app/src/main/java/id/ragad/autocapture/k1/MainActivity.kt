package id.ragad.autocapture.k1

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import java.text.NumberFormat
import java.util.Locale
import java.util.UUID

class MainActivity : Activity() {
    private lateinit var body:LinearLayout
    private lateinit var summary:TextView
    private lateinit var notice:TextView
    private lateinit var queue:LinearLayout
    private lateinit var consent:Switch
    private lateinit var bridge:TestOriginBridge
    private var listReady=false
    private var last:Fixture?=null
    private data class Fixture(val id:String,val type:String,val amount:Long,val at:Long,val merchant:String,val successful:Boolean)
    private val green=Color.rgb(24,92,70)
    private val ink=Color.rgb(34,58,47)
    private fun l(id:String,en:String)=if(Locale.getDefault().language=="id"||Locale.getDefault().language=="in")id else en
    private fun dp(n:Int)=(n*resources.displayMetrics.density+0.5f).toInt()

    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val scroll=ScrollView(this)
        body=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(dp(16),dp(20),dp(16),dp(24))}
        scroll.addView(body)
        scroll.setOnApplyWindowInsetsListener{v,insets->
            if(Build.VERSION.SDK_INT>=30){
                val bars=insets.getInsets(android.view.WindowInsets.Type.systemBars())
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom)
            }else v.setPadding(insets.systemWindowInsetLeft,insets.systemWindowInsetTop,insets.systemWindowInsetRight,insets.systemWindowInsetBottom)
            insets
        }
        setContentView(scroll);scroll.requestApplyInsets()
        bridge=TestOriginBridge(this){state->notice.text=when(state){
            "connecting"->l("Memverifikasi origin staging di Chrome.","Verifying staging origin in Chrome.")
            "disabled"->l("Bridge belum aktif.","Bridge disabled.")
            else->l("Bridge tidak tersedia; draf tetap lokal.","Bridge unavailable; drafts remain local.")
        }}
        body.addView(text(if(TestOriginBridge.configured) "Ragad Auto-Capture K3" else "Ragad Auto-Capture K1",25,true))
        body.addView(text(l("APK UJI • Bukan aplikasi produksi","TEST APK • Not a production app"),16,true))
        body.addView(text(l(
            "Hanya notifikasi contoh yang dibuat aplikasi ini sendiri. BSI, ShopeePay, Mandiri dan BCA belum diverifikasi dan tidak didukung pada uji ini.",
            "Only synthetic notifications posted by this app. BSI, ShopeePay, Mandiri and BCA have not been verified and are unsupported in this test.")))
        body.addView(text(l(
            "Izin Akses Notifikasi Android memberi layanan akses luas pada notifikasi perangkat. Prototipe memeriksa paket dan UID miliknya sendiri sebelum membuka isi. Notifikasi aplikasi lain, OTP, peringatan bank, transaksi gagal atau pending diabaikan. Tidak ada SMS, Accessibility, login bank, server, AI, atau simpan catatan keuangan otomatis.",
            "Android Notification Access grants broad system notification visibility. This prototype checks its own package and UID before inspecting content. Other apps, OTPs, bank security alerts, failed and pending payments are ignored. No SMS, Accessibility, bank login, server, AI or automatic ledger writes.")))
        consent=Switch(this).apply{
            text=l("Aktifkan penangkapan notifikasi contoh","Opt in to synthetic capture")
            isChecked=CaptureConsent.enabled(this@MainActivity)
            setOnCheckedChangeListener{_,checked->
                if(!CaptureConsent.set(this@MainActivity,checked)){
                    show(l("Preferensi tidak tersimpan.","Preference could not be saved."))
                    // Failed commit: disable further capture, not a new grant.
                    CaptureConsent.set(this@MainActivity,false)
                }
                if(!checked)bridge.close()
                refresh()
            }
        }
        body.addView(consent)
        button(l("Buka pengaturan izin akses notifikasi","Open Notification Access settings")){
            if(!CaptureConsent.enabled(this)) show(l("Aktifkan uji secara eksplisit dulu.","Opt in to the test first."))
            else openAccessSettings()
        }
        button(l("Jeda uji dan cabut izin Android","Pause test and revoke Android access")){
            CaptureConsent.set(this,false);consent.isChecked=false;bridge.close();openAccessSettings()
        }
        summary=text("",14,true);body.addView(summary)
        notice=text("",14,false);body.addView(notice)
        body.addView(text(l("Uji jalur notifikasi Android","Test Android notification path"),19,true))
        button(l("Kirim pengeluaran uji Rp35.000","Post test expense Rp35,000")){send("expense",35_000L,"Kopi Uji",true)}
        button(l("Kirim pemasukan uji Rp100.000","Post test income Rp100,000")){send("income",100_000L,"Gaji Uji",true)}
        button(l("Kirim transaksi pending (abaikan)","Post pending payment (ignore)")){send("expense",25_000L,"Kopi Uji",false)}
        button(l("Ulangi notifikasi terakhir (uji duplikat)","Repost last fixture (dedupe test)")){
            val f=last
            if(f==null)show(l("Belum ada notifikasi uji.","No test notification yet."))
            else if(readyToPost())post(f)
        }
        body.addView(text(l("Kotak masuk draf lokal","Local draft inbox"),19,true))
        body.addView(text(l("Draf uji disimpan terenkripsi di perangkat selama maksimal 24 jam; maksimal 100 draf. Tidak ada transaksi Ragad yang disimpan.",
            "Test drafts are encrypted on this device for up to 24 hours, at most 100 drafts. Nothing is saved to a Ragad ledger.")))
        button(l("Muat ulang draf lokal","Refresh local drafts")){refresh()}
        button(l("Hapus draf uji lokal","Clear local test drafts")){
            AlertDialog.Builder(this).setMessage(l("Hapus draf contoh ini? Tidak memengaruhi buku Ragad.","Remove these test drafts? This does not affect any Ragad ledger."))
                .setNegativeButton(l("Batal","Cancel"),null).setPositiveButton(l("Hapus","Clear")){_,_->
                    try{EncryptedQueue.clear(this);show(l("Draf uji dihapus.","Test drafts cleared."));refresh()}
                    catch(_:Exception){show(l("Penyimpanan lokal tidak tersedia.","Local storage unavailable."))}
                }.show()
        }
        queue=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL};body.addView(queue)
        body.addView(text(l("Koneksi PWA staging","Staging PWA connection"),19,true))
        if(TestOriginBridge.configured){
            body.addView(text(l("Build ini berisi origin staging khusus. Data uji dikirim hanya setelah verifikasi Digital Asset Links dan permintaan sesi yang sah.",
                "This build has a specific staging origin. Test data is only sent after Digital Asset Links verification and a valid session request.")))
            button(l("Buka Ragad staging","Open Ragad staging")){bridge.start()}
        }else body.addView(text(l("Bridge TWA mati pada APK ini. Tidak ada origin produksi, permintaan jaringan atau sinkronisasi.","TWA bridge is off in this APK. No production origin, network request or sync.")))
        listReady=true
        refresh()
    }

    private fun text(value:String,size:Int=15,bold:Boolean=false)=TextView(this).apply{
        text=value;textSize=size.toFloat();setTextColor(if(bold)green else ink);setPadding(0,dp(6),0,dp(6))
        if(bold)setTypeface(typeface,android.graphics.Typeface.BOLD)
    }
    private fun button(label:String,action:()->Unit){body.addView(Button(this).apply{text=label;isAllCaps=false;minHeight=dp(48);setOnClickListener{action()}})}
    private fun show(message:String){if(::notice.isInitialized)notice.text=message}
    private fun openAccessSettings(){
        try{startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))}
        catch(_:Exception){show(l("Buka Akses Notifikasi di Setelan Android.","Open Notification Access in Android settings."))}
    }
    private fun manager()=getSystemService(NotificationManager::class.java)
    private fun notificationPermission()=Build.VERSION.SDK_INT<33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED
    private fun readyToPost():Boolean {
        if(!CaptureConsent.enabled(this) || !CaptureConsent.systemGranted(this)){
            show(l("Aktifkan uji dan berikan Akses Notifikasi terlebih dahulu.","Opt in and grant Notification Access first."));return false
        }
        if(!notificationPermission()){
            if(Build.VERSION.SDK_INT>=33)requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),101)
            show(l("Setelah mengizinkan notifikasi, tekan tombol uji lagi.","After allowing notifications, press the test button again."));return false
        }
        if(!manager().areNotificationsEnabled()){
            show(l("Notifikasi aplikasi dimatikan di Android.","App notifications are disabled in Android."));return false
        }
        return true
    }

    private fun send(type:String,amount:Long,merchant:String,success:Boolean){
        if(!readyToPost())return
        val f=Fixture(UUID.randomUUID().toString(),type,amount,System.currentTimeMillis(),merchant,success)
        last=f;post(f)
    }
    private fun post(f:Fixture){
        val status=if(f.successful)"success" else "pending"
        val payload=listOf("RAGAD_K1","1",status,f.type,f.amount.toString(),f.at.toString(),f.merchant).joinToString("|")
        try{
            manager().createNotificationChannel(NotificationChannel(FIXTURE_CHANNEL,"Ragad K1 synthetic fixtures",NotificationManager.IMPORTANCE_DEFAULT))
            val notification=Notification.Builder(this,FIXTURE_CHANNEL)
                .setContentTitle(FIXTURE_TITLE).setContentText(payload)
                .setSmallIcon(android.R.drawable.ic_dialog_info).setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE).build()
            manager().notify(FIXTURE_TAG+f.id,FIXTURE_NOTIFICATION_ID,notification)
            show(l("Notifikasi contoh dikirim. Layanan Android akan membuat draf jika memenuhi aturan.","Fixture posted. Android's service creates a draft only if it qualifies."))
            body.postDelayed({if(!isFinishing && !isDestroyed)refresh()},900)
        }catch(_:Exception){show(l("Notifikasi tidak terkirim.","Notification could not be posted."))}
    }

    private fun refresh(){
        if(!listReady)return
        val opted=CaptureConsent.enabled(this);val access=CaptureConsent.systemGranted(this)
        summary.text=l("Uji aktif: ","Opted in: ")+(if(opted)l("ya","yes")else l("tidak","no"))+"  •  "+
            l("Izin Android: ","Android access: ")+(if(access)l("ada","granted")else l("belum","not granted"))+"  •  "+
            l("Layanan: ","Listener: ")+(if(OwnFixtureListener.connected)l("tersambung","connected")else l("belum tersambung","not connected"))
        queue.removeAllViews()
        try{
            val rows=EncryptedQueue.pending(this)
            queue.addView(text(l("Jumlah draf: ","Draft count: ")+rows.size,16,true))
            if(rows.isEmpty())queue.addView(text(l("Belum ada draf uji.","No test drafts yet.")))
            else rows.forEach{d->
                val kind=if(d.type=="expense")l("Pengeluaran","Expense")else l("Pemasukan","Income")
                val amt=NumberFormat.getNumberInstance(Locale("id","ID")).format(d.amount)
                queue.addView(text(kind+" • "+d.merchant+" • Rp"+amt,15,true))
            }
            if(OwnFixtureListener.storageError)show(l("Layanan tidak dapat menyimpan draf lokal.","Listener could not store a local draft."))
        }catch(_:Exception){queue.addView(text(l("Penyimpanan terenkripsi bermasalah; data tidak ditimpa.","Encrypted storage unavailable; data was not overwritten.")))}
    }
    override fun onResume(){super.onResume();if(listReady)refresh()}
    override fun onDestroy(){if(::bridge.isInitialized)bridge.close();super.onDestroy()}
}
