// Keep a single Firestore listener from initial server snapshot through live updates.
// Cached or pending snapshots can be incomplete; never use one as a replacement ledger.
export function authoritative(snapshot) {
  return !!snapshot?.metadata && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
}
export function observeInitial(subscribe) {
  let resolveFirst, rejectFirst, firstSeen=false, stopped=false, cancel=null, resume=null, latest=null, revision=0, failure=null;
  const first=new Promise((resolve,reject)=>{resolveFirst=resolve;rejectFirst=reject;});
  function receive(snapshot) {
    if(stopped)return;
    if(!latest || typeof snapshot.docChanges!=='function' || snapshot.docChanges().length) revision++;
    latest={snapshot,revision};
    if(!firstSeen&&authoritative(snapshot)){firstSeen=true;resolveFirst(snapshot);}
    if(resume)resume(latest);
  }
  function fail(error){
    if(stopped)return;
    failure=error;
    if(!firstSeen)rejectFirst(error);
    if(resume)resume(null,error);
  }
  try{cancel=subscribe(receive,fail);}catch(error){fail(error);}
  return {
    first,
    start(listener){if(stopped)return;resume=listener;if(failure)listener(null,failure);else if(latest)listener(latest);},
    stop(){if(stopped)return;stopped=true;resume=null;if(!firstSeen)rejectFirst(Object.assign(Error('session_changed'),{code:'session_changed'}));if(typeof cancel==='function')cancel();}
  };
}
