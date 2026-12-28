// Shared-wallet v1 service. Never copies personal ledger or reads its collections.
// Uses authenticated Firestore REST, not the SDK's persistent local cache.
export const SHARED_WALLET_RULES_READY = false; // Set true only after reviewed rules are deployed and verified.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
const EMA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX = 1_000_000_000_000;
const wallet = id => ['sharedWalletsV1',id];
const members = id => [...wallet(id),'members'];
const invites = id => [...wallet(id),'invites'];
const entries = id => [...wallet(id),'entries'];
const access = uid => ['sharedWalletAccessV1',uid];
const assertId = id => {if(typeof id!=='string'||!UUID.test(id))throw Error('invalid-id'); return id;};
const normalizeEmail = value => {const email=String(value||'').trim().toLowerCase();if(email.length>254||!EMA.test(email))throw Error('invalid-email');return email;};
export function validateSharedEntry(raw) {
  const kind=raw?.kind, amount=Number(raw?.amount), note=String(raw?.note||'').trim(), date=String(raw?.date||'');
  if(!['income','expense'].includes(kind)||!Number.isSafeInteger(amount)||amount<1||amount>MAX||note.length>160)throw Error('invalid-entry');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('invalid-date');
  const parsed=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==date)throw Error('invalid-date');
  return {kind,amount,note,date};
}
export function splitInviteCode(value) {
  const parts=String(value||'').trim().split('.');
  if(parts.length!==2)throw Error('invalid-invite');
  return {walletId:assertId(parts[0]),inviteId:assertId(parts[1])};
}
export function sharedWalletSummary(items,partial=false) {
  let incoming=0,outgoing=0;
  for(const item of items) {
    const n=Number(item.amount);
    if(!Number.isSafeInteger(n)||n<1||n>MAX||!['income','expense'].includes(item.kind)) throw Error('invalid-entry');
    if(item.kind==='income')incoming+=n;else outgoing+=n;
  }
  if(!Number.isSafeInteger(incoming)||!Number.isSafeInteger(outgoing))throw Error('too-many-entries');
  return {income:incoming,expense:outgoing,balance:partial?null:incoming-outgoing,partial};
}

const timestamp = value => ({timestampValue:new Date(value).toISOString()});
function encode(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key,value])=>{
    if(typeof value==='string')return [key,{stringValue:value}];
    if(Number.isSafeInteger(value))return [key,{integerValue:String(value)}];
    if(value?.timestampValue)return [key,value];
    throw Error('invalid-field');
  }));
}
function decode(doc) {
  if(!doc?.name||typeof doc.fields!=='object')throw Error('invalid-doc');
  const value=Object.fromEntries(Object.entries(doc.fields).map(([key,v])=>{
    if(Object.hasOwn(v,'stringValue'))return [key,v.stringValue];
    if(Object.hasOwn(v,'integerValue'))return [key,Number(v.integerValue)];
    if(Object.hasOwn(v,'timestampValue'))return [key,v.timestampValue];
    return [key,null];
  }));
  return {...value,id:doc.name.split('/').at(-1)};
}
function nameText(value){const name=String(value||'').trim();if(!name||name.length>60)throw Error('invalid-name');return name;}

