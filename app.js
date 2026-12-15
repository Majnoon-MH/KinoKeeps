// Injected by the Capacitor-only bridge bundle before this script in Android builds.
const Filesystem=window.FrameFilesystem||null;
const Directory=window.FrameFilesystemDirectory||{Data:'DATA'};
const Encoding=window.FrameFilesystemEncoding||{UTF8:'utf8'};

const DB_NAME='frame-personal-archive';
const DB_VERSION=2;
const STATUS={watchlist:'برای تماشا',watching:'در حال تماشا',watched:'تماشا شده',paused:'متوقف‌شده',ended:'پایان‌یافته'};
const TYPE={movie:'فیلم',tv:'سریال'};
const PAGE_SIZE=40;
const ARCHIVE_DIR='KinoKeepsArchive';
const LEGACY_ARCHIVE_DIR='FrameArchive';
let archiveFolderMigrationDone=false;
const STATUS_TO_CODE={watchlist:'w',watching:'g',watched:'d',paused:'p',ended:'e'};
const CODE_TO_STATUS={w:'watchlist',g:'watching',d:'watched',p:'paused',e:'ended'};
const COMPACT_FIELDS={id:'i',title:'t',mediaType:'k',status:'s',year:'y',season:'n',episode:'e',userRating:'r',tmdbRating:'q',overview:'v',posterPath:'p',posterUrl:'u',tmdbId:'b',imdbId:'x',isAnime:'a',genres:'g',originalTitle:'o',originalLanguage:'l',addedAt:'c',updatedAt:'d'};
const COMPACT_REVERSE=Object.fromEntries(Object.entries(COMPACT_FIELDS).map(([k,v])=>[v,k]));
const FRAME_SECTIONS={
 'movies-to-watch':{mediaType:'movie',status:'watchlist'},
 'series-to-watch':{mediaType:'tv',status:'watchlist'},
 'currently-watching':{mediaType:'tv',status:'watching'},
 'watched-movies':{mediaType:'movie',status:'watched'},
 'paused-series':{mediaType:'tv',status:'paused'},
 'ended-series':{mediaType:'tv',status:'ended'}
};
let db,items=[],activeView='all',layout='grid',limit=PAGE_SIZE,editingId=null;
let settings={tmdbToken:'',tmdbLanguage:'fa-IR'};
let cloudUser=null,cloudAccountMismatch=false,cloudAuthUnsubscribe=null,cloudLibraryUnsubscribe=null,cloudQueue=Promise.resolve(),cloudSyncPending=false,cloudSyncInProgress=false;
let enrichQueue=[],enrichIndex=0,nativeChangeCount=0,nativeBackupReady=false,nativeWarningShown=false,nativeWriteQueue=Promise.resolve();
const NATIVE_COMPACT_AFTER=100;
const $=id=>document.getElementById(id);
const faNum=n=>Number(n||0).toLocaleString('fa-IR');
const safe=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yearOf=item=>item.year||'';

