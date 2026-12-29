package id.ragad.autocapture.k1

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Private app directory excluded from backup; no raw notifications or account data.
// A missing key / authentication failure must not silently overwrite the file.
object EncryptedQueue {
    private const val ALIAS = "ragad.capture.k1.queue"
    private const val LIMIT = 128 * 1024
    private val aad = "RAGAD.K1.QUEUE/V1".toByteArray(Charsets.US_ASCII)

    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "capture-k1.bin"))

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (ks.containsAlias(ALIAS)) return ks.getKey(ALIAS, null) as SecretKey
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build())
        }.generateKey()
    }

    private fun read(context: Context): QueueState {
        val f = file(context)
        if (!f.baseFile.exists() && !File(f.baseFile.path+".bak").exists()) return QueueState()
        val data = f.openRead().use { stream ->
            val buffer = ByteArray(LIMIT+1)
            var length = 0
            while (length < buffer.size) {
                val got = stream.read(buffer,length,buffer.size-length)
                if (got < 0) break
                if (got == 0) continue
                length += got
            }
            require(length in 30..LIMIT)
            buffer.copyOf(length)
        }
        require(data[0].toInt()==1)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,data.copyOfRange(1,13)))
        cipher.updateAAD(aad)
        val plaintext = cipher.doFinal(data.copyOfRange(13,data.size))
        return try { QueueCodec.decode(plaintext) } finally { plaintext.fill(0) }
    }

    private fun save(context: Context,state: QueueState) {
        val plaintext = QueueCodec.encode(state)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val data = try {
            cipher.init(Cipher.ENCRYPT_MODE,key())
            require(cipher.iv.size==12)
            cipher.updateAAD(aad)
            byteArrayOf(1) + cipher.iv + cipher.doFinal(plaintext)
        } finally { plaintext.fill(0) }
        require(data.size <= LIMIT)
        val f = file(context)
        val stream = f.startWrite()
        try {
            stream.write(data)
            f.finishWrite(stream)
        } catch (e: Exception) {
            f.failWrite(stream)
            throw e
        }
    }

    @Synchronized
    fun pending(context: Context,now: Long=System.currentTimeMillis()): List<Draft> {
        val before=read(context)
        val after=before.prune(now)
        if (after!=before) save(context,after)
        return after.pending.toList()
    }

    @Synchronized
    fun record(context: Context,draft: Draft,now: Long=System.currentTimeMillis()): Boolean {
        val before=read(context)
        val after=before.offer(draft,now)
        if (after!=before) save(context,after)
        return draft.id !in before.seen && after.pending.any { it.id==draft.id }
    }

    @Synchronized
    fun acknowledge(context: Context,ids: Set<String>,now: Long=System.currentTimeMillis()): Boolean {
        val before=read(context)
        val after=before.ack(ids,now) ?: return false
        if (after!=before) save(context,after)
        return true
    }

    @Synchronized
    fun clear(context: Context,now: Long=System.currentTimeMillis()) {
        val before=read(context)
        val after=before.clear(now)
        if (after!=before) save(context,after)
    }
}
