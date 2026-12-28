// Server-only Firestore adapter shared by HTTPS staging and the localhost poller.
export function telegramFirestoreStore(db){
  const draftQuery=(uid,linkId)=>db.collection('ragadTelegramDrafts/'+uid+'/ragadTelegramPending').where('linkId','==',linkId);
  return {
    run(fn){return db.runTransaction(raw=>fn({
      async get(path){const s=await raw.get(db.doc(path));return s.exists?s.data():null;},
      set(path,data){raw.set(db.doc(path),data);},
      create(path,data){raw.create(db.doc(path),data);},
      delete(path){raw.delete(db.doc(path));},
    }));},
    async drafts(uid,linkId){return (await draftQuery(uid,linkId).limit(250).get()).docs.map(d=>d.data());},
    async eraseDrafts(uid,linkId){
      // Revocation itself is atomic; physical cleanup retries up to bounded batches.
      // Even on temporary cleanup failure old link drafts cannot be listed or approved.
      for(let n=0;n<12;n++){
        const docs=(await draftQuery(uid,linkId).limit(200).get()).docs;
        if(!docs.length)return;
        const batch=db.batch();for(const d of docs)batch.delete(d.ref);await batch.commit();
      }
      throw new Error('cleanup_limit');
    },
  };
}