function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('items'))d.createObjectStore('items',{keyPath:'id'});if(!d.objectStoreNames.contains('deletions'))d.createObjectStore('deletions',{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function txStore(mode='readonly'){return db.transaction('items',mode).objectStore('items');}
function getAll(){return new Promise((resolve,reject)=>{const r=txStore().getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});}
function getAllDeletions(){return new Promise((resolve,reject)=>{const r=db.transaction('deletions','readonly').objectStore('deletions').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});}
function normalizeItem(x){return {id:x.id||crypto.randomUUID(),title:String(x.title||'بدون نام').trim(),mediaType:x.mediaType==='movie'?'movie':'tv',status:STATUS[x.status]?x.status:'watchlist',year:Number(x.year)||null,season:Number.isFinite(Number(x.season))&&x.season!==null&&x.season!==''?Number(x.season):null,episode:Number.isFinite(Number(x.episode))&&x.episode!==null&&x.episode!==''?Number(x.episode):null,userRating:x.userRating==null||x.userRating===''?null:Number(x.userRating),tmdbRating:x.tmdbRating==null||x.tmdbRating===''?null:Number(x.tmdbRating),overview:x.overview||'',posterPath:x.posterPath||'',posterUrl:x.posterUrl||'',tmdbId:x.tmdbId||null,imdbId:x.imdbId||null,isAnime:Boolean(x.isAnime),genres:Array.isArray(x.genres)?x.genres:[],originalTitle:x.originalTitle||'',originalLanguage:x.originalLanguage||'',addedAt:x.addedAt||new Date().toISOString(),updatedAt:x.updatedAt||new Date().toISOString()};}
function compactItem(item){const out={};for(const [field,key] of Object.entries(COMPACT_FIELDS)){let value=item[field];if(field==='mediaType')value=value==='movie'?'m':'t';if(field==='status')value=STATUS_TO_CODE[value]||'w';if(field==='isAnime')value=value?1:0;if(value!==null&&value!==undefined&&value!==''&&!(Array.isArray(value)&&!value.length))out[key]=value;}return out;}
function expandCompact(data){const out={};for(const [key,value] of Object.entries(data||{})){const field=COMPACT_REVERSE[key];if(!field)continue;out[field]=field==='mediaType'?(value==='m'?'movie':'tv'):field==='status'?(CODE_TO_STATUS[value]||'watchlist'):field==='isAnime'?Boolean(value):value;}return normalizeItem(out);}
function compactPatch(item,previous){const a=compactItem(item),b=compactItem(previous),patch={};for(const key of new Set([...Object.keys(a),...Object.keys(b)])){if(JSON.stringify(a[key])!==JSON.stringify(b[key]))patch[key]=Object.prototype.hasOwnProperty.call(a,key)?a[key]:null;}return patch;}
function expandPatch(patch){const out={};for(const [key,value] of Object.entries(patch||{})){const field=COMPACT_REVERSE[key];if(!field)continue;out[field]=field==='mediaType'?(value==='m'?'movie':'tv'):field==='status'?(CODE_TO_STATUS[value]||'watchlist'):field==='isAnime'?Boolean(value):value;}return out;}
function nativeMode(){if(window.frameNative)return 'electron';if(window.Capacitor?.isNativePlatform?.()&&Filesystem)return 'capacitor';return 'web';}
async function ensureCapacitorFolder(){
 try{await Filesystem.mkdir({path:ARCHIVE_DIR,directory:Directory.Data,recursive:true});}catch(error){if(!String(error?.message||error).toLowerCase().includes('exist'))throw error;}
 if(archiveFolderMigrationDone)return;
 archiveFolderMigrationDone=true;
 try{
  const legacy=await Filesystem.readdir({path:LEGACY_ARCHIVE_DIR,directory:Directory.Data});
  const current=await Filesystem.readdir({path:ARCHIVE_DIR,directory:Directory.Data}).catch(()=>({files:[]}));
  const currentNames=new Set((current.files||[]).map(x=>x.name));
  for(const entry of legacy.files||[]){
   if(!['snapshot.json','changes.ndjson'].includes(entry.name)||currentNames.has(entry.name))continue;
   const old=await Filesystem.readFile({path:`${LEGACY_ARCHIVE_DIR}/${entry.name}`,directory:Directory.Data,encoding:Encoding.UTF8});
   await Filesystem.writeFile({path:`${ARCHIVE_DIR}/${entry.name}`,directory:Directory.Data,data:old.data,encoding:Encoding.UTF8,recursive:true});
  }
 }catch(error){if(!String(error?.message||error).toLowerCase().includes('not found'))console.warn('Legacy KinoKeeps archive migration:',error);}
}
async function capRead(path){try{const result=await Filesystem.readFile({path:`${ARCHIVE_DIR}/${path}`,directory:Directory.Data,encoding:Encoding.UTF8});return typeof result.data==='string'?result.data:null;}catch{return null;}}
async function nativeLoadArchive(){const mode=nativeMode();if(mode==='electron')return window.frameNative.loadArchive();if(mode==='capacitor'){await ensureCapacitorFolder();const snapshotText=await capRead('snapshot.json'),events=await capRead('changes.ndjson')||'';let snapshot=null;try{snapshot=JSON.parse(snapshotText||'null');}catch(error){console.warn('KinoKeeps snapshot JSON is damaged; attempting event recovery:',error);}return {snapshot,events,hasSnapshot:Array.isArray(snapshot)||Array.isArray(snapshot?.items),location:'فضای داخلی برنامه / KinoKeepsArchive'};}return {snapshot:null,events:'',hasSnapshot:false,location:'IndexedDB مرورگر'};}
async function nativeWriteSnapshot(list){const mode=nativeMode();if(mode==='web')return;const compact=list.map(compactItem),deletions=await getAllDeletions(),payload=JSON.stringify({version:2,items:compact,deletions});if(mode==='electron'){const result=await window.frameNative.writeSnapshot(payload);nativeChangeCount=0;return result;}await ensureCapacitorFolder();await Filesystem.writeFile({path:`${ARCHIVE_DIR}/snapshot.json`,directory:Directory.Data,data:payload,encoding:Encoding.UTF8,recursive:true});await Filesystem.writeFile({path:`${ARCHIVE_DIR}/changes.ndjson`,directory:Directory.Data,data:'',encoding:Encoding.UTF8,recursive:true});nativeChangeCount=0;}
async function nativeAppendEvent(event){const mode=nativeMode();if(mode==='web')return;if(mode==='electron'){const result=await window.frameNative.appendEvent(event);nativeChangeCount++;return result;}await ensureCapacitorFolder();const line=JSON.stringify(event)+'\n';try{await Filesystem.appendFile({path:`${ARCHIVE_DIR}/changes.ndjson`,directory:Directory.Data,data:line,encoding:Encoding.UTF8});}catch{await Filesystem.writeFile({path:`${ARCHIVE_DIR}/changes.ndjson`,directory:Directory.Data,data:line,encoding:Encoding.UTF8,recursive:true});}nativeChangeCount++;}
function queueNativeWrite(task){const result=nativeWriteQueue.then(task);nativeWriteQueue=result.catch(()=>{});return result;}
async function appendNativeEventAndCompact(event){if(!nativeBackupReady||nativeMode()==='web')return;return queueNativeWrite(async()=>{await nativeAppendEvent(event);if(nativeChangeCount>=NATIVE_COMPACT_AFTER){const current=await getAll();await nativeWriteSnapshot(current);}});}
async function writeNativeSnapshot(list){if(nativeMode()==='web')return;return queueNativeWrite(()=>nativeWriteSnapshot(list));}
async function nativeGetInfo(){const mode=nativeMode();if(mode==='electron')return window.frameNative.getInfo();if(mode==='capacitor')return {location:'فضای داخلی خصوصی برنامه / KinoKeepsArchive',canOpen:false};return {location:'IndexedDB همین مرورگر؛ برای فایل، از خروجی Markdown یا JSON استفاده کن.',canOpen:false};}
async function nativeOpenFolder(){if(nativeMode()==='electron')return window.frameNative.openFolder();toast('پوشهٔ داخلی Android از فایل‌منیجر عمومی قابل مرور نیست؛ از خروجی پشتیبان استفاده کن.');}
function replayNativeArchive(snapshot,eventsText){const sourceItems=Array.isArray(snapshot)?snapshot:(Array.isArray(snapshot?.items)?snapshot.items:[]);const map=new Map(sourceItems.map(x=>{const item=expandCompact(x);return [item.id,item];}));const deletions=new Map((Array.isArray(snapshot?.deletions)?snapshot.deletions:[]).filter(x=>x&&x.id).map(x=>[x.id,{id:x.id,updatedAt:x.updatedAt||new Date(0).toISOString()}]));for(const line of String(eventsText||'').split(/\r?\n/)){if(!line.trim())continue;try{const event=JSON.parse(line);if(event.o==='n'&&event.x){const item=expandCompact(event.x);map.set(item.id,item);deletions.delete(item.id);}else if(event.o==='p'&&event.i&&map.has(event.i)){map.set(event.i,normalizeItem({...map.get(event.i),...expandPatch(event.p)}));deletions.delete(event.i);}else if(event.o==='d'&&event.i){map.delete(event.i);deletions.set(event.i,{id:event.i,updatedAt:event.at||new Date().toISOString()});}}catch(error){console.warn('Skipped invalid KinoKeeps backup event:',error);}}return {items:[...map.values()],deletions:[...deletions.values()]};}
async function restoreNativeArchiveIfNeeded(){const mode=nativeMode();if(mode==='web'){nativeBackupReady=true;const info=await nativeGetInfo();const location=$('storage-location');if(location)location.textContent=`محل ذخیره: ${info.location}`;const open=$('open-storage-folder');if(open)open.disabled=true;return;}try{const stored=await nativeLoadArchive(),current=await getAll();nativeChangeCount=String(stored.events||'').split(/\r?\n/).filter(Boolean).length;if(current.length===0&&(stored.hasSnapshot||stored.events?.trim())){const recovered=replayNativeArchive(stored.snapshot,stored.events);if(recovered.items.length||recovered.deletions.length){await replaceAll(recovered.items,{deletions:recovered.deletions,skipCloud:true});if(recovered.items.length)toast(`${faNum(recovered.items.length)} عنوان از پوشهٔ پشتیبان بازیابی شد.`,'success');}}else if(current.length>0&&!stored.hasSnapshot&&!stored.events?.trim()){await nativeWriteSnapshot(current);}nativeBackupReady=true;if(current.length>0&&nativeChangeCount>=NATIVE_COMPACT_AFTER)await writeNativeSnapshot(await getAll());const info=await nativeGetInfo();const location=$('storage-location');if(location)location.textContent=`محل ذخیره: ${info.location}`;const open=$('open-storage-folder');if(open)open.disabled=!info.canOpen;}catch(error){console.warn('Native archive folder unavailable:',error);nativeBackupReady=false;if(!nativeWarningShown){toast('ذخیره محلی فعال است، اما پوشهٔ پشتیبان برنامه در دسترس نیست.','error');nativeWarningShown=true;}}}
async function persistNativeItem(item,previous){if(!nativeBackupReady||nativeMode()==='web')return;try{if(!previous)await appendNativeEventAndCompact({o:'n',at:new Date().toISOString(),x:compactItem(item)});else{const patch=compactPatch(item,previous);if(Object.keys(patch).length)await appendNativeEventAndCompact({o:'p',at:new Date().toISOString(),i:item.id,p:patch});}}catch(error){console.error('KinoKeeps backup write failed:',error);if(!nativeWarningShown){toast('تغییر در آرشیو ذخیره شد، اما ثبت فایل پشتیبان با خطا روبه‌رو شد.','error');nativeWarningShown=true;}}}
function enqueueCloudTask(task){const next=cloudQueue.then(task);cloudQueue=next.catch(error=>{console.error('KinoKeeps cloud task failed:',error);});return next;}
function putItem(item,options={}){return new Promise((resolve,reject)=>{const previous=items.find(x=>x.id===item.id)||null;item=normalizeItem({...item,updatedAt:options.fromCloud?(item.updatedAt||new Date().toISOString()):new Date().toISOString()});const tx=db.transaction(['items','deletions'],'readwrite'),r=tx.objectStore('items').put(item);tx.objectStore('deletions').delete(item.id);tx.oncomplete=async()=>{await persistNativeItem(item,previous);if(!options.fromCloud&&cloudUser&&!cloudAccountMismatch&&window.KinoKeepsFirebase){const uid=cloudUser.uid;enqueueCloudTask(async()=>{if(cloudUser?.uid===uid)await window.KinoKeepsFirebase.saveItem(uid,item);}).catch(()=>{});}resolve();};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('IndexedDB write aborted'));});}
function deleteItem(id,options={}){return new Promise((resolve,reject)=>{const deletedAt=options.updatedAt||new Date().toISOString();const tx=db.transaction(['items','deletions'],'readwrite'),r=tx.objectStore('items').delete(id);tx.objectStore('deletions').put({id,updatedAt:deletedAt});tx.oncomplete=async()=>{try{await appendNativeEventAndCompact({o:'d',at:deletedAt,i:id});}catch(error){console.error(error);}if(!options.fromCloud&&cloudUser&&!cloudAccountMismatch&&window.KinoKeepsFirebase){const uid=cloudUser.uid;enqueueCloudTask(async()=>{if(cloudUser?.uid===uid)await window.KinoKeepsFirebase.saveTombstone(uid,id,deletedAt);}).catch(()=>{});}resolve();};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('IndexedDB delete aborted'));});}
async function replaceAll(list,options={}){const normalized=list.map(normalizeItem);await new Promise((resolve,reject)=>{const tx=db.transaction(['items','deletions'],'readwrite'),store=tx.objectStore('items'),deletions=tx.objectStore('deletions');store.clear();normalized.forEach(x=>store.put(x));if(Array.isArray(options.deletions)){deletions.clear();options.deletions.forEach(x=>{if(x&&x.id)deletions.put({id:x.id,updatedAt:x.updatedAt||new Date().toISOString()});});}else if(options.clearDeletions){deletions.clear();}else{normalized.forEach(x=>deletions.delete(x.id));}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('IndexedDB replace aborted'));});if(nativeMode()!=='web'){try{await writeNativeSnapshot(normalized);nativeBackupReady=true;}catch(error){console.error('KinoKeeps snapshot write failed:',error);}}if(!options.skipCloud&&cloudUser)requestFullCloudSync();}

