package id.ragad.autocapture.k1

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CaptureProtocolTest {
    private var time=1_800_000_000_000L
    private val one=Draft("11111111-1111-4111-a111-111111111111",FIXTURE_SOURCE,"expense",35_000,time,"Kopi Uji")
    private val two=Draft("22222222-2222-4222-b222-222222222222",FIXTURE_SOURCE,"income",100_000,time,"Gaji Uji")
    private val nonce="0123456789abcdef0123456789abcdef"
    private val nonce2="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    private fun req(n:String=nonce,max:Int=20)=JSONObject().put("type","ragad.capture.request").put("v",1).put("nonce",n).put("max",max).toString()
    private fun ack(n:String=nonce,vararg ids:String)=JSONObject().put("type","ragad.capture.ack").put("v",1).put("nonce",n).put("ids",org.json.JSONArray(ids.toList())).toString()

    @Test fun nonceScopedOffersAndAck() {
        var state=QueueState().offer(one,time).offer(two,time)
        val p=CaptureProtocol(time,{time},{state.pending},{ids->
            val next=state.ack(ids,time)
            if(next==null)false else{state=next;true}
        })
        val h=JSONObject(CaptureProtocol.hello())
        assertTrue(h.hasExactKeys("type","v"));assertEquals("ragad.capture.hello",h.getString("type"))
        assertNull(p.handle(ack(nonce,one.id)));assertEquals(2,state.pending.size)
        val response=JSONObject(p.handle(req(nonce,1))!!)
        assertTrue(response.hasExactKeys("type","v","nonce","drafts"))
        assertEquals("ragad.capture.batch",response.getString("type"));assertEquals(nonce,response.getString("nonce"))
        assertEquals(1,response.getJSONArray("drafts").length())
        val sent=response.getJSONArray("drafts").getJSONObject(0)
        assertTrue(sent.hasExactKeys("id","source","type","amount","occurredAt","merchant"))
        assertEquals(one.id,sent.getString("id"));assertEquals(FIXTURE_SOURCE,sent.getString("source"))
        assertNull(p.handle(req(nonce2)));assertNull(p.handle(req()))
        // Wrong nonce, foreign IDs, unoffered valid IDs and duplicate IDs are rejected.
        p.handle(ack(nonce2,one.id));p.handle(ack(nonce,two.id));p.handle(ack(nonce,one.id,one.id))
        assertEquals(2,state.pending.size)
        p.handle(ack(nonce,one.id));assertEquals(listOf(two),state.pending)
        p.handle(ack(nonce,one.id));assertEquals(listOf(two),state.pending)
        assertNull(p.handle(req()))
        val next=JSONObject(p.handle(req(nonce2))!!)
        assertEquals(two.id,next.getJSONArray("drafts").getJSONObject(0).getString("id"))
        p.close();p.handle(ack(nonce2,two.id));assertEquals(listOf(two),state.pending)
        assertNull(p.handle(req(nonce2)))
    }

    @Test fun disjointAckSubsetsInSameNonce() {
        var state=QueueState().offer(one,time).offer(two,time)
        var callCount=0
        val p=CaptureProtocol(time,{time},{state.pending},{ids->
            callCount++
            val next=state.ack(ids,time)
            if(next==null)false else {state=next;true}
        })
        assertEquals(2,JSONObject(p.handle(req())!!).getJSONArray("drafts").length())
        p.handle(ack(nonce,one.id))
        assertEquals(listOf(two),state.pending)
        assertEquals(1,callCount)
        p.handle(ack(nonce,one.id))
        p.handle(ack(nonce,one.id,two.id))
        p.handle(ack(nonce2,two.id))
        p.handle(ack(nonce))
        assertEquals(1,callCount)
        assertNull(p.handle(req(nonce2)))
        p.handle(ack(nonce,two.id))
        assertEquals(2,callCount)
        assertTrue(state.pending.isEmpty())
        p.handle(ack(nonce,two.id))
        assertEquals(2,callCount)
        assertNotNull(p.handle(req(nonce2)))
        p.handle(ack(nonce2))
        assertEquals(2,callCount)
    }
    @Test fun malformedAndExpiredControlCannotOfferOrDelete() {
        var deleted=false
        val p=CaptureProtocol(time,{time},{listOf(one)},{deleted=true;true})
        for(raw in listOf(req("UPPER"),req(nonce,21),req(nonce,0),
            req().replace("\"max\":20","\"max\":20,\"max\":1"),req().dropLast(1)+",\"extra\":1}",
            req().replace("\"v\":1","\"v\":1.0"),req().replace("\"max\":20","\"max\":020"),
            req().replace("\"type\"","type"),req().replace("\"ragad.capture.request\"","ragad.capture.request"),
            req()+"[]","x".repeat(5000)
        )) assertNull(p.handle(raw))
        assertFalse(deleted)
        assertNotNull(p.handle(req()))
        time+=CaptureProtocol.SESSION_MS+1
        p.handle(ack(nonce,one.id))
        assertFalse(deleted);assertNull(p.handle(req(nonce2)))
    }
}
