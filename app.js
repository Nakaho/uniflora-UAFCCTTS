const S={healthy:{c:'#34d399',t:'Healthy'},water:{c:'#fbbf24',t:'Needs water'},treatment:{c:'#f87171',t:'Under treatment'}};
const G={Trees:'🌳',Shrubs:'🌿',Medicinal:'💊',Flowering:'🌸'};
let plants=[],loaded=false,loadMsg='Loading plants\u2026';
const $=s=>document.querySelector(s),vp=$('#vp'),world=$('#world');
const W=1051,H=893;let v={x:0,y:0,s:1},minS=.4,maxS=24;
let fc='All',fs='All',sel=null,adding=false,draft=null;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');

const UR={Neem:'نیم',Shisham:'شیشم',Peepal:'پیپل',Jamun:'جامن',Bougainvillea:'بوگن ویلیا','Aloe Vera':'ایلوویرا',Moringa:'سہانجنا',Kikar:'کیکر',Oleander:'کنیر',Hibiscus:'گڑہل',Tulsi:'تلسی',Eucalyptus:'سفیدہ','Date Palm':'کھجور'};
function dAgo(w){const a=new Date(w+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.max(0,Math.round((n-a)/864e5))}
function eff(p){return p.st==='healthy'&&dAgo(p.wd)>(p.wi||10)?'water':p.st}
function norm(a){a.forEach((p,i)=>{p.id=i;if(!p.uid)p.uid='sd'+i;if(p.nu===undefined)p.nu=UR[p.n]||'';if(!Array.isArray(p.log))p.log=[];if(!p.wi)p.wi=10;if(!p.wd)p.wd=iso(new Date())})}
norm(plants);
async function save(quiet) {
  if (!admin || !adminPass) return false;
  if (!loaded) {
    if (!quiet) toast('Plant records are not loaded. Refresh the page before saving.');
    return false;
  }
  try {
    const r = await fetch('/api/plants', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': adminPass
      },
      body: JSON.stringify(plants)
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    hasShared = true;
    return true;
  } catch (e) {
    if (!quiet) toast('Could not sync to server: ' + (e.message || 'check connection'));
    return false;
  }
}

function clamp(){const r=vp.getBoundingClientRect(),cw=W*v.s,ch=H*v.s;v.x=cw<=r.width?(r.width-cw)/2:Math.min(0,Math.max(r.width-cw,v.x));v.y=ch<=r.height?(r.height-ch)/2:Math.min(0,Math.max(r.height-ch,v.y))}
function rafOnce(fn){let q=0;return(...a)=>{if(q)return;q=requestAnimationFrame(()=>{q=0;fn(...a)})}}
const applyNow=()=>{clamp();world.style.transform=`translate(${v.x}px,${v.y}px) scale(${v.s})`;place()};
const apply=rafOnce(applyNow); /* pan/zoom/resize events coalesce to one update per frame */
function fit(){const r=vp.getBoundingClientRect();const s=Math.max(r.width/W,r.height/H);minS=s;v.s=s;v.x=(r.width-W*s)/2;v.y=(r.height-H*s)/2;apply()}
function zoomAt(px,py,f){const s2=Math.min(maxS,Math.max(minS,v.s*f));v.x=px-(px-v.x)*(s2/v.s);v.y=py-(py-v.y)*(s2/v.s);v.s=s2;apply()}
function center(){const r=vp.getBoundingClientRect();return[r.width/2,r.height/2]}
$('#zin').onclick=()=>zoomAt(...center(),1.4);$('#zout').onclick=()=>zoomAt(...center(),1/1.4);$('#zfit').onclick=fit;
vp.addEventListener('wheel',e=>{e.preventDefault();const r=vp.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*.0015))},{passive:false});

const ptrs=new Map();let moved=0,last=null,pd=0;
vp.addEventListener('pointerdown',e=>{if(e.target.closest('.pin'))return;vp.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);moved=0;last=[e.clientX,e.clientY];if(ptrs.size==2){const [a,b]=[...ptrs.values()];pd=Math.hypot(a[0]-b[0],a[1]-b[1])}vp.classList.add('drag')});
vp.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,[e.clientX,e.clientY]);if(ptrs.size==2){const [a,b]=[...ptrs.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);const r=vp.getBoundingClientRect();zoomAt((a[0]+b[0])/2-r.left,(a[1]+b[1])/2-r.top,d/pd);pd=d;moved=99;return}
 const dx=e.clientX-last[0],dy=e.clientY-last[1];moved+=Math.abs(dx)+Math.abs(dy);if(moved>6){v.x+=dx;v.y+=dy;apply()}last=[e.clientX,e.clientY]});