function cloudApi(){return window.KinoKeepsFirebase||null;}
function cloudDate(value){const n=Date.parse(value||'');return Number.isFinite(n)?n:0;}
function setCloudMessage(message,state='neutral'){
 const status=$('cloud-status');if(status){status.textContent=message;status.dataset.state=state;}
 const pill=$('cloud-status-pill');if(pill){const text=pill.querySelector('i');if(text)text.textContent=cloudUser?(state==='syncing'?'در حال همگام‌سازی':state==='error'?'خطای همگام‌سازی':'همگام‌سازی ابری'):'ذخیره محلی';pill.dataset.state=state;}
}
function renderCloudAccount(message){
 const api=cloudApi();const signIn=$('google-signin'),sync=$('cloud-sync'),signOut=$('google-signout'),account=$('cloud-account');
 if(!api?.configured){setCloudMessage('اتصال Firebase در این نسخه آماده نیست. پس از ساخت بسته برنامه دوباره تلاش کن.','error');if(signIn)signIn.disabled=true;return;}
 if(signIn)signIn.hidden=Boolean(cloudUser);if(sync)sync.hidden=!cloudUser||cloudAccountMismatch;if(signOut)signOut.hidden=!cloudUser;
 if(account){account.hidden=!cloudUser;account.textContent=cloudUser?`واردشده با ${cloudUser.displayName||cloudUser.email||'حساب Google'} · ${cloudUser.email||''}`:'';}
 setCloudMessage(message||(cloudUser?'حساب Google متصل است؛ در حال بررسی همگام‌سازی…':'آرشیو فعلاً فقط روی همین دستگاه ذخیره می‌شود.'),cloudUser?'syncing':'neutral');
}
function cloudSyncError(error){
 const code=error?.code||'';
 if(!navigator.onLine)return 'اتصال اینترنت برقرار نیست؛ آرشیو محلی در دسترس است و همگام‌سازی بعد از اتصال دوباره انجام می‌شود.';
 if(code==='permission-denied'||code==='firestore/permission-denied')return 'Firebase ورود را پذیرفته، اما قوانین Firestore هنوز اجازه دسترسی نمی‌دهند. قوانین اختصاصی KinoKeeps را در تب Rules منتشر کن.';
 if(code==='auth/unauthorized-domain')return 'دامنه این نسخه در Firebase مجاز نشده است. Authorized domains را بررسی کن.';
 if(code==='auth/popup-blocked')return 'مرورگر پنجره ورود Google را مسدود کرده است؛ اجازه پنجره بازشو را فعال کن.';
 if(code==='auth/popup-closed-by-user'||code==='auth/cancelled-popup-request')return 'پنجره ورود پیش از پایان بسته شد.';
 return `همگام‌سازی انجام نشد: ${error?.message||'خطای ناشناخته'}`;
}
async function performFullCloudSync(manual=false){
 const api=cloudApi(),user=cloudUser;if(!api||!user)return;if(cloudAccountMismatch){setCloudMessage('این دستگاه به حساب Google دیگری متصل شده است. برای جلوگیری از انتقال آرشیو به حساب اشتباه، همگام‌سازی متوقف شد.','error');return;}
 if(!navigator.onLine){setCloudMessage('آفلاین هستی؛ آرشیو محلی در دسترس است. حذف‌ها و تغییرات پس از اتصال دوباره همگام می‌شوند.','neutral');return;}
 cloudSyncInProgress=true;setCloudMessage('در حال مقایسه آرشیو محلی و ابری…','syncing');
 try{
  const [localItems,localDeletions,remoteItems]=await Promise.all([getAll(),getAllDeletions(),api.fetchLibrary(user.uid)]);
  if(cloudUser?.uid!==user.uid)return;
  const localById=new Map(localItems.map(x=>[x.id,normalizeItem(x)]));
  const deletionById=new Map(localDeletions.map(x=>[x.id,{id:x.id,updatedAt:x.updatedAt||new Date(0).toISOString()}]));
  const remoteById=new Map(remoteItems.filter(x=>x&&x.id).map(x=>[x.id,x]));
  const merged=new Map(),resolvedDeletions=new Map(),upload=[],uploadTombstones=[];
  for(const [id,localDeletion] of deletionById){
   const remote=remoteById.get(id);
   if(!remote){resolvedDeletions.set(id,localDeletion);uploadTombstones.push(localDeletion);continue;}
   if(remote.deleted===true){
    const winner=cloudDate(localDeletion.updatedAt)>=cloudDate(remote.updatedAt)?localDeletion:{id,updatedAt:remote.updatedAt};
    resolvedDeletions.set(id,winner);
    if(winner===localDeletion&&cloudDate(localDeletion.updatedAt)>cloudDate(remote.updatedAt))uploadTombstones.push(localDeletion);
   }else if(cloudDate(localDeletion.updatedAt)>=cloudDate(remote.updatedAt)){
    resolvedDeletions.set(id,localDeletion);uploadTombstones.push(localDeletion);
   }else{
    merged.set(id,normalizeItem(remote));
   }
  }
  for(const [id,local] of localById){
   if(deletionById.has(id))continue;
   const remote=remoteById.get(id);
   if(!remote){merged.set(id,local);upload.push(local);continue;}
   if(remote.deleted===true){
    if(cloudDate(local.updatedAt)>cloudDate(remote.updatedAt)){merged.set(id,local);upload.push(local);}
    else resolvedDeletions.set(id,{id,updatedAt:remote.updatedAt});
    continue;
   }
   const remoteItem=normalizeItem(remote);
   if(cloudDate(local.updatedAt)>=cloudDate(remoteItem.updatedAt)){merged.set(id,local);if(cloudDate(local.updatedAt)>cloudDate(remoteItem.updatedAt))upload.push(local);}
   else merged.set(id,remoteItem);
  }
  for(const [id,remote] of remoteById){
   if(localById.has(id)||deletionById.has(id))continue;
   if(remote.deleted===true){resolvedDeletions.set(id,{id,updatedAt:remote.updatedAt});continue;}
   merged.set(id,normalizeItem(remote));
  }
  const resolved=[...merged.values()],resolvedDeleteList=[...resolvedDeletions.values()];
  const changed=resolved.length!==localItems.length||resolved.some(x=>{const before=localById.get(x.id);return !before||cloudDate(x.updatedAt)!==cloudDate(before.updatedAt)||JSON.stringify(x)!==JSON.stringify(before);})
    ||resolvedDeleteList.length!==localDeletions.length||resolvedDeleteList.some(x=>{const before=deletionById.get(x.id);return !before||cloudDate(x.updatedAt)!==cloudDate(before.updatedAt);});
  if(changed)await replaceAll(resolved,{skipCloud:true,deletions:resolvedDeleteList});
  if(upload.length)await api.saveItems(user.uid,upload);
  for(const deletion of uploadTombstones)await api.saveTombstone(user.uid,deletion.id,deletion.updatedAt);
  if(cloudUser?.uid!==user.uid)return;
  if(cloudLibraryUnsubscribe)cloudLibraryUnsubscribe();
  cloudLibraryUnsubscribe=api.listenLibrary(user.uid,changes=>handleCloudChanges(user.uid,changes),error=>{console.error(error);setCloudMessage(cloudSyncError(error),'error');});
  setCloudMessage(`همگام‌سازی فعال است · ${faNum(resolved.length)} عنوان در آرشیو ابری`, 'success');
  if(manual)toast(`همگام‌سازی انجام شد؛ ${faNum(resolved.length)} عنوان بررسی شد.`,'success');
 }catch(error){console.error('KinoKeeps initial cloud sync:',error);setCloudMessage(cloudSyncError(error),'error');if(manual)toast(cloudSyncError(error),'error');}
 finally{cloudSyncInProgress=false;if(cloudSyncPending){cloudSyncPending=false;requestFullCloudSync(false);}}
}
function requestFullCloudSync(manual=false){
 if(!cloudUser)return Promise.resolve();if(cloudAccountMismatch){setCloudMessage('همگام‌سازی برای حساب دیگری در این دستگاه مسدود است.','error');return Promise.resolve();}
 if(cloudSyncInProgress){cloudSyncPending=true;return Promise.resolve();}
 return enqueueCloudTask(()=>performFullCloudSync(manual));
}
function handleCloudChanges(uid,changes){
 return enqueueCloudTask(async()=>{
  if(cloudUser?.uid!==uid||cloudAccountMismatch)return;
  const local=await getAll(),deletions=await getAllDeletions(),byId=new Map(local.map(x=>[x.id,normalizeItem(x)])),deletedById=new Map(deletions.map(x=>[x.id,x])),uploads=[],tombstoneUploads=[];let changed=false;
  for(const change of changes){
   if(change.type==='removed')continue;
   const remote=change.data;if(!remote?.id)continue;const current=byId.get(remote.id),localDeletion=deletedById.get(remote.id);
   if(remote.deleted===true){
    if(current&&cloudDate(remote.updatedAt)>=cloudDate(current.updatedAt)){byId.delete(remote.id);changed=true;}
    else if(current){uploads.push(current);continue;}
    if(!localDeletion||cloudDate(remote.updatedAt)>cloudDate(localDeletion.updatedAt)){deletedById.set(remote.id,{id:remote.id,updatedAt:remote.updatedAt});changed=true;}
   }else{
    const incoming=normalizeItem(remote);
    if(localDeletion&&cloudDate(localDeletion.updatedAt)>=cloudDate(incoming.updatedAt)){tombstoneUploads.push(localDeletion);continue;}
    if(!current||cloudDate(incoming.updatedAt)>cloudDate(current.updatedAt)){byId.set(incoming.id,incoming);deletedById.delete(incoming.id);changed=true;}
    else if(cloudDate(current.updatedAt)>cloudDate(incoming.updatedAt))uploads.push(current);
   }
  }
  if(changed)await replaceAll([...byId.values()],{skipCloud:true,deletions:[...deletedById.values()]});
  if(uploads.length)await cloudApi().saveItems(uid,uploads);
  for(const deletion of tombstoneUploads)await cloudApi().saveTombstone(uid,deletion.id,deletion.updatedAt);
  if(cloudUser?.uid===uid)setCloudMessage(`همگام‌سازی فعال است · ${faNum((await getAll()).length)} عنوان`, 'success');
 }).catch(error=>{console.error('KinoKeeps live sync:',error);setCloudMessage(cloudSyncError(error),'error');});
}
function setupCloudAuth(){
 const api=cloudApi();if(!api?.configured){renderCloudAccount();return;}
 renderCloudAccount('آماده ورود با Google؛ تا زمان ورود، کتابخانه فقط محلی است.');
 cloudAuthUnsubscribe=api.onAuthStateChanged(user=>{
  const previousUid=cloudUser?.uid||null;const nextUid=user?.uid||null;
  if(previousUid!==nextUid&&cloudLibraryUnsubscribe){cloudLibraryUnsubscribe();cloudLibraryUnsubscribe=null;}
  cloudUser=user||null;cloudAccountMismatch=false;
  if(cloudUser){
   const ownerKey='kinokeeps-cloud-owner-uid';
   let storedOwner=null;try{storedOwner=localStorage.getItem(ownerKey);}catch{}
   if(storedOwner&&storedOwner!==cloudUser.uid){
    cloudAccountMismatch=true;
    renderCloudAccount('این دستگاه قبلاً با حساب Google دیگری همگام شده است. برای جلوگیری از ارسال آرشیو به حساب اشتباه، همگام‌سازی مسدود شد.');
    setCloudMessage('حساب مالک محلی با حساب فعلی متفاوت است؛ از حساب قبلی خارج شو یا ابتدا آرشیو را به‌صورت جداگانه مدیریت کن.','error');
    return;
   }
   if(!storedOwner){try{localStorage.setItem(ownerKey,cloudUser.uid);}catch{}}
   renderCloudAccount(`ورود موفق: ${cloudUser.displayName||cloudUser.email||'حساب Google'} · در حال همگام‌سازی…`);requestFullCloudSync(false);
  }else{renderCloudAccount('از این پس آرشیو فقط روی همین دستگاه ذخیره می‌شود.');}
 });
 window.addEventListener('online',()=>{if(cloudUser)requestFullCloudSync(false);});
}
async function signInToCloud(){const api=cloudApi();if(!api)return;const button=$('google-signin');button.disabled=true;try{await api.signInGoogle();toast('ورود Google انجام شد.','success');}catch(error){console.error(error);toast(cloudSyncError(error),'error');setCloudMessage(cloudSyncError(error),'error');}finally{button.disabled=false;}}
async function signOutFromCloud(){const api=cloudApi();if(!api)return;try{await api.signOutGoogle();toast('از حساب Google خارج شدی.','success');}catch(error){console.error(error);toast(error.message||'خروج از حساب ناموفق بود.','error');}}

