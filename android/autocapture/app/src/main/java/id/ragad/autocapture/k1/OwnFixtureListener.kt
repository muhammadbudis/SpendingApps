package id.ragad.autocapture.k1

import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

object CaptureConsent {
    private fun prefs(c: Context) = c.getSharedPreferences("capture-k1-settings",Context.MODE_PRIVATE)
    fun enabled(c: Context) = prefs(c).getBoolean("enabled",false)
    fun set(c: Context,value:Boolean) = prefs(c).edit().putBoolean("enabled",value).commit()
    fun systemGranted(c: Context): Boolean =
        c.getSystemService(NotificationManager::class.java).isNotificationListenerAccessGranted(ComponentName(c,OwnFixtureListener::class.java))
}

class OwnFixtureListener : NotificationListenerService() {
    companion object {
        @Volatile var connected=false
            private set
        @Volatile var storageError=false
            private set
    }

    override fun onListenerConnected(){ super.onListenerConnected();connected=true }
    override fun onListenerDisconnected(){connected=false;super.onListenerDisconnected()}
    override fun onDestroy(){connected=false;super.onDestroy()}

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if(sbn==null||!CaptureConsent.enabled(this)||!CaptureConsent.systemGranted(this))return
        // SYSTEM access is broad, but other packages are rejected before touching
        // notification extras/content. Never inspect banks, e-wallets or messages.
        if(!ownIdentity(sbn.packageName,sbn.opPkg,sbn.uid,packageName,applicationInfo.uid))return
        if(sbn.tag?.startsWith(FIXTURE_TAG)!=true || sbn.id!=FIXTURE_NOTIFICATION_ID)return
        val notification=sbn.notification ?: return
        if (notification.channelId!=FIXTURE_CHANNEL)return
        val data=notification.extras ?: return
        val draft=FixtureParser.parse(sbn.tag,notification.channelId,
            data.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
            data.getCharSequence(Notification.EXTRA_TEXT)?.toString(),System.currentTimeMillis()) ?: return
        // No logging, no raw content persistence, no network calls.
        try { EncryptedQueue.record(this,draft); storageError=false }
        catch (_:Exception) { storageError=true }
    }
}

const val FIXTURE_NOTIFICATION_ID=1701
