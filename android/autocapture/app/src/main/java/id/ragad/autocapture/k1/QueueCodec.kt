package id.ragad.autocapture.k1

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

internal fun JSONObject.hasExactKeys(vararg names: String): Boolean = keys().asSequence().toSet() == names.toSet()
internal fun JSONObject.intValue(name: String): Long? = when (val v = opt(name)) {
    is Int -> v.toLong()
    is Long -> v
    else -> null
}
internal fun parseJsonObject(raw: String): JSONObject? = runCatching {
    val tokener = JSONTokener(raw)
    val obj = tokener.nextValue() as? JSONObject ?: return@runCatching null
    require(tokener.nextClean() == '\u0000')
    obj
}.getOrNull()

internal fun Draft.toJson() = JSONObject().put("id",id).put("source",source).put("type",type)
    .put("amount",amount).put("occurredAt",occurredAt).put("merchant",merchant)

internal object QueueCodec {
    fun encode(state: QueueState): ByteArray {
        val pending = JSONArray()
        state.pending.forEach { pending.put(it.toJson()) }
        val seen = JSONArray()
        state.seen.forEach { (id, time) -> seen.put(JSONObject().put("id",id).put("occurredAt",time)) }
        return JSONObject().put("v",1).put("pending",pending).put("seen",seen).toString().toByteArray(Charsets.UTF_8)
    }
    fun decode(bytes: ByteArray): QueueState {
        val root = requireNotNull(parseJsonObject(bytes.toString(Charsets.UTF_8)))
        require(root.hasExactKeys("v","pending","seen") && root.intValue("v")==1L)
        val rows = root.getJSONArray("pending")
        val history = root.getJSONArray("seen")
        require(rows.length() <= QUEUE_CAP && history.length() <= SEEN_CAP)
        val pending = (0 until rows.length()).map { i ->
            val row = rows.getJSONObject(i)
            require(row.hasExactKeys("id","source","type","amount","occurredAt","merchant"))
            Draft(row.get("id") as String,row.get("source") as String,row.get("type") as String,
                requireNotNull(row.intValue("amount")),requireNotNull(row.intValue("occurredAt")),row.get("merchant") as String)
                .also { require(it.shapeValid()) }
        }
        val seen = LinkedHashMap<String,Long>()
        for (i in 0 until history.length()) {
            val h = history.getJSONObject(i)
            require(h.hasExactKeys("id","occurredAt"))
            val id = h.get("id") as String
            val at = requireNotNull(h.intValue("occurredAt"))
            require(validId(id) && at > 0 && id !in seen)
            seen[id] = at
        }
        require(pending.map { it.id }.toSet().size == pending.size && pending.all { seen[it.id] == it.occurredAt })
        return QueueState(pending,seen)
    }
}