function toast(message,type=''){const el=document.createElement('div');el.className='toast '+type;el.textContent=message;$('toast-region').appendChild(el);setTimeout(()=>el.remove(),3500);}
function posterURL(item){if(item.posterUrl)return item.posterUrl;if(item.posterPath)return `https://image.tmdb.org/t/p/w500${item.posterPath}`;return '';}
function titleInitial(title){return (title||'F').trim().slice(0,1).toUpperCase();}
function currentItems(){let list=[...items],q=$('search').value.trim().toLocaleLowerCase('fa');const type=$('type-filter').value,sort=$('sort-filter').value;if(activeView!=='all')list=list.filter(x=>x.status===activeView);if(type!=='all')list=list.filter(x=>x.mediaType===type);if(q)list=list.filter(x=>[x.title,x.originalTitle,...(x.genres||[])].join(' ').toLocaleLowerCase('fa').includes(q));if(sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'fa'));else if(sort==='year-desc')list.sort((a,b)=>(b.year||0)-(a.year||0));else if(sort==='year-asc')list.sort((a,b)=>(a.year||9999)-(b.year||9999));else if(sort==='rating-desc')list.sort((a,b)=>(b.tmdbRating||0)-(a.tmdbRating||0));else list.sort((a,b)=>new Date(b.addedAt)-new Date(a.addedAt));return list;}
function updateStats(){const count=s=>items.filter(x=>s==='all'||x.status===s).length;$('stat-total').textContent=faNum(items.length);$('stat-watched').textContent=faNum(count('watched'));$('stat-watching').textContent=faNum(count('watching'));$('stat-watchlist').textContent=faNum(count('watchlist'));$('nav-all').textContent=faNum(items.length);for(const s of Object.keys(STATUS))$('nav-'+s).textContent=faNum(count(s));}
function render(){updateStats();const list=currentItems(),visible=list.slice(0,limit);$('section-title').textContent=activeView==='all'?'همه عناوین':STATUS[activeView];$('breadcrumb-title').textContent=$('section-title').textContent;$('result-count').textContent=`${faNum(list.length)} عنوان`;$('collection').className='movie-grid'+(layout==='list'?' list-layout':'');$('pagination-row').hidden=list.length<=limit;
 const chips=[];if(activeView!=='all')chips.push(STATUS[activeView]);if($('type-filter').value!=='all')chips.push(TYPE[$('type-filter').value]);if($('search').value.trim())chips.push('جست‌وجو: '+$('search').value.trim());$('active-filters').innerHTML=chips.map(x=>`<span class="filter-chip">${safe(x)}</span>`).join('');
 if(!visible.length){$('collection').innerHTML=`<div class="empty-state"><div class="empty-icon">${items.length?'⌕':'▦'}</div><strong>${items.length?'چیزی پیدا نشد':'هنوز آرشیوت را وارد نکرده‌ای'}</strong><p>${items.length?'عبارت جست‌وجو یا فیلترها را تغییر بده.':'فایل خصوصی تبدیل‌شده از TVtime را وارد کن یا اولین عنوان را اضافه کن.'}</p>${items.length?'':'<button class="primary-button" id="empty-import">وارد کردن آرشیو</button> <button class="secondary-button" id="empty-add">افزودن عنوان</button>'}</div>`;$('empty-import')?.addEventListener('click',()=> $('import-file').click());$('empty-add')?.addEventListener('click',()=>openEditor());return;}
 $('collection').innerHTML=visible.map(cardHTML).join('');}