// caller passes the Firebase Auth user, never a user-supplied UID or a browser-supplied token.
// send is injectable only for isolated tests; normal app uses fetch.
export function createSharedWalletClient({projectId,user,isCurrent=()=>true,send=fetch,id=()=>crypto.randomUUID(),now=()=>Date.now()}) {
  if(!/^[a-z0-9-]{4,40}$/.test(projectId||'')||!user?.emailVerified||!UID.test(user.uid||'')||typeof user.getIdToken!=='function')throw Error('verified-account-required');
  const uid=user.uid,email=normalizeEmail(user.email);
  const resource='projects/'+projectId+'/databases/(default)/documents';
  const origin='https://firestore.googleapis.com/v1/'+resource;
  const path=parts=>'/'+parts.map(x=>encodeURIComponent(x)).join('/');
  const docName=parts=>resource+'/'+parts.join('/');
  const ensure=()=>{if(!isCurrent(user))throw Error('account-changed');};
  const codeError=status=>Object.assign(new Error(status===403?'permission-denied':'shared-wallet-unavailable'),{status});
  async function request(suffix,{method='GET',body,missing=false}={}) {
    ensure();
    const token=await user.getIdToken();
    ensure();
    if(typeof token!=='string'||!token)throw Error('verified-account-required');
    const response=await send(origin+suffix,{
      method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(12000)
    });
    ensure();
    if(missing&&response.status===404)return null;
    if(!response.ok)throw codeError(response.status);
    const result=await response.json();
    ensure();
    return result;
  }
  async function get(ref) {
    const data=await request(path(ref),{missing:true});return data?decode(data):null;
  }
  async function list(ref,limit=1000) {
    let all=[],token;
    do {
      const query=new URLSearchParams({pageSize:String(Math.min(100,limit-all.length))});
      if(token)query.set('pageToken',token);
      const value=await request(path(ref)+'?'+query.toString());
      const page=(value.documents||[]).map(decode);
      all.push(...page);
      token=typeof value.nextPageToken==='string'&&value.nextPageToken?value.nextPageToken:null;
      if(all.length>=limit||(!page.length&&token))break;
    }while(token);
    return {docs:all.slice(0,limit),partial:!!token||all.length>limit};
  }
  const create=(ref,fields,serverFields)=>({
    update:{name:docName(ref),fields:encode(fields)},currentDocument:{exists:false},
    ...(serverFields?.length?{updateTransforms:serverFields.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}:{})
  });
  const patch=(ref,fields,serverFields)=>({
    update:{name:docName(ref),fields:encode(fields)},updateMask:{fieldPaths:Object.keys(fields)},
    currentDocument:{exists:true},updateTransforms:serverFields.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))
  });
  const remove=ref=>({delete:docName(ref),currentDocument:{exists:true}});
  const commit=writes=>request(':commit',{method:'POST',body:{writes}});
  async function membership() {
    const index=await get(access(uid));
    if(!index)return null;
    assertId(index.walletId);
    const member=await get([...members(index.walletId),uid]);
    if(!member||member.uid!==uid||member.role!==index.role||!['owner','member'].includes(member.role))throw Error('permission-denied');
    return {walletId:index.walletId,role:member.role};
  }
  async function expectMember(role) {
    const member=await membership();
    if(!member||role&&member.role!==role)throw Error('permission-denied');
    return member;
  }
  async function load() {
    const current=await membership();
    if(!current)return null;
    const walletId=current.walletId;
    const meta=await get(wallet(walletId));
    if(!meta||meta.id!==walletId)throw Error('permission-denied');
    const ledger=await list(entries(walletId));
    const [roster,pending]=current.role==='owner'?await Promise.all([list(members(walletId),100),list(invites(walletId),100)]):[{docs:[]},{docs:[]}];
    // Revalidate after reads so revoked sessions cannot keep a delayed response on-screen.
    const after=await expectMember(current.role);
    if(after.walletId!==walletId)throw Error('permission-denied');
    ledger.docs.sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt).localeCompare(String(a.createdAt))||b.id.localeCompare(a.id));
    return {wallet:meta,role:current.role,uid,entries:ledger.docs,summary:sharedWalletSummary(ledger.docs,ledger.partial),members:roster.docs,
      invites:pending.docs.filter(invite=>invite.status==='pending'&&Date.parse(invite.expiresAt)>now()),rosterPartial:roster.partial||pending.partial};
  }
  async function createWallet(name) {
    if(await membership())throw Error('already-member');
    const walletId=assertId(id());
    await commit([
      create(wallet(walletId),{name:nameText(name),ownerUid:uid,schema:1},['createdAt']),
      create([...members(walletId),uid],{uid,email,role:'owner'},['joinedAt']),
      create(access(uid),{walletId,role:'owner'},['joinedAt'])
    ]);
    return walletId;
  }
  async function createInvite(rawEmail) {
    const {walletId}=await expectMember('owner'),invitedEmail=normalizeEmail(rawEmail);
    if(invitedEmail===email)throw Error('self-invite');
    const meta=await get(wallet(walletId));
    const inviteId=assertId(id());
    // Six days gives room for client/server clock skew under the server's seven-day maximum.
    await commit([create([...invites(walletId),inviteId],{
      walletName:nameText(meta.name),invitedEmail,invitedBy:uid,status:'pending',expiresAt:timestamp(now()+6*86400000)
    },['createdAt'])]);
    return walletId+'.'+inviteId;
  }
  async function inspectInvite(code) {
    if(await membership())throw Error('already-member');
    const {walletId,inviteId}=splitInviteCode(code);
    const invite=await get([...invites(walletId),inviteId]);
    if(!invite||invite.invitedEmail!==email||invite.status!=='pending'||!(Date.parse(invite.expiresAt)>now()))throw Error('invalid-invite');
    return {walletId,inviteId,name:nameText(invite.walletName),expiresAt:invite.expiresAt};
  }
  async function acceptInvite(code) {
    const {walletId,inviteId}=await inspectInvite(code);
    await commit([
      create([...members(walletId),uid],{uid,email,role:'member',inviteId},['joinedAt']),
      create(access(uid),{walletId,role:'member'},['joinedAt']),
      patch([...invites(walletId),inviteId],{status:'accepted',acceptedUid:uid},['acceptedAt'])
    ]);
    return walletId;
  }
  async function revokeInvite(inviteId) {
    const {walletId}=await expectMember('owner');assertId(inviteId);
    await commit([patch([...invites(walletId),inviteId],{status:'revoked'},['revokedAt'])]);
  }
  async function removeMember(memberUid) {
    const {walletId}=await expectMember('owner');
    if(!UID.test(memberUid||'')||memberUid===uid)throw Error('permission-denied');
    await commit([remove([...members(walletId),memberUid]),remove(access(memberUid))]);
  }
  async function leave() {
    const {walletId}=await expectMember('member');
    await commit([remove([...members(walletId),uid]),remove(access(uid))]);
  }
  async function addEntry(raw) {
    const {walletId}=await expectMember();
    const entry=validateSharedEntry(raw),entryId=assertId(id());
    await commit([create([...entries(walletId),entryId],{...entry,authorUid:uid,currency:'IDR'},['createdAt'])]);
    return entryId;
  }
  async function deleteEntry(entryId) {
    const {walletId}=await expectMember();assertId(entryId);
    const entry=await get([...entries(walletId),entryId]);
    if(entry?.authorUid!==uid)throw Error('permission-denied');
    await commit([remove([...entries(walletId),entryId])]);
  }
  return {load,createWallet,createInvite,inspectInvite,acceptInvite,revokeInvite,removeMember,leave,addEntry,deleteEntry};
}