const up=e=>{if(!ptrs.has(e.pointerId))return;const wasTap=ptrs.size==1&&moved<=6;ptrs.delete(e.pointerId);vp.classList.remove('drag');
 if(e.type==='pointerup'&&wasTap){if(adding||moving||pickCb){const r=world.getBoundingClientRect();startDraft((e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100)}else closePanel()}};
vp.addEventListener('pointerup',up);vp.addEventListener('pointercancel',up);

function visible(p){const q=$('#q').value.trim().toLowerCase();return (fc==='All'||p.cat===fc)&&(fs==='All'||eff(p)===fs)&&(!q||[p.n,p.nu,p.b,p.zone,p.loc,p.cat].join(' ').toLowerCase().includes(q))}
function pins(){ov.querySelectorAll('.pin:not(.draft)').forEach(n=>n.remove());let n=0;
 plants.forEach(p=>{if(!visible(p))return;n++;const b=document.createElement('button');b.className='pin'+(sel===p.id?' sel':'');b.style.cssText=`--c:${S[eff(p)].c}`;b.dataset.x=p.x;b.dataset.y=p.y;b.setAttribute('aria-label',`${p.n}, ${S[eff(p)].t}`);b.innerHTML=`${G[p.cat]}<span class="lb">${ur&&p.nu?p.nu:p.n}</span>`;b.onpointerdown=e=>e.stopPropagation();b.onclick=e=>{e.stopPropagation();select(p.id,false)};ov.appendChild(b)});refreshPosNodes();place();
 $('#count').textContent=plants.length?n+' of '+plants.length+' plants':loadMsg}
function filters(){const f=$('#filters');f.innerHTML='';
 const mk=(l,on,fn)=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.setAttribute('aria-pressed',on);b.onclick=fn;f.appendChild(b)};
 ['All','Trees','Shrubs','Medicinal','Flowering'].forEach(c=>mk(c==='All'?'All types':c,fc===c,()=>{fc=c;filters();pins();results()}));
 const sp=document.createElement('span');sp.style.cssText='width:1px;background:var(--line);margin:0 2px';f.appendChild(sp);
 ['All','healthy','water','treatment'].forEach(s=>mk(s==='All'?'Any health':S[s].t,fs===s,()=>{fs=s;filters();pins();results()}))}
function results(){const q=$('#q').value.trim(),ul=$('#results');if(!q){ul.classList.add('hidden');return}
 const m=plants.filter(visible);ul.innerHTML=m.length?m.map(p=>`<li><button data-i="${p.id}" class="w-full text-left px-3 py-2 rounded-xl cursor-pointer bg-transparent border-0" style="color:var(--tx)"><b style="color:${S[eff(p)].c}">●</b> ${p.n} <i class="text-xs" style="color:var(--mut)">${p.b} · ${p.zone}</i></button></li>`).join(''):'<li class="px-3 py-2 text-sm" style="color:var(--mut)">No plants match. Try another name or clear a filter.</li>';
 ul.classList.remove('hidden');ul.querySelectorAll('button').forEach(b=>b.onclick=()=>{select(+b.dataset.i,true);ul.classList.add('hidden')})}
$('#q').addEventListener('input',rafOnce(()=>{pins();results()}));

function select(id,fly){sel=id;const p=plants[id];pins();
 if(fly){const [cx,cy]=center(),s=Math.max(v.s,2);v.s=s;v.x=cx-p.x/100*W*s-(innerWidth>700?190:0);v.y=cy-p.y/100*H*s-(innerWidth>700?0:90);world.style.transition='transform .5s ease';apply();setTimeout(()=>world.style.transition='',520)}
 const c=S[eff(p)].c,pan=$('#panel');
 pan.innerHTML=`<div class="p-5" style="--c:${c}"><div id="phw"></div><div class="flex justify-between items-start gap-3"><div><h2 class="text-2xl m-0">${p.n}</h2><div class="italic" style="color:var(--mut)">${p.b}</div>${p.nu?`<div class="serif text-lg" style="direction:rtl;text-align:left">${p.nu}</div>`:''}</div><button class="ctl glass" id="x" aria-label="Close panel" style="flex:none">✕</button></div>
 <div class="flex flex-wrap gap-2 mt-3"><span class="chip" style="border-color:${c};color:${c}">● <span>${S[eff(p)].t}</span></span><span class="chip">${G[p.cat]} <span>${p.cat}</span></span>${eff(p)!==p.st?'<span class="chip" style="color:var(--wat);border-color:var(--wat)">⏰ <span>Overdue for water</span></span>':''}</div>
 <dl class="mt-4 mb-0 text-sm grid gap-1" style="grid-template-columns:auto 1fr;column-gap:14px"><dt style="color:var(--mut)">Zone</dt><dd class="m-0">${p.zone}</dd><dt style="color:var(--mut)">Location</dt><dd class="m-0">${p.loc}</dd><dt style="color:var(--mut)">Last watered</dt><dd class="m-0">${ago(p.wd)}</dd><dt style="color:var(--mut)">Sunlight</dt><dd class="m-0">${p.sun}</dd><dt style="color:var(--mut)">Map point</dt><dd class="m-0">${(+p.x).toFixed(1)}% left, ${(+p.y).toFixed(1)}% top</dd></dl>
 <div class="mt-4"><div class="flex justify-between text-sm mb-1"><span>Soil moisture</span><b>${p.m}%</b></div><div class="bar"><i style="width:${p.m}%"></i></div></div>
 <h3 class="serif text-base mt-5 mb-1">About this plant</h3><p class="text-sm m-0" style="line-height:1.6">${p.desc||'No description added yet.'}</p>
 <h3 class="serif text-base mt-4 mb-1">Why it matters</h3><p class="text-sm m-0" style="line-height:1.6">${p.eco||'—'}</p><h3 class="serif text-base mt-5 mb-1">Care log</h3><div class="text-sm" style="line-height:1.7">${(p.log||[]).slice(-5).reverse().map(l=>`<div><span style="color:var(--mut)">${l.d}</span> \u00b7 <b>${l.t}</b>${l.n?' \u2014 '+l.n:''}</div>`).join('')||'<span style="color:var(--mut)">No care recorded yet.</span>'}</div><div class="adm-only mt-3"><button class="btn w-full" id="mw">💧 Mark as watered today</button><div class="flex gap-2 mt-2"><select id="lt" style="width:auto"><option>Watered</option><option>Treated</option><option>Pruned</option><option>Fertilized</option><option>Note</option></select><input id="ln" placeholder="Note (optional)" maxlength="80"><button class="btn alt" id="la">Add</button></div></div><h3 class="serif text-base mt-5 mb-2 adm-only">Change status</h3><div class="flex gap-2 adm-only" id="stbtns">${Object.keys(S).map(k=>`<button class="chip flex-1" data-k="${k}" aria-pressed="${p.st===k}" style="padding:8px 4px;text-align:center;${p.st===k?`background:${S[k].c};color:#04120d;border-color:${S[k].c};font-weight:700`:`color:${S[k].c}`}">${S[k].t}</button>`).join('')}</div><div class="flex gap-2 mt-4 adm-only"><button class="btn alt flex-1" id="ed">✎ Edit</button><button class="btn alt flex-1" id="del" style="color:var(--bad)">🗑 Remove</button></div><button class="btn alt w-full mt-2" id="qr">▦ QR code</button></div>`;
 pan.classList.add('open');$('#x').onclick=closePanel;$('#ed').onclick=()=>openForm(p);
 $('#mw').onclick=()=>{careAdd(p,'Watered','');p.wd=iso(new Date());if(p.st==='water')p.st='healthy';save();select(id,false);toast('Marked as watered')};
 $('#la').onclick=()=>{const ty=$('#lt').value;careAdd(p,ty,esc($('#ln').value.trim()));if(ty==='Watered'){p.wd=iso(new Date());if(p.st==='water')p.st='healthy'}save();select(id,false)};
 $('#qr').onclick=()=>showQR(p);
 loadPhoto(p).then(src=>{const w=$('#phw');if(src&&w&&sel===id){w.style.marginBottom='12px';w.innerHTML='<img alt="" src="'+src+'" style="width:100%;max-height:210px;object-fit:cover;border-radius:14px">'}});document.querySelectorAll('#stbtns button').forEach(b=>b.onclick=()=>{if(p.st===b.dataset.k)return;p.st=b.dataset.k;save();select(id,false);toast('Status changed to '+S[eff(p)].t)});twice($('#del'),'🗑 Remove',()=>delPlant(id))}