function cardHTML(x){const p=posterURL(x);const rating=x.tmdbRating?`<span class="mini-badge score">★ ${Number(x.tmdbRating).toFixed(1)}</span>`:'';const meta=[TYPE[x.mediaType],x.isAnime?'انیمه':'',yearOf(x),...(x.mediaType==='tv'&&x.status==='watching'&&x.season!=null?[`فصل ${x.season}`,x.episode!=null?`قسمت ${x.episode}`:'']:[])].filter(Boolean).join(' <span class="dot"></span> ');const subStatus=STATUS[x.status]||'';return `<article class="movie-card" data-id="${safe(x.id)}"><div class="poster-wrap">${p?`<img src="${safe(p)}" alt="پوستر ${safe(x.title)}" loading="lazy" referrerpolicy="no-referrer" onload="this.nextElementSibling?.classList.add('hidden')" onerror="this.remove()">`:''}<div class="poster-placeholder"><b>${safe(titleInitial(x.title))}</b><span>${safe(x.title)}</span></div><div class="poster-badges"><span class="mini-badge">${TYPE[x.mediaType]}</span>${rating}</div></div><div class="card-body"><div class="card-title" title="${safe(x.title)}">${safe(x.title)}</div><div class="card-sub">${meta}</div><div class="card-footer"><span class="status-label ${x.status}">${subStatus}</span><div class="card-actions"><button class="card-menu" data-action="edit" data-id="${safe(x.id)}" aria-label="ویرایش ${safe(x.title)}" title="ویرایش">✎</button><button class="card-menu delete-menu" data-action="delete" data-id="${safe(x.id)}" aria-label="حذف ${safe(x.title)}" title="حذف">×</button></div></div></div></article>`;}
async function refresh(){items=await getAll();render();}
function setView(view){activeView=view;limit=PAGE_SIZE;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));render();}
function openEditor(item=null){window.pendingTmdb=null;$('edit-form').dataset.tmdb='';editingId=item?.id||null;$('edit-heading').textContent=item?'ویرایش عنوان':'افزودن عنوان';$('item-id').value=item?.id||'';$('item-title').value=item?.title||'';$('item-type').value=item?.mediaType||'movie';$('item-is-anime').checked=Boolean(item?.isAnime);$('item-status').value=item?.status||'watchlist';$('item-year').value=item?.year||'';$('item-user-rating').value=item?.userRating??'';$('item-season').value=item?.season??'';$('item-episode').value=item?.episode??'';$('item-genres').value=(item?.genres||[]).join('، ');$('item-poster').value=item?.posterUrl||'';$('item-overview').value=item?.overview||'';$('edit-modal').showModal();}
async function saveEdit(e){e.preventDefault();const old=items.find(x=>x.id===editingId);const data=normalizeItem({...(old||{}),id:editingId||crypto.randomUUID(),title:$('item-title').value,mediaType:$('item-type').value,status:$('item-status').value,year:$('item-year').value, userRating:$('item-user-rating').value,season:$('item-season').value,episode:$('item-episode').value,genres:$('item-genres').value.split(/[,،]/).map(x=>x.trim()).filter(Boolean),posterUrl:$('item-poster').value,overview:$('item-overview').value,addedAt:old?.addedAt||new Date().toISOString()});await putItem(data);$('edit-modal').close();await refresh();toast(old?'عنوان ویرایش شد.':'عنوان به آرشیو اضافه شد.','success');}
async function removeItem(id){const x=items.find(y=>y.id===id);if(!x)return;if(!confirm(`«${x.title}» از آرشیو حذف شود؟`))return;await deleteItem(id);await refresh();toast('عنوان حذف شد.');}
function exportData(){const payload={schemaVersion:1,exportedAt:new Date().toISOString(),app:'KinoKeeps Personal Watch Archive',items};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`kinokeeps-archive-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);toast('فایل پشتیبان آماده شد.','success');}
function markdownEscapeTitle(value){return String(value||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,' ').replace(/<!--/g,'&lt;!--').replace(/-->/g,'--&gt;');}
function exportFrameMarkdownText(){const lines=['# KinoKeeps Archive','<!-- kinokeeps-archive-v1 -->',`<!-- exported: ${new Date().toISOString()} -->`,'','> Personal KinoKeeps archive. Keep this private file out of public GitHub repositories.',''];for(const [section,meta] of Object.entries(FRAME_SECTIONS)){lines.push(`## ${section}`,'');const group=items.filter(x=>x.mediaType===meta.mediaType&&x.status===meta.status);for(const item of group){const fields=[`id=${item.id}`];if(item.season!=null)fields.push(`s=${item.season}`);if(item.episode!=null)fields.push(`e=${item.episode}`);if(item.year)fields.push(`y=${item.year}`);if(item.userRating!=null)fields.push(`r=${item.userRating}`);if(item.tmdbId)fields.push(`tmdb=${item.tmdbId}`);if(item.imdbId)fields.push(`imdb=${item.imdbId}`);if(item.isAnime)fields.push('anime=1');lines.push(`- ${markdownEscapeTitle(item.title)} <!-- kinokeeps:${fields.join(';')} -->`);}lines.push('');}lines.push('<!-- end-frame-archive -->','');return lines.join('\n');}
async function exportFrameMarkdown(){const text=exportFrameMarkdownText();const blob=new Blob([text],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`KinoKeeps-Archive-${new Date().toISOString().slice(0,10)}.md`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('آرشیو Markdown خروجی گرفته شد.','success');}
function parseFrameMarkdown(text){if(!/<!--\s*(?:kinokeeps|frame)-archive-v1\s*-->/.test(text))throw new Error('not-frame-md');const sectionRe=/^##\s+([a-z-]+)\s*$/i;let section=null;const result=[];const counters={};for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){const heading=raw.match(sectionRe);if(heading){section=FRAME_SECTIONS[heading[1]]?heading[1]:null;continue;}if(!section||!/^\s*-\s+/.test(raw))continue;let value=raw.replace(/^\s*-\s+/,'').trim();let meta={};const comment=value.match(/\s+<!--\s*(?:kinokeeps|frame):([^>]*)-->\s*$/);if(comment){value=value.slice(0,comment.index).trim();for(const part of comment[1].split(';')){const at=part.indexOf('=');if(at>0)meta[part.slice(0,at).trim()]=part.slice(at+1).trim();else if(part.trim()==='anime')meta.anime='1';}}value=value.replace(/&lt;!--/g,'<!--').replace(/--&gt;/g,'-->').replace(/\\\\/g,'\\');if(!value)continue;counters[section]=(counters[section]||0)+1;const category=FRAME_SECTIONS[section];result.push(normalizeItem({id:meta.id||`frame-md-${section}-${String(counters[section]).padStart(4,'0')}`,title:value,mediaType:category.mediaType,status:category.status,season:meta.s??null,episode:meta.e??null,year:meta.y??null,userRating:meta.r??null,tmdbId:meta.tmdb??null,imdbId:meta.imdb??null,isAnime:meta.anime==='1'}));}if(!result.length)throw new Error('empty-frame-md');return result;}
async function mergeImported(normalized,sourceLabel){const replace=items.length===0||confirm(`فایل ${sourceLabel} شامل ${faNum(normalized.length)} عنوان است.\n\nOK = جایگزینی آرشیو فعلی\nCancel = افزودن/به‌روزرسانی بر اساس شناسه`);let finalList;if(replace)finalList=normalized;else{const byId=new Map(items.map(x=>[x.id,x]));normalized.forEach(x=>byId.set(x.id,x));finalList=[...byId.values()];}const existingDeletions=replace?[]:await getAllDeletions();const importedIds=new Set(normalized.map(x=>x.id));await replaceAll(finalList,{deletions:existingDeletions.filter(x=>!importedIds.has(x.id))});await refresh();toast(`${faNum(normalized.length)} عنوان از ${sourceLabel} وارد شد.`,'success');}

function parseCSV(text){
 const first=(text.split(/\r?\n/,1)[0]||'');const delimiter=(first.match(/\t/g)||[]).length>(first.match(/,/g)||[]).length?'\t':',';
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"'){quoted=false;}else field+=c;}else if(c==='"'){quoted=true;}else if(c===delimiter){row.push(field);field='';}else if(c==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field='';}else field+=c;}
 if(field.length||row.length){row.push(field.replace(/\r$/,''));rows.push(row);}return rows;
}
async function importIMDbCSV(file){
 const rows=parseCSV((await file.text()).replace(/^\uFEFF/,''));if(rows.length<2)throw new Error('empty');
 const headers=rows[0].map(x=>x.trim().toLowerCase().replace(/[_-]+/g,' '));
 const col=(...names)=>headers.findIndex(x=>names.includes(x));
 const iConst=col('const','imdb id','imdbid'),iTitle=col('title','name'),iType=col('title type','type'),iYear=col('year','release year'),iRating=col('your rating','user rating','rating'),iGenres=col('genres');
 if(iTitle<0)throw new Error('no-title');
 const imported=[];
 for(const row of rows.slice(1)){
  const title=(row[iTitle]||'').trim();if(!title)continue;
  const rawType=(iType>=0?row[iType]:'').toLowerCase();
  const mediaType=(rawType.includes('tvseries')||rawType.includes('tvminiseries')||rawType.includes('tvepisode')||rawType.includes('tvspecial'))?'tv':'movie';
  const rawRating=iRating>=0?(row[iRating]||'').trim():'';const rating=rawRating&&Number.isFinite(Number(rawRating))?Number(rawRating):null;
  const genres=iGenres>=0?(row[iGenres]||'').split(',').map(x=>x.trim()).filter(Boolean):[];
  imported.push(normalizeItem({id:crypto.randomUUID(),title,mediaType,status:rating!==null?'watched':'watchlist',year:iYear>=0?row[iYear]:null,userRating:rating,genres,imdbId:iConst>=0?(row[iConst]||'').trim():null,isAnime:false,addedAt:new Date().toISOString()}));
 }
 if(!imported.length)throw new Error('empty');
 const merged=[...items];const seen=new Set();for(const x of items){seen.add(`title:${x.mediaType}|${x.title.toLocaleLowerCase()}`);if(x.imdbId)seen.add(`imdb:${x.imdbId}`);}
 for(const x of imported){const titleKey=`title:${x.mediaType}|${x.title.toLocaleLowerCase()}`,idKey=x.imdbId?`imdb:${x.imdbId}`:null;if(seen.has(titleKey)||(idKey&&seen.has(idKey)))continue;merged.push(x);seen.add(titleKey);if(idKey)seen.add(idKey);}
 await replaceAll(merged);await refresh();toast(`${faNum(imported.length)} عنوان از CSV ایمپورت شد.`,'success');
}
async function importData(file){try{
 const text=await file.text();
 if(/\.md$/i.test(file.name)){const normalized=parseFrameMarkdown(text);await mergeImported(normalized,'فایل Markdown');return;}
 if(/\.csv$/i.test(file.name)){await importIMDbCSV(file);return;}
 const raw=JSON.parse(text);const list=Array.isArray(raw)?raw:raw.items;if(!Array.isArray(list))throw new Error('invalid');const normalized=list.filter(x=>x&&x.title).map(normalizeItem);if(!normalized.length)throw new Error('empty');await mergeImported(normalized,'فایل JSON');
 }catch(err){console.error(err);const message=err.message==='not-frame-md'?'این فایل Markdown متعلق به قالب KinoKeeps یا Frame نیست. فایل آرشیو معتبر را انتخاب کن.':err.message==='empty-frame-md'?'هیچ عنوانی در بخش‌های شناخته‌شده فایل Markdown پیدا نشد.':err.message==='no-title'?'ستون Title در CSV پیدا نشد.':'فایل انتخاب‌شده معتبر نیست یا ساختار آن شناخته نشد.';toast(message,'error');}}


function loadSettings(){try{const s=JSON.parse(localStorage.getItem('kinokeeps-settings')||localStorage.getItem('frame-settings')||'{}');settings={...settings,...s};}catch{}$('tmdb-token').value=settings.tmdbToken||'';$('tmdb-language').value=settings.tmdbLanguage||'fa-IR';}
function storeSettings(){settings={tmdbToken:$('tmdb-token').value.trim(),tmdbLanguage:$('tmdb-language').value};localStorage.setItem('kinokeeps-settings',JSON.stringify(settings));$('settings-modal').close();toast('تنظیمات ذخیره شد.','success');}
async function tmdbRequest(path){if(!settings.tmdbToken)throw new Error('ابتدا توکن TMDB را در تنظیمات وارد کن.');const res=await fetch(`https://api.themoviedb.org/3${path}`,{headers:{Authorization:`Bearer ${settings.tmdbToken}`,Accept:'application/json'}});if(!res.ok){if(res.status===401)throw new Error('توکن TMDB معتبر نیست.');if(res.status===429)throw new Error('محدودیت درخواست TMDB؛ کمی بعد دوباره امتحان کن.');throw new Error(`خطای TMDB (${res.status})`);}return res.json();}
async function searchTMDB(){const query=$('tmdb-query').value.trim(),type=$('tmdb-type').value;if(!query)return toast('نام فیلم یا سریال را وارد کن.','error');$('tmdb-results').innerHTML='<div class="empty-state compact">در حال جست‌وجو…</div>';
 try{const data=await tmdbRequest(`/search/${type}?query=${encodeURIComponent(query)}&language=${encodeURIComponent(settings.tmdbLanguage)}&include_adult=false`);const results=(data.results||[]).slice(0,12);if(!results.length){$('tmdb-results').innerHTML='<div class="empty-state compact">نتیجه‌ای پیدا نشد.</div>';return;}$('tmdb-results').innerHTML=results.map(r=>{const name=type==='movie'?r.title:r.name,year=(type==='movie'?r.release_date:r.first_air_date)||'',poster=r.poster_path?`https://image.tmdb.org/t/p/w185${r.poster_path}`:'';return `<button class="tmdb-result" data-tmdb-id="${r.id}" data-tmdb-type="${type}">${poster?`<img src="${safe(poster)}" alt="">`:'<span class="no-poster">F</span>'}<span><strong>${safe(name)}</strong><small>${safe(year.slice(0,4))} · ${safe((r.original_title||r.original_name||'').slice(0,60))}</small></span><span class="result-score">★ ${Number(r.vote_average||0).toFixed(1)}</span></button>`;}).join('');}catch(err){$('tmdb-results').innerHTML=`<div class="empty-state compact">${safe(err.message)}</div>`;}}
async function selectTMDB(id,type){try{toast('در حال دریافت جزئیات…');const data=await tmdbRequest(`/${type}/${id}?language=${encodeURIComponent(settings.tmdbLanguage)}`);$('item-title').value=type==='movie'?data.title:data.name;$('item-type').value=type;$('item-year').value=((type==='movie'?data.release_date:data.first_air_date)||'').slice(0,4);$('item-genres').value=(data.genres||[]).map(g=>g.name).join('، ');$('item-poster').value=data.poster_path?`https://image.tmdb.org/t/p/w500${data.poster_path}`:'';$('item-overview').value=data.overview||'';$('item-user-rating').value=$('item-user-rating').value;$('tmdb-modal').close();const draft={tmdbId:data.id,posterPath:data.poster_path||'',tmdbRating:data.vote_average||null,originalTitle:data.original_title||data.original_name||'',originalLanguage:data.original_language||'',isAnime:(data.original_language==='ja'&&(data.genres||[]).some(g=>g.id===16))};$('item-is-anime').checked=draft.isAnime;window.pendingTmdb=draft;toast('اطلاعات دریافت شد؛ برای ثبت روی «ذخیره عنوان» بزن.','success');}catch(err){toast(err.message,'error');}}
function updateEnrichProgress(){const total=enrichQueue.length,done=enrichIndex;$('enrich-progress-count').textContent=`${faNum(Math.min(done,total))} / ${faNum(total)}`;$('enrich-progress-bar').style.width=total?`${Math.min(100,done/total*100)}%`:'0%';}
async function startEnrichment(){if(!settings.tmdbToken){$('settings-modal').showModal();toast('برای تکمیل اطلاعات، ابتدا توکن TMDB را ذخیره کن.');return;}enrichQueue=items.filter(x=>!x.tmdbId).map(x=>x.id);enrichIndex=0;if(!enrichQueue.length){toast('همه عنوان‌ها قبلاً به TMDB متصل شده‌اند.','success');return;}$('enrich-modal').showModal();await showEnrichCurrent();}
async function showEnrichCurrent(){updateEnrichProgress();if(enrichIndex>=enrichQueue.length){$('enrich-current-type').textContent='پایان عملیات';$('enrich-current-title').textContent='همه عنوان‌های انتخاب‌شده بررسی شدند';$('enrich-current-state').textContent='می‌توانی پنجره را ببندی.';$('enrich-results').innerHTML='<div class="empty-state compact"><strong>تکمیل شد!</strong><p>اطلاعاتی که تأیید کردی ذخیره شده‌اند.</p></div>';$('enrich-progress-label').textContent='اتمام';return;}const item=items.find(x=>x.id===enrichQueue[enrichIndex]);if(!item){enrichIndex++;return showEnrichCurrent();}$('enrich-progress-label').textContent='در حال تکمیل آرشیو';$('enrich-current-type').textContent=`${TYPE[item.mediaType]} · ${STATUS[item.status]}`;$('enrich-current-title').textContent=item.title;$('enrich-current-state').textContent=item.tmdbId?'اطلاعات متصل شده':'هنوز به TMDB متصل نشده';$('enrich-query').value=item.title;await searchEnrich();}
async function searchEnrich(){const query=$('enrich-query').value.trim(),item=items.find(x=>x.id===enrichQueue[enrichIndex]);if(!item||!query)return;$('enrich-results').innerHTML='<div class="empty-state compact">در حال جست‌وجو…</div>';try{let results=[];if(item.imdbId){const found=await tmdbRequest(`/find/${encodeURIComponent(item.imdbId)}?external_source=imdb_id&language=${encodeURIComponent(settings.tmdbLanguage)}`);results=[...(item.mediaType==='movie'?(found.movie_results||[]):(found.tv_results||[]))];}if(!results.length){const data=await tmdbRequest(`/search/${item.mediaType}?query=${encodeURIComponent(query)}&language=${encodeURIComponent(settings.tmdbLanguage)}&include_adult=false`);results=(data.results||[]).slice(0,10);}if(!results.length){$('enrich-results').innerHTML='<div class="empty-state compact">نتیجه‌ای پیدا نشد. عبارت جست‌وجو را اصلاح کن یا عنوان را رد کن.</div>';return;}$('enrich-results').innerHTML=results.map(r=>{const name=item.mediaType==='movie'?r.title:r.name,year=(item.mediaType==='movie'?r.release_date:r.first_air_date)||'',poster=r.poster_path?`https://image.tmdb.org/t/p/w185${r.poster_path}`:'';return `<button class="tmdb-result" data-enrich-id="${r.id}"><img src="${safe(poster)}" alt="" onerror="this.style.visibility='hidden'"><span><strong>${safe(name)}</strong><small>${safe(year.slice(0,4))} · ${safe((r.original_title||r.original_name||'').slice(0,60))}</small></span><span class="result-score">★ ${Number(r.vote_average||0).toFixed(1)}</span></button>`;}).join('');}catch(err){$('enrich-results').innerHTML=`<div class="empty-state compact">${safe(err.message)}<p>توکن و اتصال اینترنت را بررسی کن.</p></div>`;}}
async function selectEnrichResult(id){const item=items.find(x=>x.id===enrichQueue[enrichIndex]);if(!item)return;try{$('enrich-results').innerHTML='<div class="empty-state compact">در حال دریافت جزئیات و ذخیره…</div>';const data=await tmdbRequest(`/${item.mediaType}/${id}?language=${encodeURIComponent(settings.tmdbLanguage)}`);const year=((item.mediaType==='movie'?data.release_date:data.first_air_date)||'').slice(0,4);const updated=normalizeItem({...item,tmdbId:data.id,posterPath:data.poster_path||item.posterPath,tmdbRating:data.vote_average||item.tmdbRating,overview:item.overview||data.overview||'',year:item.year||year,genres:(data.genres||[]).map(g=>g.name),originalTitle:data.original_title||data.original_name||'',originalLanguage:data.original_language||'',isAnime:item.isAnime||(data.original_language==='ja'&&(data.genres||[]).some(g=>g.id===16))});await putItem(updated);await refresh();toast(`اطلاعات «${item.title}» ذخیره شد.`,'success');enrichIndex++;await showEnrichCurrent();}catch(err){toast(err.message,'error');$('enrich-results').innerHTML=`<div class="empty-state compact">${safe(err.message)}</div>`;}}
function skipEnrich(){enrichIndex++;showEnrichCurrent();}
function attachTMDBDraft(){const form=$('edit-form');form.addEventListener('submit',()=>{if(window.pendingTmdb){/* captured by save handler below through form dataset */form.dataset.tmdb=JSON.stringify(window.pendingTmdb);window.pendingTmdb=null;}},{capture:true});}
function closeDialog(id){$(id)?.close();}
function showTMDBSearch(){if(!settings.tmdbToken){$('settings-modal').showModal();toast('برای جست‌وجو، ابتدا توکن TMDB را ذخیره کن.');return;}$('tmdb-type').value=$('item-type').value;$('tmdb-query').value=$('item-title').value;$('tmdb-modal').showModal();if($('tmdb-query').value)searchTMDB();}
function addEvents(){document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{setView(b.dataset.view);$('sidebar').classList.remove('open');$('mobile-overlay').classList.remove('show');}));$('search').addEventListener('input',()=>{limit=PAGE_SIZE;render();});$('type-filter').addEventListener('change',()=>{limit=PAGE_SIZE;render();});$('sort-filter').addEventListener('change',render);document.querySelectorAll('[data-layout]').forEach(b=>b.addEventListener('click',()=>{layout=b.dataset.layout;document.querySelectorAll('[data-layout]').forEach(x=>x.classList.toggle('active',x===b));render();}));$('collection').addEventListener('click',e=>{const btn=e.target.closest('[data-action]');if(!btn)return;const x=items.find(i=>i.id===btn.dataset.id);if(!x)return;if(btn.dataset.action==='edit')openEditor(x);else if(btn.dataset.action==='delete')removeItem(x.id);});$('edit-form').addEventListener('submit',async e=>{e.preventDefault();const old=items.find(x=>x.id===editingId);let draft={};try{draft=JSON.parse(e.currentTarget.dataset.tmdb||'{}');}catch{}e.currentTarget.dataset.tmdb='';const data=normalizeItem({...(old||{}),...draft,id:editingId||crypto.randomUUID(),title:$('item-title').value,mediaType:$('item-type').value,isAnime:$('item-is-anime').checked,status:$('item-status').value,year:$('item-year').value,userRating:$('item-user-rating').value,season:$('item-season').value,episode:$('item-episode').value,genres:$('item-genres').value.split(/[,،]/).map(x=>x.trim()).filter(Boolean),posterUrl:$('item-poster').value,overview:$('item-overview').value,addedAt:old?.addedAt||new Date().toISOString()});await putItem(data);$('edit-modal').close();await refresh();toast(old?'عنوان ویرایش شد.':'عنوان اضافه شد.','success');});$('add-top').onclick=$('add-main').onclick=()=>openEditor();$('settings-open').onclick=$('settings-top').onclick=()=>$('settings-modal').showModal();$('google-signin').onclick=signInToCloud;$('google-signout').onclick=signOutFromCloud;$('cloud-sync').onclick=()=>requestFullCloudSync(true);$('export-side').onclick=exportData;$('settings-export').onclick=exportData;$('settings-export-md').onclick=exportFrameMarkdown;$('open-storage-folder').onclick=nativeOpenFolder;$('import-btn').onclick=$('settings-import').onclick=()=>$('import-file').click();$('import-file').onchange=async e=>{if(e.target.files[0])await importData(e.target.files[0]);e.target.value='';};$('show-more').onclick=()=>{limit+=PAGE_SIZE;render();};$('enrich-btn').onclick=startEnrichment;$('enrich-search-btn').onclick=searchEnrich;$('enrich-query').addEventListener('keydown',e=>{if(e.key==='Enter')searchEnrich();});$('enrich-skip').onclick=skipEnrich;$('enrich-results').addEventListener('click',e=>{const b=e.target.closest('[data-enrich-id]');if(b)selectEnrichResult(b.dataset.enrichId);});$('tmdb-search-open').onclick=showTMDBSearch;$('tmdb-search-btn').onclick=searchTMDB;$('tmdb-query').addEventListener('keydown',e=>{if(e.key==='Enter')searchTMDB();});$('tmdb-results').addEventListener('click',e=>{const b=e.target.closest('[data-tmdb-id]');if(b)selectTMDB(b.dataset.tmdbId,b.dataset.tmdbType);});$('save-settings').onclick=storeSettings;$('clear-token').onclick=()=>{$('tmdb-token').value='';storeSettings();};document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b.dataset.close)));$('mobile-menu').onclick=()=>{$('sidebar').classList.add('open');$('mobile-overlay').classList.add('show');};$('mobile-overlay').onclick=()=>{$('sidebar').classList.remove('open');$('mobile-overlay').classList.remove('show');};document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){$('search').focus();e.preventDefault();}if(e.key==='Escape'){$('sidebar').classList.remove('open');$('mobile-overlay').classList.remove('show');}});}
async function init(){try{db=await openDB();}catch(e){console.error(e);toast('مرورگر امکان ذخیره‌سازی محلی را فراهم نکرد.','error');return;}loadSettings();addEvents();attachTMDBDraft();await restoreNativeArchiveIfNeeded();await refresh();setupCloudAuth();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Service worker:',err));}
document.addEventListener('DOMContentLoaded',init);
