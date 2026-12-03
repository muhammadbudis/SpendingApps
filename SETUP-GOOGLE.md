# Setup Firebase oleh pemilik aplikasi

Pemilik aplikasi menyiapkan Firebase satu kali sebelum merilis atau menerapkan aplikasi. Setelah konfigurasi
disediakan di `js/config/firebase-config.js`, pengguna cukup menekan **Masuk dengan Google**; mereka tidak perlu
membuat project, memasukkan kode, atau memahami Firebase.

Firebase Web config memang ditujukan untuk aplikasi web publik. Jangan pernah menambahkan service-account key
atau private key ke repository/browser. Lindungi data pengguna dengan Authentication, domain yang diizinkan,
dan Firestore Rules di bawah.

Aplikasi memakai **Firebase** (gratis untuk pemakaian pribadi) supaya bisa login dengan akun Google
dan data tersimpan otomatis di cloud, sama di HP dan laptop. Kira-kira 10 menit.

## 1. Buat project Firebase
1. Buka https://console.firebase.google.com dan login dengan akun Google Anda.
2. Klik **Create a project** (Buat project). Beri nama, misalnya `ragad-apps`. Google Analytics boleh dimatikan.

## 2. Aktifkan login Google
1. Di menu kiri: **Build → Authentication → Get started**.
2. Tab **Sign-in method** → pilih **Google** → **Enable** → pilih email dukungan → **Save**.
3. Tab **Settings → Authorized domains** → **Add domain** → isi `muhammadbudis.github.io` → **Add**.

## 3. Buat database
1. Menu kiri: **Build → Firestore Database → Create database**.
2. Pilih lokasi `asia-southeast2 (Jakarta)`, lalu **Start in production mode** → **Create**.
3. Buka tab **Rules**, ganti seluruh isinya dengan aturan di bawah, lalu **Publish**.
   Aturan ini membatasi data pribadi ke pemilik akun. Data workspace keluarga hanya dapat diakses anggota
   yang tercatat sebagai anggota; undangan dibatasi ke alamat email Google yang dituju.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function familyPath(familyId) {
      return /databases/$(database)/documents/families/$(familyId);
    }
    function familyMember(familyId) {
      return signedIn() && exists(/databases/$(database)/documents/families/$(familyId)/members/$(request.auth.uid));
    }
    function familyOwner(familyId) {
      return familyMember(familyId) &&
        get(/databases/$(database)/documents/families/$(familyId)/members/$(request.auth.uid)).data.role == 'owner';
    }
    function validInvite(familyId, inviteId) {
      let invite = get(/databases/$(database)/documents/familyInvites/$(inviteId));
      return signedIn() && exists(familyPath(familyId)) && invite.exists() &&
        invite.data.familyId == familyId && invite.data.status == 'pending' &&
        invite.data.email == request.auth.token.email;
    }
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /families/{familyId} {
      allow create: if signedIn() && request.resource.data.ownerUid == request.auth.uid;
      allow read: if familyMember(familyId);
      allow update, delete: if familyOwner(familyId);
      match /members/{memberUid} {
        allow read: if memberUid == request.auth.uid || familyMember(familyId);
        allow create: if signedIn() && memberUid == request.auth.uid &&
          request.resource.data.uid == request.auth.uid &&
          ((request.resource.data.role == 'owner' &&
            getAfter(familyPath(familyId)).data.ownerUid == request.auth.uid) ||
           (request.resource.data.role == 'member' && 'inviteId' in request.resource.data &&
            validInvite(familyId, request.resource.data.inviteId)));
        allow update: if false;
        allow delete: if (familyOwner(familyId) &&
          get(/databases/$(database)/documents/families/$(familyId)).data.ownerUid != memberUid) ||
          (signedIn() && memberUid == request.auth.uid && resource.data.role == 'member');
      }
      match /transactions/{transactionId} {
        allow read, delete: if familyMember(familyId);
        allow create, update: if familyMember(familyId) &&
          (!('privacy' in request.resource.data) || request.resource.data.privacy == 'shared');
      }
      match /meta/{documentId} {
        allow read, write: if familyMember(familyId);
      }
    }
    match /familyInvites/{inviteId} {
      allow get: if signedIn() &&
        (request.auth.token.email == resource.data.email || familyOwner(resource.data.familyId));
      allow list: if signedIn() && familyOwner(resource.data.familyId);
      allow create: if signedIn() && familyOwner(request.resource.data.familyId) &&
        request.resource.data.invitedBy == request.auth.uid &&
        request.resource.data.status == 'pending' &&
        request.resource.data.email is string &&
        request.resource.data.familyName is string &&
        request.resource.data.keys().hasOnly(['familyId', 'familyName', 'email', 'status', 'invitedBy', 'createdAt']);
      allow update: if signedIn() &&
        ((familyOwner(resource.data.familyId) && resource.data.status == 'pending' &&
          request.resource.data.status == 'revoked' &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])) ||
         (request.auth.token.email == resource.data.email && resource.data.status == 'pending' &&
          request.resource.data.status == 'accepted' &&
          request.resource.data.acceptedUid == request.auth.uid &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'acceptedUid', 'acceptedAt'])));
      allow delete: if familyOwner(resource.data.familyId) && resource.data.status == 'pending';
    }
    match /pushUsers/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## 4. Ambil konfigurasi web
1. Klik ikon ⚙ di samping **Project Overview** → **Project settings**.
2. Di bagian **Your apps**, klik ikon **</>** (Web). Beri nama `web`, **jangan** centang Hosting, lalu **Register app**.
3. Salin bagian `const firebaseConfig = { ... }`.

## 5. Masukkan ke aplikasi
1. Pemilik aplikasi memasukkan konfigurasi ini ke `js/config/firebase-config.js` sebelum deploy.
2. Isi objek `firebaseConfig`:
   ```js
   export const firebaseConfig = {
     apiKey: '...',
     authDomain: '...firebaseapp.com',
     projectId: '...',
     storageBucket: '...',
     messagingSenderId: '...',
     appId: '...',
   };
   ```
   (isi sesuai yang Anda salin; `apiKey` Firebase memang aman dipasang di aplikasi web, yang menjaga data adalah aturan di langkah 3).
3. Pastikan Google sign-in aktif, domain publik terdaftar, dan Firestore Rules sudah dipublikasikan.
4. Deploy aplikasi. Setelah itu pengguna cukup menekan **Masuk dengan Google**.

Data yang sudah ada tetap pribadi di akun Anda. Membuat workspace keluarga memulai ruang data bersama yang kosong;
data pribadi lama tidak disalin. Data baru di workspace tersebut dibagikan dengan anggota, kecuali transaksi atau
dompet yang ditandai pribadi. Perubahan pribadi tetap di akun pemilik.

Cache lokal dipisah per akun Google dan per workspace keluarga. Data lokal lama pada perangkat akan diklaim oleh
akun Google pertama yang login setelah pembaruan ini; akun lain tidak mewarisi cache tersebut.
Cache workspace keluarga versi lama hanya membawa transaksi dan metadata bersama ke ruang keluarga baru; transaksi
dan dompet yang ditandai pribadi tidak ikut dipindahkan.