function closePanel(){sel=null;$('#panel').classList.remove('open');pins()}

const tb=$('#addBtn');tb.onclick=()=>{adding=!adding;tb.setAttribute('aria-pressed',adding);tb.style.background=adding?'var(--ok)':'';tb.style.color=adding?'#04120d':'';tb.textContent=adding?'✕ Cancel dropping pin':'📍 Drop pin on map';vp.classList.toggle('adding',adding);if(adding){closePanel();toast('Tap anywhere on the map to drop a pin')}else clearDraft()};
function clearDraft(){const d=$('#draft');if(d){d.remove();refreshPosNodes()}draft=null}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),2600)}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#modal').classList.contains('hidden'))$('#fcancel').click();else closePanel()}});
addEventListener('resize',rafOnce(()=>{const r=vp.getBoundingClientRect();minS=Math.max(r.width/W,r.height/H);if(v.s<minS)v.s=minS;apply()}));
const esc=s=>String(s).replace(/[<>&"]/g,'');
const today=()=>iso(new Date());
function ago(w){const t=new Date(w+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);const d=Math.max(0,Math.round((n-t)/864e5));return t.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+(d?` (${d} day${d>1?'s':''} ago)`:' (today)')}
function twice(b,label,fn){b.onclick=()=>{if(b.dataset.s){fn()}else{b.dataset.s=1;b.textContent='Tap again to confirm';setTimeout(()=>{b.dataset.s='';b.textContent=label},3000)}}}
let editId=null,moving=false;
function showDraft(){clearDraft();const x=+$('#fx').value||0,y=+$('#fy').value||0;draft={x,y};const d=document.createElement('div');d.className='pin draft';d.id='draft';d.dataset.x=x;d.dataset.y=y;d.textContent='📍';ov.appendChild(d);refreshPosNodes();place();$('#fpos').textContent='Type coordinates, or choose the spot on the map.'}
function setPos(x,y){$('#fx').value=(+x).toFixed(1);$('#fy').value=(+y).toFixed(1);showDraft()}
function openForm(p,x,y){editId=p?p.id:null;$('#ftitle').textContent=p?'Edit plant':'Add a new plant';
 $('#fn').value=p?p.n:'';$('#fb').value=p&&p.b!=='Species not identified'?p.b:'';$('#fc').value=p?p.cat:'Trees';$('#fs').value=p?p.st:'healthy';$('#fz').value=p?p.zone:'';$('#fl').value=p?p.loc:'';$('#fm').value=p?p.m:40;$('#fsun').value=p?p.sun:'Full sun';$('#fw').value=p?p.wd:today();$('#fd').value=p?p.desc:'';$('#fe').value=p?p.eco:'';$('#fnu').value=p?p.nu||'':'';$('#fwi').value=p?p.wi||10:10;$('#fph').value='';$('#fmsg').textContent='';
 setPos(p?p.x:x,p?p.y:y);$('#modal').classList.remove('hidden');$('#fn').focus()}
function startDraft(x,y){if(pickCb){const fn=pickCb;pickCb=null;vp.classList.remove('adding');fn(x,y);return}if(moving){moving=false;setPos(x,y);vp.classList.toggle('adding',adding);$('#modal').classList.remove('hidden');return}openForm(null,x,y)}
$('#fx').oninput=$('#fy').oninput=showDraft;
$('#fmove').onclick=()=>{moving=true;$('#modal').classList.add('hidden');vp.classList.add('adding');toast('Tap the plant’s location on the map')};
$('#fcancel').onclick=()=>{$('#modal').classList.add('hidden');clearDraft();moving=false};
vp.addEventListener('dblclick',e=>{if(adding||moving||e.target.closest('.pin'))return;const r=vp.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,2)});
$('#newBtn').onclick=()=>{if(adding)tb.click();closePanel();const r=world.getBoundingClientRect(),b=vp.getBoundingClientRect(),cl=n=>Math.min(100,Math.max(0,n));openForm(null,cl((b.left+b.width/2-r.left)/r.width*100),cl((b.top+b.height/2-r.top)/r.height*100))};
const ov=$('#ov');
let _posNodes=[];
function refreshPosNodes(){_posNodes=[...ov.querySelectorAll('[data-x]')]}
function place(){
  const s=v.s;
  for(let i=0;i<_posNodes.length;i++){
    const n=_posNodes[i];
    n.style.setProperty('--px',(v.x+n.dataset.x/100*W*s)+'px');
    n.style.setProperty('--py',(v.y+n.dataset.y/100*H*s)+'px');
  }
}
[['Toba Pirmahal Rd',175,238],['Din Dairy Farm',110,112],['Bus Stand',466,126],['Library',430,372],['Jamia Masjid',178,372],['Admin Block',278,512],['Academic Block',622,422],['D Ground Quad',462,500],['Old Boys Hostel',848,374],['New Boys Hostel',892,456],['Girls Hostel',232,874],['Orchard',330,630],['Football Ground',735,744],['Poultry Lab',938,134],['Sports Field',740,215]].forEach(([t,x,y])=>{const l=document.createElement('div');l.className='ml';l.textContent=t;l.dataset.x=x/W*100;l.dataset.y=y/H*100;ov.appendChild(l)});
refreshPosNodes();
$('#mapMode').onclick=e=>{const sat=$('#base').style.display==='none';$('#base').style.display=sat?'block':'none';$('#art').style.display=sat?'none':'block';e.target.textContent=sat?'🗺 Illustrated map':'🛰 Satellite view'};
let admin=false,hasShared=false;
/* storage: localStorage for plants, admin account and GPS calibration; IndexedDB for photos (swap these helpers to talk to your own backend later) */
const LS_GEO='uaf-geo-v1';
const lsGet=k=>{try{const s=localStorage.getItem(k);return s?JSON.parse(s):null}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
let _pdb=null;
function photoDB(){if(!_pdb)_pdb=new Promise((res,rej)=>{if(!window.indexedDB)return rej(new Error('IndexedDB unavailable'));const r=indexedDB.open('uniflora',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))}).catch(e=>{_pdb=null;throw e});return _pdb}
function idb(mode,fn){return photoDB().then(db=>new Promise((res,rej)=>{const t=db.transaction('photos',mode),q=fn(t.objectStore('photos'));t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error)}))}
let adminPass = '';
try {
  if (sessionStorage.getItem('uf-admin') === '1') {
    adminPass = sessionStorage.getItem('uf-apw') || '';
    admin = !!adminPass;
  }
} catch (e) {}
function roleUI(){document.body.classList.toggle('adm',admin);$('#role').textContent=admin?'Admin':'Visitor';$('#roleBtn').textContent=admin?'🛡 Admin · Log out':'🔒 Admin login';if(!admin){if(adding)tb.click();$('#modal').classList.add('hidden')}}
$('#roleBtn').onclick = async () => {
  if (admin) {
    admin = false;
    adminPass = '';
    try {
      sessionStorage.removeItem('uf-admin');
      sessionStorage.removeItem('uf-apw');
    } catch (e) {}
    closePanel();
    roleUI();
    toast('Logged out');
    return;
  }

  const pw = prompt('Enter Admin Password:');
  if (!pw) return;

  try {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw })
    });
    if (!r.ok) {
      toast('Wrong admin password');
      return;
    }
    adminPass = pw;
    admin = true;
    try {
      sessionStorage.setItem('uf-admin', '1');
      sessionStorage.setItem('uf-apw', pw);
    } catch (e) {}
    roleUI();
    if (!hasShared) save();
    toast('Admin mode on');
  } catch (e) {
    toast('Could not reach server');
  }
};
async function loadPlants() {
  try {
    const r = await fetch('/api/plants', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error('Unexpected response');
    plants = data;
    norm(plants);
    loaded = hasShared = true;
    loadMsg = 'No plant records yet';
  } catch (e) {
    plants = [];
    loadMsg = 'Unable to load plant records';
    toast('Unable to load plant records. Check your connection and refresh.');
  }
  filters();
  pins();
  openHash();
}
loadPlants();
const BASE=location.href.split('#')[0].split('?')[0];
let geo=null,pickCb=null,hashDone=false,ur=false;const PH={},gx={};
function careAdd(p,t,n){p.log=(p.log||[]).concat([{d:iso(new Date()),t,n}]).slice(-40)}
function flyTo(x,y,s2){const [cx,cy]=center(),s=Math.max(v.s,s2||2.5);v.s=s;v.x=cx-x/100*W*s;v.y=cy-y/100*H*s;world.style.transition='transform .5s ease';apply();setTimeout(()=>world.style.transition='',520)}
/* photos (stored on the backend) */
async function loadPhoto(p) {
  if (!p || !p.uid) return '';
  if (PH[p.uid] !== undefined) return PH[p.uid];
  try {
    const r = await fetch('/api/photos/' + encodeURIComponent(p.uid), { cache: 'no-store' });
    if (!r.ok) {
      PH[p.uid] = '';
      return '';
    }
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    PH[p.uid] = url;
    return url;
  } catch (e) {
    return '';
  }
}
async function savePhoto(uid, img) {
  if (!admin || !adminPass) {
    toast('Admin login required to upload photos');
    return false;
  }
  try {
    const r = await fetch('/api/photos/' + encodeURIComponent(uid), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': adminPass
      },
      body: JSON.stringify({ image: img })
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (PH[uid] && PH[uid].startsWith('blob:')) URL.revokeObjectURL(PH[uid]);
    PH[uid] = data.url || ('/api/photos/' + encodeURIComponent(uid) + '?t=' + Date.now());
    return true;
  } catch (e) {
    toast('Photo upload failed: ' + (e.message || 'check connection'));
    return false;
  }
}
function shrink(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,520/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.72))};im.onerror=rej;im.src=r.result};r.onerror=rej;r.readAsDataURL(f)})}
function delPlant(id) {
  const p = plants[id];
  plants.splice(id, 1);
  norm(plants);
  if (p.uid) {
    if (PH[p.uid] && PH[p.uid].startsWith('blob:')) URL.revokeObjectURL(PH[p.uid]);
    delete PH[p.uid];
    if (admin && adminPass) {
      fetch('/api/photos/' + encodeURIComponent(p.uid), {
        method: 'DELETE',
        headers: { 'x-admin-password': adminPass }
      }).catch(() => {});
    }
  }
  save();
  closePanel();
  toast(p.n + ' removed');
}
/* QR */
function showQR(p){const url=BASE+'#plant-'+p.uid,qr=qrcode(0,'M');qr.addData(url);qr.make();$('#qrb').innerHTML=`<div style="background:#fff;padding:12px;border-radius:12px;display:inline-block;width:240px">${qr.createSvgTag({scalable:true})}</div><h3 class="serif mt-3 mb-1">${p.n}</h3><div class="text-xs" style="word-break:break-all;color:var(--mut);max-width:260px">${url}</div>`;$('#qrm').classList.remove('hidden')}
$('#qrx').onclick=()=>$('#qrm').classList.add('hidden');
function openHash(){const m=location.hash.match(/^#plant-([A-Za-z0-9]+)$/);if(!m)return;const p=plants.find(q=>q.uid===m[1]);if(p){hashDone=true;select(p.id,true)}}
addEventListener('hashchange',()=>{hashDone=false;openHash()});
/* list, stats, CSV */
function listView(){const sc=k=>plants.filter(p=>eff(p)===k).length,card=(l,n,c)=>`<div class="rounded-2xl p-3" style="background:rgba(255,255,255,.06);border:1px solid var(--line)"><div class="text-2xl serif" style="color:${c||'var(--tx)'}">${n}</div><div class="text-xs" style="color:var(--mut)">${l}</div></div>`;
 $('#lvs').innerHTML=`<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">${card('Total plants',plants.length)}${card('Healthy',sc('healthy'),S.healthy.c)}${card('Needs water',sc('water'),S.water.c)}${card('Under treatment',sc('treatment'),S.treatment.c)}</div><div class="flex flex-wrap gap-2 mb-3">${Object.keys(G).map(k=>`<span class="chip">${G[k]} <span>${k}</span>: ${plants.filter(p=>p.cat===k).length}</span>`).join('')}</div>`;
 const m=plants.filter(visible);
 $('#lvt').innerHTML=m.length?`<table class="w-full text-sm" style="border-collapse:collapse"><thead><tr style="color:var(--mut);text-align:left"><th class="p-2">Name</th><th class="p-2">Type</th><th class="p-2">Zone</th><th class="p-2">Status</th><th class="p-2">Last watered</th></tr></thead><tbody>${m.map(p=>`<tr data-i="${p.id}" tabindex="0" style="cursor:pointer;border-top:1px solid var(--line)"><td class="p-2"><b>${p.n}</b>${p.nu?`<div style="direction:rtl;text-align:left">${p.nu}</div>`:''}</td><td class="p-2">${G[p.cat]} <span>${p.cat}</span></td><td class="p-2">${p.zone}</td><td class="p-2" style="color:${S[eff(p)].c}">\u25cf <span>${S[eff(p)].t}</span></td><td class="p-2">${p.wd}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mut)">No plants match the current search and filters.</p>';
 $('#lvt').querySelectorAll('tr[data-i]').forEach(r=>{const go=()=>{$('#lv').classList.add('hidden');select(+r.dataset.i,true)};r.onclick=go;r.onkeydown=e=>{if(e.key==='Enter')go()}});
 $('#csvbox').classList.add('hidden');$('#lv').classList.remove('hidden')}
const COLS=['uid','name','botanical','category','zone','location','status','moisture','sunlight','last_watered','water_every_days','left_pct','top_pct','description','ecology','urdu_name'];
const qc=s=>{s=String(s==null?'':s);return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
function toCSV(){return [COLS.join(',')].concat(plants.map(p=>[p.uid,p.n,p.b,p.cat,p.zone,p.loc,p.st,p.m,p.sun,p.wd,p.wi||10,(+p.x).toFixed(2),(+p.y).toFixed(2),p.desc,p.eco,p.nu].map(qc).join(','))).join('\n')}
function parseCSV(t){const rows=[];let r=[],f='',qt=false;for(let i=0;i<t.length;i++){const c=t[i];if(qt){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else qt=false}else f+=c}else if(c==='"')qt=true;else if(c===','){r.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;r.push(f);f='';if(r.some(x=>x!==''))rows.push(r);r=[]}else f+=c}r.push(f);if(r.some(x=>x!==''))rows.push(r);return rows}
function importCSV(t){const rows=parseCSV(t.trim());if(rows.length<2)throw new Error('No data rows found.');const h=rows[0].map(x=>x.trim().toLowerCase()),ix=k=>h.indexOf(k);if(ix('name')<0)throw new Error('The file needs a "name" column.');let add=0,upd=0;
 rows.slice(1).forEach(r=>{const g=k=>ix(k)<0?'':String(r[ix(k)]||'').trim(),lc=s=>g(s).toLowerCase();
  const o={n:esc(g('name')),b:esc(g('botanical'))||'Species not identified',cat:['Trees','Shrubs','Medicinal','Flowering'].find(c=>c.toLowerCase()===lc('category'))||'Trees',zone:esc(g('zone'))||'Unassigned',loc:esc(g('location'))||'Not specified',st:['healthy','water','treatment'].includes(lc('status'))?lc('status'):'healthy',m:Math.min(100,Math.max(0,+g('moisture')||0)),sun:['Full sun','Partial shade','Shade'].find(s=>s.toLowerCase()===lc('sunlight'))||'Full sun',wd:/^\d{4}-\d\d-\d\d$/.test(g('last_watered'))?g('last_watered'):iso(new Date()),wi:Math.min(365,Math.max(1,+g('water_every_days')||10)),x:Math.min(100,Math.max(0,+g('left_pct')||50)),y:Math.min(100,Math.max(0,+g('top_pct')||50)),desc:esc(g('description')),eco:esc(g('ecology')),nu:esc(g('urdu_name'))};
  if(!o.n)return;const uid=g('uid').replace(/[^A-Za-z0-9]/g,''),ex=uid&&plants.find(p=>p.uid===uid);
  if(ex){Object.assign(ex,o);upd++}else{o.uid=uid||'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);o.log=[];plants.push(o);add++}});
 norm(plants);save();pins();return [add,upd]}
$('#listBtn').onclick=listView;$('#lvx').onclick=()=>$('#lv').classList.add('hidden');
$('#csvx').onclick=()=>{$('#csvt').value=toCSV();$('#csvbox').classList.remove('hidden');$('#csvt').select();$('#csvmsg').textContent='Copy this text into a spreadsheet or save it as a .csv file to back it up.'};
$('#csvi').onclick=()=>{$('#csvt').value='';$('#csvbox').classList.remove('hidden');$('#csvmsg').textContent='Paste CSV text or choose a file, then press Apply import. A row whose uid matches a plant updates it; other rows are added.'};
$('#csvf').onchange=e=>{const f=e.target.files[0];if(f){const r=new FileReader();r.onload=()=>{$('#csvt').value=String(r.result)};r.readAsText(f)}};
$('#csvc').onclick=()=>{$('#csvt').select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}toast(ok?'Copied':'Press Ctrl+C to copy')};
$('#csva').onclick=()=>{if(!admin)return;try{const [a,u]=importCSV($('#csvt').value);toast(a+' added, '+u+' updated');listView()}catch(e){$('#csvmsg').textContent=e.message||'Could not read that CSV.'}};
/* GPS */
function locate(){if(!navigator.geolocation)return toast('Location is not available on this device.');if(!geo)return toast('GPS is not set up yet. An admin needs to calibrate it first.');
 navigator.geolocation.getCurrentPosition(pos=>{const la=pos.coords.latitude,lo=pos.coords.longitude,A=geo.a,B=geo.b,x=A.x+(lo-A.lng)*(B.x-A.x)/(B.lng-A.lng),y=A.y+(la-A.lat)*(B.y-A.y)/(B.lat-A.lat);
  if(!isFinite(x)||!isFinite(y)||x<0||x>100||y<0||y>100)return toast('You appear to be outside the campus map.');
  let d=$('#me');if(!d){d=document.createElement('div');d.id='me';d.className='me';ov.appendChild(d);refreshPosNodes()}d.dataset.x=x;d.dataset.y=y;place();flyTo(x,y)},()=>toast('Could not get your location. Check that location access is allowed.'),{enableHighAccuracy:true,timeout:10000})}
$('#locBtn').onclick=locate;
$('#gpsb').onclick=()=>{$('#lv').classList.add('hidden');$('#gm').classList.remove('hidden')};
function gpick(k){$('#gm').classList.add('hidden');pickCb=(x,y)=>{gx[k]={x,y};$('#gp'+k).textContent='Point '+k.toUpperCase()+' picked ('+x.toFixed(1)+'%, '+y.toFixed(1)+'%)';$('#gm').classList.remove('hidden')};vp.classList.add('adding');toast('Tap the landmark on the map')}
$('#gpa').onclick=()=>gpick('a');$('#gpb').onclick=()=>gpick('b');$('#gcancel').onclick=()=>$('#gm').classList.add('hidden');
$('#gf').onsubmit=async e=>{e.preventDefault();if(!admin)return;const a=+$('#gla').value,b=+$('#gna').value,c=+$('#glb').value,d=+$('#gnb').value;
 if(!gx.a||!gx.b)return toast('Pick both points on the map first.');
 if(!(Math.abs(a-c)>1e-5&&Math.abs(b-d)>1e-5)||Math.abs(gx.a.x-gx.b.x)<5||Math.abs(gx.a.y-gx.b.y)<5)return toast('Choose two landmarks that are clearly apart on the map and in their coordinates.');
 const g={a:{x:gx.a.x,y:gx.a.y,lat:a,lng:b},b:{x:gx.b.x,y:gx.b.y,lat:c,lng:d}};if(!lsSet(LS_GEO,g))return toast('Not saved: this browser blocked or filled its storage.');geo=g;$('#gm').classList.add('hidden');toast('GPS calibration saved')};
{const d=lsGet(LS_GEO);if(d&&d.a&&d.b&&isFinite(d.a.lat+d.b.lat+d.a.lng+d.b.lng))geo=d}
/* Urdu */
const UD={'Visitor':'\u0632\u0627\u0626\u0631','Admin':'\u0645\u0646\u062a\u0638\u0645','Healthy':'\u0635\u062d\u062a \u0645\u0646\u062f','Needs water':'\u067e\u0627\u0646\u06cc \u062f\u0631\u06a9\u0627\u0631 \u06c1\u06d2','Under treatment':'\u0632\u06cc\u0631 \u0639\u0644\u0627\u062c','All types':'\u062a\u0645\u0627\u0645 \u0627\u0642\u0633\u0627\u0645','Trees':'\u062f\u0631\u062e\u062a','Shrubs':'\u062c\u06be\u0627\u0691\u06cc\u0627\u06ba','Medicinal':'\u0627\u062f\u0648\u06cc\u0627\u062a\u06cc','Flowering':'\u067e\u06be\u0648\u0644\u062f\u0627\u0631','Any health':'\u06a9\u0648\u0626\u06cc \u0628\u06be\u06cc \u062d\u0627\u0644\u062a','Zone':'\u0639\u0644\u0627\u0642\u06c1','Location':'\u0645\u0642\u0627\u0645','Last watered':'\u0622\u062e\u0631\u06cc \u0628\u0627\u0631 \u067e\u0627\u0646\u06cc','Sunlight':'\u062f\u06be\u0648\u067e','Map point':'\u0646\u0642\u0634\u06d2 \u067e\u0631 \u0645\u0642\u0627\u0645','Soil moisture':'\u0645\u0679\u06cc \u06a9\u06cc \u0646\u0645\u06cc','About this plant':'\u0627\u0633 \u067e\u0648\u062f\u06d2 \u06a9\u06d2 \u0628\u0627\u0631\u06d2 \u0645\u06cc\u06ba','Why it matters':'\u06cc\u06c1 \u06a9\u06cc\u0648\u06ba \u0627\u06c1\u0645 \u06c1\u06d2','Care log':'\u0646\u06af\u06c1\u062f\u0627\u0634\u062a \u06a9\u0627 \u0631\u06cc\u06a9\u0627\u0631\u0688','No care recorded yet.':'\u0627\u0628\u06be\u06cc \u06a9\u0648\u0626\u06cc \u0631\u06cc\u06a9\u0627\u0631\u0688 \u0646\u06c1\u06cc\u06ba','Full sun':'\u067e\u0648\u0631\u06cc \u062f\u06be\u0648\u067e','Partial shade':'\u062c\u0632\u0648\u06cc \u0633\u0627\u06cc\u06c1','Shade':'\u0633\u0627\u06cc\u06c1','Change status':'\u062d\u0627\u0644\u062a \u062a\u0628\u062f\u06cc\u0644 \u06a9\u0631\u06cc\u06ba','Overdue for water':'\u067e\u0627\u0646\u06cc \u06a9\u06cc \u0645\u0642\u0631\u0631\u06c1 \u0645\u062f\u062a \u06af\u0632\u0631 \u06af\u0626\u06cc','\uff0b Add a New Plant':'\uff0b \u0646\u06cc\u0627 \u067e\u0648\u062f\u0627 \u0634\u0627\u0645\u0644 \u06a9\u0631\u06cc\u06ba','\ud83d\udccb List & stats':'\ud83d\udccb \u0641\u06c1\u0631\u0633\u062a \u0627\u0648\u0631 \u0627\u0639\u062f\u0627\u062f','\ud83d\udccd My location':'\ud83d\udccd \u0645\u06cc\u0631\u0627 \u0645\u0642\u0627\u0645','\ud83d\udef0 Satellite view':'\ud83d\udef0 \u0633\u06cc\u0679\u0644\u0627\u0626\u0679 \u0645\u0646\u0638\u0631','\ud83d\uddfa Illustrated map':'\ud83d\uddfa \u062a\u0635\u0648\u06cc\u0631\u06cc \u0646\u0642\u0634\u06c1','\ud83d\udd12 Admin login':'\ud83d\udd12 \u0645\u0646\u062a\u0638\u0645 \u0644\u0627\u06af \u0627\u0646','\ud83d\udee1 Admin \u00b7 Log out':'\ud83d\udee1 \u0645\u0646\u062a\u0638\u0645 \u00b7 \u0644\u0627\u06af \u0622\u0626\u0679','Plant list & stats':'\u067e\u0648\u062f\u0648\u06ba \u06a9\u06cc \u0641\u06c1\u0631\u0633\u062a \u0627\u0648\u0631 \u0627\u0639\u062f\u0627\u062f','Total plants':'\u06a9\u0644 \u067e\u0648\u062f\u06d2','Name':'\u0646\u0627\u0645','Type':'\u0642\u0633\u0645','Status':'\u062d\u0627\u0644\u062a','\u2713 Edit':'','\u270e Edit':'\u270e \u062a\u0631\u0645\u06cc\u0645','\ud83d\uddd1 Remove':'\ud83d\uddd1 \u062d\u0630\u0641 \u06a9\u0631\u06cc\u06ba','\u25a6 QR code':'\u25a6 \u06a9\u06cc\u0648 \u0622\u0631 \u06a9\u0648\u0688','\ud83d\udca7 Mark as watered today':'\ud83d\udca7 \u0622\u062c \u067e\u0627\u0646\u06cc \u062f\u06cc\u0627 \u06af\u06cc\u0627','Close':'\u0628\u0646\u062f \u06a9\u0631\u06cc\u06ba'};
const orig=new WeakMap();
function trNode(n){if(n.nodeType===3){const t=n.nodeValue.trim();if(!t)return;if(ur){const k=orig.get(n)||t;if(UD[k]){orig.set(n,k);n.nodeValue=n.nodeValue.replace(t,UD[k])}}else if(orig.has(n)){const k=orig.get(n);n.nodeValue=n.nodeValue.replace(UD[k],k);orig.delete(n)}}else if(n.nodeType===1&&!/^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|SVG)$/i.test(n.tagName)){n.childNodes.forEach(trNode)}}
let urObs=null;
function setUrObs(on){
  if(on&&!urObs){
    let pend=[],raf=0;
    urObs=new MutationObserver(ms=>{
      ms.forEach(m=>m.addedNodes.forEach(n=>pend.push(n)));
      if(!raf)raf=requestAnimationFrame(()=>{raf=0;const a=pend;pend=[];a.forEach(n=>{if(n.isConnected)trNode(n)})});
    });
    urObs.observe(document.body,{childList:true,subtree:true});
  }else if(!on&&urObs){
    urObs.disconnect();
    urObs=null;
  }
}
$('#langBtn').onclick=()=>{ur=!ur;setUrObs(ur);document.body.classList.toggle('ur',ur);trNode(document.body);$('#q').placeholder=ur?'\u067e\u0648\u062f\u06d2 \u06cc\u0627 \u062c\u06af\u06c1 \u062a\u0644\u0627\u0634 \u06a9\u0631\u06cc\u06ba':'Search plants or places';$('#langBtn').textContent=ur?'\ud83c\udf10 English':'\ud83c\udf10 \u0627\u0631\u062f\u0648';pins()};
setTimeout(openHash,60);

$('#form').onsubmit=async e=>{e.preventDefault();const btn=$('#form button[type=submit]'),msg=$('#fmsg'),name=esc($('#fn').value.trim());
 if(!name){msg.textContent='Please enter the plant name.';$('#fn').focus();return}
 btn.disabled=true;msg.textContent='Saving\u2026';
 try{const f=$('#fph').files[0];let img=null;if(f){try{img=await shrink(f)}catch(x){msg.textContent='Could not read that photo; saving without it\u2026'}}
  const o={n:name,b:esc($('#fb').value.trim())||'Species not identified',cat:$('#fc').value,zone:esc($('#fz').value.trim())||'Unassigned',loc:esc($('#fl').value.trim())||'Not specified',x:Math.min(100,Math.max(0,+$('#fx').value)),y:Math.min(100,Math.max(0,+$('#fy').value)),st:$('#fs').value,m:Math.min(100,Math.max(0,+$('#fm').value||0)),sun:$('#fsun').value,wd:$('#fw').value||iso(new Date()),desc:esc($('#fd').value.trim()),eco:esc($('#fe').value.trim()),nu:esc($('#fnu').value.trim()),wi:Math.min(365,Math.max(1,+$('#fwi').value||10))};
  const isEdit=editId!==null,old=isEdit?Object.assign({},plants[editId]):null;let id;
  if(isEdit){Object.assign(plants[editId],o);id=editId}else{o.id=plants.length;o.uid='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);o.log=[];plants.push(o);id=o.id}
  const ok=await save(true);
  if(!ok){if(old)Object.assign(plants[id],old);else plants.splice(id,1);norm(plants);pins();msg.textContent='Not saved: could not reach the server. Check your connection and try again.';btn.disabled=false;return}
  if (img) {
    const pOk = await savePhoto(plants[id].uid, img);
    if (!pOk) toast('Plant saved, but photo upload failed');
  }
  $('#modal').classList.add('hidden');clearDraft();msg.textContent='';pins();select(id,false);toast(isEdit?'Changes saved':'Plant added to the map');editId=null}
 catch(err){msg.textContent='Something went wrong: '+((err&&err.message)||'please try again')}
 btn.disabled=false};
/* collapsible header + controls (start collapsed on phones so the map is clear) */
const isMob=()=>innerWidth<=700;
function setHdr(o){$('#hdr').classList.toggle('off',!o);$('#hdrShow').classList.toggle('off',o);$('#hdrShow').setAttribute('aria-expanded',o);if(!o)$('#results').classList.add('hidden')}
function setCtl(o){$('#ctrlBody').classList.toggle('off',!o);const b=$('#ctrlTgl');b.textContent=o?'✕':'⚙';b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',o?'Hide controls':'Show controls')}
$('#hdrHide').onclick=()=>setHdr(false);$('#hdrShow').onclick=()=>setHdr(true);
$('#ctrlTgl').onclick=()=>setCtl($('#ctrlBody').classList.contains('off'));
setHdr(!isMob());setCtl(!isMob());
roleUI();
filters();pins();fit();
