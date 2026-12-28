// Isolated Firestore emulator only. Production rules are NOT read or modified.
// Compose new scoped fragment with synthetic owner-only private fixture paths.
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,Timestamp,setLogLevel}=require('firebase/firestore');
const {readFileSync}=require('node:fs'),{join}=require('node:path'),{randomUUID}=require('node:crypto');
const fixture=readFileSync(join(__dirname,'../firebase/shared-wallet-v1.rules.fragment'),'utf8');
const rules="rules_version = '2'; service cloud.firestore { match /databases/{database}/documents {\n"+
  // Synthetic private data baseline, not the actual Ragad deployment rules.
  "match /users/{uid}/{path=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }\n"+
  fixture+"\n} }";
const wid=randomUUID(),wallet='sharedWalletsV1/'+wid;
const member=uid=>wallet+'/members/'+uid, access=uid=>'sharedWalletAccessV1/'+uid, inv=id=>wallet+'/invites/'+id, entry=id=>wallet+'/entries/'+id;
const mail=uid=>uid+'@example.test';
const owner='owner',partner='partner',outsider='outsider';
const memberDoc=(uid,role,inviteId)=>({uid,email:mail(uid),role,joinedAt:serverTimestamp(),...(inviteId?{inviteId}:{})});
const accessDoc=role=>({walletId:wid,role,joinedAt:serverTimestamp()});
const invDoc=(email,expiresAt=Timestamp.fromMillis(Date.now()+6*86400000))=>({walletName:'Family fixture',invitedEmail:email,invitedBy:owner,status:'pending',createdAt:serverTimestamp(),expiresAt});
const entryDoc=(uid,change={})=>({kind:'income',amount:300000,note:'Fixture',date:'2026-12-28',authorUid:uid,currency:'IDR',createdAt:serverTimestamp(),...change});
function makeWallet(db,id=wid,uid=owner){
  const base='sharedWalletsV1/'+id,batch=writeBatch(db);
  batch.set(doc(db,base),{name:'Family fixture',schema:1,ownerUid:uid,createdAt:serverTimestamp()});
  batch.set(doc(db,base+'/members/'+uid),memberDoc(uid,'owner'));
  batch.set(doc(db,access(uid)),{walletId:id,role:'owner',joinedAt:serverTimestamp()});
  return batch.commit();
}
function accept(db,uid,code,change={}){
  const batch=writeBatch(db);
  batch.set(doc(db,member(uid)),{...memberDoc(uid,'member',code),...change});
  batch.set(doc(db,access(uid)),accessDoc('member'));
  batch.update(doc(db,inv(code)),{status:'accepted',acceptedUid:uid,acceptedAt:serverTimestamp()});
  return batch.commit();
}
function remove(db,uid){
  const batch=writeBatch(db);
  batch.delete(doc(db,member(uid)));batch.delete(doc(db,access(uid)));return batch.commit();
}
(async()=>{
  setLogLevel('silent');
  const env=await initializeTestEnvironment({
    projectId:'demo-ragad-shared-wallet',
    firestore:{host:'127.0.0.1',port:Number(process.env.RAGAD_SHARED_WALLET_EMULATOR_PORT||18587),rules}
  });
  try{
    const db=uid=>env.authenticatedContext(uid,{email:mail(uid),email_verified:true}).firestore();
    const a=db(owner),b=db(partner),c=db(outsider);
    const guest=env.unauthenticatedContext().firestore();
    const unverified=env.authenticatedContext('unverified',{email:mail(partner),email_verified:false}).firestore();
    const alias=env.authenticatedContext('alias',{email:mail(partner),email_verified:true}).firestore();
    await assertFails(setDoc(doc(a,wallet),{name:'Family fixture',schema:1,ownerUid:owner,createdAt:serverTimestamp()}));
    await assertFails(makeWallet(guest));
    await assertFails(makeWallet(unverified,wid,'unverified'));
    await assertSucceeds(makeWallet(a));
    await assertFails(makeWallet(a,randomUUID()));
    await assertFails(updateDoc(doc(a,wallet),{ownerUid:partner}));
    await assertFails(deleteDoc(doc(a,wallet)));
    await assertSucceeds(getDoc(doc(a,wallet)));
    for(const client of [b,c,guest,unverified]) {
      await assertFails(getDoc(doc(client,wallet)));
      await assertFails(getDocs(collection(client,wallet+'/entries')));
      await assertFails(setDoc(doc(client,entry(randomUUID())),entryDoc(partner)));
    }
    await assertSucceeds(setDoc(doc(a,'users/owner/transactions/private-fixture'),{note:'private'}));
    await assertSucceeds(setDoc(doc(b,'users/partner/transactions/private-fixture'),{note:'private'}));
    const code=randomUUID(),expired=randomUUID(),revoked=randomUUID();
    await assertFails(setDoc(doc(b,inv(code)),invDoc(mail(partner))));
    await assertFails(setDoc(doc(a,inv(randomUUID())),invDoc(mail(owner))));
    await assertFails(setDoc(doc(a,inv(randomUUID())),invDoc(mail(partner),Timestamp.fromMillis(Date.now()-60000))));
    await assertFails(setDoc(doc(a,inv(randomUUID())),invDoc(mail(partner),Timestamp.fromMillis(Date.now()+9*86400000))));
    await assertSucceeds(setDoc(doc(a,inv(code)),invDoc(mail(partner))));
    await assertSucceeds(setDoc(doc(a,inv(revoked)),invDoc(mail(partner))));
    await assertSucceeds(updateDoc(doc(a,inv(revoked)),{status:'revoked',revokedAt:serverTimestamp()}));
    await env.withSecurityRulesDisabled(async context=>{
      await setDoc(doc(context.firestore(),inv(expired)),{...invDoc(mail(partner),Timestamp.fromMillis(Date.now()-60000)),createdAt:Timestamp.now()});
    });
    for(const client of [c,guest,unverified])await assertFails(getDoc(doc(client,inv(code))));
    await assertSucceeds(getDoc(doc(b,inv(code))));
    await assertFails(getDocs(collection(b,wallet+'/invites')));
    await assertFails(setDoc(doc(b,member(partner)),memberDoc(partner,'member',code)));
    await assertFails(setDoc(doc(a,member(partner)),memberDoc(partner,'member',code)));
    await assertFails(setDoc(doc(b,access(partner)),accessDoc('member')));
    await assertFails(updateDoc(doc(b,inv(code)),{status:'accepted',acceptedUid:partner,acceptedAt:serverTimestamp()}));
    await assertFails(accept(c,outsider,code));
    await assertFails(accept(b,partner,expired));
    await assertFails(accept(b,partner,revoked));
    await assertFails(accept(b,partner,code,{role:'owner'}));
    const ownerEntry=entry(randomUUID()),memberEntry=entry(randomUUID());
    await assertSucceeds(setDoc(doc(a,ownerEntry),entryDoc(owner)));
    for(const change of [{amount:0},{amount:-1},{amount:1.5},{amount:1000000000001},{kind:'transfer'},{currency:'USD'},{authorUid:partner},{privateWallet:'leak'}]){
      await assertFails(setDoc(doc(a,entry(randomUUID())),entryDoc(owner,change)));
    }
    await assertSucceeds(accept(b,partner,code));
    await assertFails(accept(alias,'alias',code),'Invitation is single use, even for the same verified email');
    await assertSucceeds(getDoc(doc(b,wallet)));
    await assertSucceeds(getDoc(doc(b,ownerEntry)));
    await assertSucceeds(getDocs(collection(b,wallet+'/entries')));
    await assertFails(getDocs(collection(b,wallet+'/members')));
    await assertFails(getDoc(doc(b,member(owner))));
    await assertSucceeds(getDoc(doc(b,member(partner))));
    await assertFails(getDoc(doc(a,access(partner))));
    await assertFails(getDoc(doc(b,'users/owner/transactions/private-fixture')));
    await assertFails(setDoc(doc(b,'users/owner/meta/state'),{test:true}));
    await assertFails(getDoc(doc(a,'users/partner/transactions/private-fixture')));
    await assertSucceeds(setDoc(doc(b,memberEntry),entryDoc(partner)));
    await assertSucceeds(getDoc(doc(a,memberEntry)));
    await assertFails(updateDoc(doc(b,memberEntry),{amount:1}));
    await assertFails(deleteDoc(doc(a,memberEntry)));
    await assertFails(deleteDoc(doc(b,ownerEntry)));
    await assertSucceeds(deleteDoc(doc(b,memberEntry)));
    await assertFails(deleteDoc(doc(a,member(partner))));
    await assertFails(deleteDoc(doc(b,access(partner))));
    await assertFails(remove(c,partner));
    await assertFails(remove(a,owner));
    await assertSucceeds(remove(a,partner));
    await assertFails(getDoc(doc(b,wallet)));
    await assertFails(getDoc(doc(b,ownerEntry)));
    await assertFails(getDocs(collection(b,wallet+'/entries')));
    await assertFails(setDoc(doc(b,entry(randomUUID())),entryDoc(partner)));
    await assertFails(accept(b,partner,code));
    const again=randomUUID();
    await assertSucceeds(setDoc(doc(a,inv(again)),invDoc(mail(partner))));
    await assertSucceeds(accept(b,partner,again));
    await assertSucceeds(remove(b,partner));
    await assertFails(getDoc(doc(b,ownerEntry)));
    await assertSucceeds(getDoc(doc(b,'users/partner/transactions/private-fixture')));
    await assertSucceeds(getDoc(doc(a,ownerEntry)));
    console.log('PASS: shared wallet Firestore rules reject unauthenticated, spoofed identity, cross-account private data, partial membership writes, expired/revoked/replayed invites, price tampering, and revoked access.');
  } finally {await env.cleanup();}
})().catch(error=>{console.error('Shared wallet emulator rule tests failed:',error.message);process.exitCode=1;});
