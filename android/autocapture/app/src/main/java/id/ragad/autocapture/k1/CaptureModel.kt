package id.ragad.autocapture.k1

import java.util.UUID

const val DRAFT_TTL = 24L * 60 * 60 * 1000
const val FUTURE_SKEW = 60_000L
const val QUEUE_CAP = 100
const val SEEN_CAP = 256
const val FIXTURE_SOURCE = "ragad-test"
const val FIXTURE_CHANNEL = "ragad-k1-fixtures"
const val FIXTURE_TITLE = "Ragad K1 TEST"
const val FIXTURE_TAG = "ragad-k1:"
const val MAX_AMOUNT = 1_000_000_000L
private val idPattern = Regex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
fun validId(id: String) = idPattern.matches(id) && runCatching { UUID.fromString(id).toString() == id }.getOrDefault(false)
fun validTime(at: Long, now: Long) = at > 0 && at >= now - DRAFT_TTL && at <= now + FUTURE_SKEW
private fun merchantFor(type: String) = when (type) { "expense" -> "Kopi Uji"; "income" -> "Gaji Uji"; else -> null }

// No free text: this local pilot captures only our own application-created fixture.
data class Draft(val id: String, val source: String, val type: String, val amount: Long, val occurredAt: Long, val merchant: String) {
    fun shapeValid() = validId(id) && source == FIXTURE_SOURCE && amount in 1L..MAX_AMOUNT &&
        merchantFor(type) == merchant && occurredAt > 0
    fun valid(now: Long) = shapeValid() && validTime(occurredAt, now)
}

fun ownIdentity(pkg: String, opPkg: String, uid: Int, ownPkg: String, ownUid: Int) =
    pkg == ownPkg && opPkg == ownPkg && uid == ownUid

// Parse an exact success fixture only. Fail/pending/OTP/refund/foreign text have no grammar.
object FixtureParser {
    private val bodyPattern = Regex("RAGAD_K1\\|1\\|success\\|(expense|income)\\|([1-9][0-9]{0,9})\\|([1-9][0-9]{0,15})\\|(Kopi Uji|Gaji Uji)")

    fun parse(tag: String?, channel: String?, title: String?, body: String?, now: Long): Draft? {
        if (channel != FIXTURE_CHANNEL || title != FIXTURE_TITLE || tag == null ||
            !tag.startsWith(FIXTURE_TAG) || body == null || body.length > 128) return null
        val id = tag.removePrefix(FIXTURE_TAG)
        if (!validId(id)) return null
        val match = bodyPattern.matchEntire(body) ?: return null
        val (type, amount, time, merchant) = match.destructured
        return Draft(id, FIXTURE_SOURCE, type, amount.toLongOrNull() ?: return null,
            time.toLongOrNull() ?: return null, merchant).takeIf { it.valid(now) }
    }
}

data class QueueState(val pending: List<Draft> = emptyList(), val seen: Map<String, Long> = emptyMap()) {
    fun prune(now: Long): QueueState {
        val retained = seen.filterValues { validTime(it, now) }
        return QueueState(pending.filter { it.valid(now) && retained[it.id] == it.occurredAt }, retained)
    }

    // Preserve exact IDs as tombstones until expiry, even after acknowledgement.
    // Never silently evict an unreviewed draft when capacity is reached.
    fun offer(draft: Draft, now: Long): QueueState {
        val live = prune(now)
        if (!draft.valid(now) || draft.id in live.seen || live.pending.size >= QUEUE_CAP || live.seen.size >= SEEN_CAP) return live
        return QueueState(live.pending + draft, live.seen + (draft.id to draft.occurredAt))
    }

    fun ack(ids: Set<String>, now: Long): QueueState? {
        val live = prune(now)
        if (!ids.all { id -> live.pending.any { it.id == id } }) return null
        return live.copy(pending = live.pending.filterNot { it.id in ids })
    }

    fun clear(now: Long) = prune(now).copy(pending = emptyList())
}
