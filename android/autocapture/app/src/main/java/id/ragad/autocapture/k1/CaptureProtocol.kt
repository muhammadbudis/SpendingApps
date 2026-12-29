package id.ragad.autocapture.k1

import org.json.JSONArray
import org.json.JSONObject

// Browser transport must independently verify DAL, exact origin and lifecycle
// before instantiating an authorized protocol session. This class is local-only.
internal class CaptureProtocol(
    private val startedAt: Long,
    private val now: () -> Long,
    private val pending: () -> List<Draft>,
    private val acknowledge: (Set<String>) -> Boolean
) {
    companion object {
        const val MAX_BYTES=24*1024
        const val SESSION_MS=5*60*1000L
        private val noncePattern=Regex("[0-9a-f]{32}")
        // Controls contain only plain ASCII keys, lowercase protocol words,
        // decimal integer tokens, nonce/UUID strings and an optional ID array.
        // Reject loose org.json syntax, escape-based aliases, and duplicate keys.
        private val member = """\s*"[A-Za-z]+"\s*:\s*(?:"[a-z0-9.\-]+"|0|[1-9][0-9]*|\[\s*(?:"[a-z0-9\-]+"\s*(?:,\s*"[a-z0-9\-]+"\s*)*)?\])\s*"""
        private val grammar = Regex("^\\s*\\{" + member + "(?:," + member + ")*\\}\\s*$")
        private val fieldPattern=Regex(""""([A-Za-z]+)"\s*:""")
        fun hello() = JSONObject().put("type","ragad.capture.hello").put("v",1).toString()
        private fun control(raw: String): JSONObject? {
            if(raw.length>4096 || raw.toByteArray(Charsets.UTF_8).size>4096 || !grammar.matches(raw)) return null
            val fields=fieldPattern.findAll(raw).map { it.groupValues[1] }.toList()
            if(fields.size!=fields.toSet().size) return null
            return parseJsonObject(raw)
        }
    }

    private data class Offer(val nonce:String,val ids:Set<String>)
    private var offered:Offer?=null
    private val used=LinkedHashSet<String>()
    private var closed=false
    fun close(){closed=true;offered=null;used.clear()}
    private fun active():Boolean {
        val time=now()
        return !closed && time>=startedAt && time-startedAt<=SESSION_MS
    }

    // Returns at most one batch per nonce, with exactly the IDs then offered.
    // An ack never sends another output or deletes unknown IDs.
    fun handle(raw:String): String? {
        if(!active()){close();return null}
        val obj=control(raw) ?: return null
        if(obj.intValue("v")!=1L) return null
        val nonce=obj.opt("nonce") as? String ?: return null
        if(!noncePattern.matches(nonce)) return null
        return when(obj.opt("type")){
            "ragad.capture.request" -> {
                if(!obj.hasExactKeys("type","v","nonce","max") || offered!=null || nonce in used || used.size>=32) return null
                val max=obj.intValue("max") ?: return null
                if(max !in 1L..20L) return null
                val drafts=runCatching { pending().filter { it.valid(now()) }.distinctBy { it.id }.take(max.toInt()) }.getOrNull() ?: return null
                val rows=JSONArray()
                drafts.forEach { rows.put(it.toJson()) }
                val batch=JSONObject().put("type","ragad.capture.batch").put("v",1).put("nonce",nonce).put("drafts",rows).toString()
                if(batch.toByteArray(Charsets.UTF_8).size>MAX_BYTES) return null
                offered=Offer(nonce,drafts.map { it.id }.toSet())
                used+=nonce
                batch
            }
            "ragad.capture.ack" -> {
                if(!obj.hasExactKeys("type","v","nonce","ids"))return null
                val current=offered ?: return null
                if(nonce!=current.nonce) return null
                val array=obj.optJSONArray("ids") ?: return null
                if(array.length()>20)return null
                val ids=LinkedHashSet<String>()
                for(i in 0 until array.length()){
                    val id=array.opt(i) as? String ?: return null
                    if(!validId(id)||id !in current.ids||!ids.add(id))return null
                }
                if(ids.isEmpty()){
                    // An empty reply retires an empty batch only; never delete on an empty ack.
                    if(current.ids.isEmpty())offered=null
                    return null
                }
                if(runCatching { acknowledge(ids) }.getOrDefault(false)){
                    val remaining=current.ids-ids
                    // The web reviews drafts one at a time. Retain only remaining
                    // offered identities; repeat/foreign IDs remain invalid.
                    offered=if(remaining.isEmpty())null else current.copy(ids=remaining)
                }
                null
            }
            else -> null
        }
    }
}
