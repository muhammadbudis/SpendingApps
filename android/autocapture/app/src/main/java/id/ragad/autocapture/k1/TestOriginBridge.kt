package id.ragad.autocapture.k1

import android.app.Activity
import android.content.ComponentName
import android.net.Uri
import android.os.Bundle
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsService
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.customtabs.CustomTabsSession
import androidx.browser.trusted.TrustedWebActivityIntentBuilder

// In normal K1 builds BuildConfig.CAPTURE_TEST_ORIGIN is empty, the PostMessage
// service is disabled and no browser binding/navigation is attempted. A separate
// staging build requires BOTH DAL relations for exactly its HTTPS origin.
internal class TestOriginBridge(private val activity: Activity,private val status:(String)->Unit) {
    private var session:CustomTabsSession?=null
    private var connection:CustomTabsServiceConnection?=null
    private var protocol:CaptureProtocol?=null
    private var useAsOrigin=false
    private var handleAllUrls=false
    private var launched=false
    private var navigationStarted=false
    private var requested=false
    private var channelReady=false
    private var generation=0

    companion object {
        private const val CHROME="com.android.chrome"
        val configured:Boolean get()=BuildConfig.CAPTURE_TEST_ORIGIN.isNotEmpty()
        private fun approvedUri(value:String):Uri? {
            val uri=Uri.parse(value)
            val host=uri.host ?: return null
            if(uri.scheme!="https" || uri.port!=-1 || uri.userInfo!=null || uri.path?.isNotEmpty()==true ||
                uri.query!=null || uri.fragment!=null || value!="https://"+host || host=="ragad.id" ||
                host.endsWith(".ragad.id") || !host.endsWith(".pages.dev") || host=="pages.dev" || !host.matches(Regex("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.pages\\.dev"))) return null
            return uri
        }
    }

    private fun permitted()=CaptureConsent.enabled(activity)&&CaptureConsent.systemGranted(activity)

    fun start() {
        close()
        val origin=approvedUri(BuildConfig.CAPTURE_TEST_ORIGIN)
        if(origin==null || !permitted()){status("disabled");return}
        val gen=generation
        fun current()=gen==generation && permitted()
        fun fail(){if(gen==generation){close();status("unavailable")}}
        val cb=object:CustomTabsCallback(){
            override fun onRelationshipValidationResult(relation:Int,requestedOrigin:Uri,result:Boolean,extras:Bundle?){
                if(!current() || requestedOrigin!=origin)return
                if(!result){fail();return}
                when(relation){
                    CustomTabsService.RELATION_USE_AS_ORIGIN -> useAsOrigin=true
                    CustomTabsService.RELATION_HANDLE_ALL_URLS -> handleAllUrls=true
                    else -> return
                }
                if(useAsOrigin&&handleAllUrls&&!launched){
                    val s=session ?: run {fail();return}
                    launched=true
                    try {
                        // Public staging URL only; never put a draft/nonce in a URL.
                        TrustedWebActivityIntentBuilder(Uri.parse(origin.toString()+"/index.html?start=1#tx")).build(s).launchTrustedWebActivity(activity)
                    } catch(_:Exception){fail()}
                }
            }
            override fun onNavigationEvent(navigationEvent:Int,extras:Bundle?){
                if(!current() || !launched)return
                when(navigationEvent) {
                    CustomTabsCallback.NAVIGATION_STARTED -> {
                        // One document/channel per user-initiated pilot session.
                        // Do not re-open/transfer an old session after navigation.
                        if(navigationStarted||requested||channelReady){fail();return}
                        navigationStarted=true
                    }
                    CustomTabsCallback.NAVIGATION_FINISHED -> {
                        if(!useAsOrigin||!handleAllUrls||requested)return
                        requested=true
                        val ok=runCatching { session?.requestPostMessageChannel(origin,origin,Bundle())==true }.getOrDefault(false)
                        if(!ok)fail()
                    }
                    CustomTabsCallback.NAVIGATION_FAILED,CustomTabsCallback.NAVIGATION_ABORTED -> fail()
                    CustomTabsCallback.TAB_HIDDEN -> if(channelReady||requested)close()
                }
            }
            override fun onMessageChannelReady(extras:Bundle?){
                if(!current()||!requested||!useAsOrigin||!handleAllUrls||channelReady)return
                val started=System.currentTimeMillis()
                protocol=CaptureProtocol(started,{System.currentTimeMillis()},
                    {EncryptedQueue.pending(activity)},
                    {ids->EncryptedQueue.acknowledge(activity,ids)})
                channelReady=true
                if(session?.postMessage(CaptureProtocol.hello(),null)!=CustomTabsService.RESULT_SUCCESS)fail()
            }
            override fun onPostMessage(message:String,extras:Bundle?){
                if(!current()||!channelReady)return
                val response=protocol?.handle(message) ?: return
                if(session?.postMessage(response,null)!=CustomTabsService.RESULT_SUCCESS)fail()
            }
        }
        val conn=object:CustomTabsServiceConnection(){
            override fun onCustomTabsServiceConnected(name:ComponentName,client:CustomTabsClient){
                if(!current()||name.packageName!=CHROME)return
                if(!client.warmup(0L)){fail();return}
                val s=client.newSession(cb) ?: run {fail();return}
                session=s
                val a=s.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN,origin,null)
                val b=s.validateRelationship(CustomTabsService.RELATION_HANDLE_ALL_URLS,origin,null)
                if(!a||!b)fail()
            }
            override fun onServiceDisconnected(name:ComponentName){if(gen==generation)fail()}
        }
        connection=conn
        if(!runCatching{CustomTabsClient.bindCustomTabsService(activity,CHROME,conn)}.getOrDefault(false)) fail()
        else status("connecting")
    }

    fun close(){
        generation++
        protocol?.close();protocol=null
        val conn=connection;connection=null
        if(conn!=null)runCatching {activity.unbindService(conn)}
        session=null;useAsOrigin=false;handleAllUrls=false;launched=false
        navigationStarted=false;requested=false;channelReady=false
    }
}
