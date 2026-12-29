package id.ragad.autocapture.k1

import org.junit.Assert.*
import org.junit.Test
import java.util.UUID

class CaptureModelTest {
    private val now=1_800_000_000_000L
    private val id="11111111-1111-4111-a111-111111111111"
    private fun row(id:String=UUID.randomUUID().toString(),at:Long=now)=Draft(id,FIXTURE_SOURCE,"expense",35_000,at,"Kopi Uji")
    private fun parse(body:String, tag:String?=FIXTURE_TAG+id, title:String?=FIXTURE_TITLE, channel:String?=FIXTURE_CHANNEL)=
        FixtureParser.parse(tag,channel,title,body,now)

    @Test fun onlyExactOwnSuccessfulFixtures() {
        assertTrue(ownIdentity("fixture","fixture",123,"fixture",123))
        assertFalse(ownIdentity("other","fixture",123,"fixture",123))
        assertFalse(ownIdentity("fixture","delegate",123,"fixture",123))
        assertFalse(ownIdentity("fixture","fixture",124,"fixture",123))
        val exp="RAGAD_K1|1|success|expense|35000|"+now+"|Kopi Uji"
        val inc="RAGAD_K1|1|success|income|100000|"+now+"|Gaji Uji"
        assertEquals(row(id),parse(exp))
        assertEquals("income",parse(inc)?.type)
        assertEquals(100000L,parse(inc)?.amount)
        for (bad in listOf(
            exp.replace("success","pending"), exp.replace("success","failed"),
            exp.replace("success","refund"),exp.replace("expense","transfer"),
            exp.replace("35000","0"),exp.replace("35000","1.000"),exp.replace("35000","1000000001"),
            exp.replace("35000","-1"),exp.replace("Kopi Uji","OTP 123456"),
            exp.replace("Kopi Uji","Cashback"),exp.replace("Kopi Uji","Kopi Uji 123"),
            exp.replace(now.toString(),(now-DRAFT_TTL-1).toString()),
            exp.replace(now.toString(),(now+FUTURE_SKEW+1).toString()),
            "OTP: 123456",exp+"\n",exp+" extra"
        )) assertNull(parse(bad))
        assertNull(parse(exp,tag=FIXTURE_TAG+id.uppercase()))
        assertNull(parse(exp,tag="not-a-fixture"))
        assertNull(parse(exp,title="A bank"))
        assertNull(parse(exp,channel="unknown"))
    }

    @Test fun queueDedupeAckCapAndExpiry() {
        val draft=row(id)
        var q=QueueState().offer(draft,now)
        assertEquals(1,q.pending.size)
        assertEquals(q,q.offer(draft,now))
        assertNull(q.ack(setOf(UUID.randomUUID().toString()),now))
        q=q.ack(setOf(id),now)!!
        assertTrue(q.pending.isEmpty());assertEquals(1,q.seen.size)
        assertEquals(q,q.offer(draft,now))
        assertEquals(q,q.clear(now))
        assertTrue(q.prune(now+DRAFT_TTL+1).seen.isEmpty())
        assertTrue(q.prune(now+DRAFT_TTL+1).pending.isEmpty())
        assertEquals(QueueState(),QueueState().offer(draft,now+DRAFT_TTL+1))
        var full=QueueState()
        repeat(QUEUE_CAP) { full=full.offer(row(),now) }
        assertEquals(QUEUE_CAP,full.pending.size)
        assertEquals(full,full.offer(row(),now))
        assertEquals(QUEUE_CAP,full.seen.size)
        var tombs=QueueState()
        repeat(SEEN_CAP) {
            val next=row()
            tombs=tombs.offer(next,now).ack(setOf(next.id),now)!!
        }
        assertEquals(SEEN_CAP,tombs.seen.size);assertTrue(tombs.pending.isEmpty())
        assertEquals(tombs,tombs.offer(row(),now))
    }

    @Test fun strictCodecContainsNoRawPayload() {
        val q=QueueState().offer(row(id),now)
        val encoded=QueueCodec.encode(q)
        assertEquals(q,QueueCodec.decode(encoded))
        assertFalse(encoded.toString(Charsets.UTF_8).contains("RAGAD_K1|"))
        val invalid=encoded.toString(Charsets.UTF_8).replace("Kopi Uji","OTP 123")
        assertThrows(Exception::class.java){QueueCodec.decode(invalid.toByteArray())}
    }
}
