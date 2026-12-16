const S={healthy:{c:'#34d399',t:'Healthy'},water:{c:'#fbbf24',t:'Needs water'},treatment:{c:'#f87171',t:'Under treatment'}};
const G={Trees:'🌳',Shrubs:'🌿',Medicinal:'💊',Flowering:'🌸',Fields:'🌾'};
let plants=[],loaded=false,loadMsg='Loading plants\u2026';
const $=s=>document.querySelector(s),vp=$('#vp'),world=$('#world');
const W=1051,H=893;let v={x:0,y:0,s:1},minS=.4,maxS=24;
let fc='All',fs='All',sel=null,selUid=null,draft=null;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');

const UR={Neem:'نیم',Shisham:'شیشم',Peepal:'پیپل',Jamun:'جامن',Bougainvillea:'بوگن ویلیا','Aloe Vera':'ایلوویرا',Moringa:'سہانجنا',Kikar:'کیکر',Oleander:'کنیر',Hibiscus:'گڑہل',Tulsi:'تلسی',Eucalyptus:'سفیدہ','Date Palm':'کھجور'};
function dAgo(w){const a=new Date(w+'T00:00:00'),n=new Date();n.setHours(0,0,0,0);return Math.max(0,Math.round((n-a)/864e5))}
function dueIn(p){return (p.wi||10)-dAgo(p.wd)}
function dueTxt(p){const d=dueIn(p);return d<0?'Overdue by '+(-d)+(d===-1?' day':' days'):d===0?'Water today':'Water in '+d+(d===1?' day':' days')}
function eff(p){return p.st==='healthy'&&dAgo(p.wd)>(p.wi||10)?'water':p.st}
function norm(a){a.forEach((p,i)=>{p.id=i;if(!p.uid)p.uid='sd'+i;if(p.nu===undefined)p.nu=UR[p.n]||'';if(!Array.isArray(p.log))p.log=[];if(!p.wi)p.wi=10;if(!p.wd)p.wd=iso(new Date());if(!p.ad)p.ad=p.wd;if(p.sown){if(!p.pd)p.pd=p.sown;delete p.sown}});if(selUid!==null){const i=a.findIndex(p=>p.uid===selUid);sel=i<0?null:i}}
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
 if(e.type==='pointerup'&&wasTap){if(moving||pickCb){const r=world.getBoundingClientRect();startDraft((e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100)}else if(ME&&ME.on){const r=world.getBoundingClientRect();meClick((e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H)}else closePanel()}};
vp.addEventListener('pointerup',up);vp.addEventListener('pointercancel',up);

/* search ignores case, Urdu diacritics and look-alike Arabic/Urdu letters */
const nz=s=>String(s==null?'':s).normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\u064A\u0649]/g,'\u06CC').replace(/\u0643/g,'\u06A9').replace(/[\u0647\u0629\u06BE]/g,'\u06C1').replace(/\s+/g,' ').trim();
function visible(p){const q=nz($('#q').value);return (fc==='All'||p.cat===fc)&&(fs==='All'||eff(p)===fs)&&(!q||nz([p.n,p.nu,p.b,p.zone,p.loc,p.cat].join(' ')).includes(q))}
function pins(){ov.querySelectorAll('.pin:not(.draft)').forEach(n=>n.remove());let n=0;
 plants.forEach(p=>{if(!visible(p))return;n++;const b=document.createElement('button');b.className='pin'+(sel===p.id?' sel':'');b.dataset.cat=p.cat;b.style.cssText=`--c:${S[eff(p)].c}`;b.dataset.x=p.x;b.dataset.y=p.y;b.setAttribute('aria-label',`${p.n}, ${S[eff(p)].t}`);b.innerHTML=`${G[p.cat]}<span class="lb">${ur&&p.nu?p.nu:p.n}</span>`;b.onpointerdown=e=>e.stopPropagation();b.onclick=e=>{e.stopPropagation();select(p.id,false)};ov.appendChild(b)});refreshPosNodes();place();
 $('#count').textContent=plants.length?n+' of '+plants.length+' plants':loadMsg}
function filters(){const f=$('#filters');f.innerHTML='';
 const mk=(l,on,fn)=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.setAttribute('aria-pressed',on);b.onclick=fn;f.appendChild(b)};
 ['All','Trees','Shrubs','Medicinal','Flowering','Fields'].forEach(c=>mk(c==='All'?'All types':c,fc===c,()=>{fc=c;filters();pins();results()}));
 const sp=document.createElement('span');sp.style.cssText='width:1px;background:var(--line);margin:0 2px';f.appendChild(sp);
 ['All','healthy','water','treatment'].forEach(s=>mk(s==='All'?'Any health':S[s].t,fs===s,()=>{fs=s;filters();pins();results()}))}
function results(){const q=$('#q').value.trim(),ul=$('#results');if(!q){ul.classList.add('hidden');return}
 const m=plants.filter(visible);ul.innerHTML=m.length?m.map(p=>`<li><button data-i="${p.id}" class="w-full text-left px-3 py-2 rounded-xl cursor-pointer bg-transparent border-0" style="color:var(--tx)"><b style="color:${S[eff(p)].c}">●</b> ${p.n} <i class="text-xs" style="color:var(--mut)">${p.b} · ${p.zone}</i>${dueIn(p)<=0?` <span class="text-xs" style="color:var(--wat)">💧 ${dueTxt(p)}</span>`:''}</button></li>`).join(''):'<li class="px-3 py-2 text-sm" style="color:var(--mut)">No plants match. Try another name or clear a filter.</li>';
 ul.classList.remove('hidden');ul.querySelectorAll('button').forEach(b=>b.onclick=()=>{select(+b.dataset.i,true);ul.classList.add('hidden')})}
$('#q').addEventListener('input',rafOnce(()=>{pins();results()}));

function waterCard(p){
  const d=dueIn(p),col=d<0?'var(--bad)':d===0?'var(--wat)':'var(--ok)',bg=d<0?'rgba(248,113,113,.12)':d===0?'rgba(251,191,36,.13)':'rgba(52,211,153,.10)';
  return `<div id="wcard" class="mt-4 rounded-2xl p-4" style="--c:${col};border:2px solid ${col};background:${bg}">
  <div class="flex justify-between items-center text-xs" style="color:var(--mut);text-transform:uppercase;letter-spacing:.06em"><b>Water reminder</b><span style="text-transform:none;letter-spacing:0">Every ${p.wi||10} days</span></div>
  <div class="flex items-center gap-3 mt-3"><span aria-hidden="true" style="font-size:38px;line-height:1">💧</span><div><div class="serif" style="font-size:24px;line-height:1.15;font-weight:700;color:${col}">${dueTxt(p)}</div><div class="text-sm mt-1" style="color:var(--mut)">Last watered: ${ago(p.wd)}</div></div></div>
  <div class="mt-4"><div class="flex justify-between text-sm mb-1"><span>Soil moisture</span><b>${p.m}%</b></div><div class="bar" style="height:12px"><i style="width:${p.m}%"></i></div></div>
  <button class="btn w-full adm-only mt-4" id="mw" style="padding:12px 16px;font-size:15px">💧 Mark as watered today</button>
</div>`}
function trBlock(p){
 if(eff(p)!=='treatment')return '';
 const e=v=>esc(v||''),has=p.tp||p.th||p.tn;
 const row=(l,v)=>v?`<div class="mb-2"><div class="text-xs" style="color:var(--mut)">${l}</div><div style="white-space:pre-wrap;line-height:1.55">${e(v)}</div></div>`:'';
 const ta=(id,l,v,ph,n)=>`<div class="mb-2"><label for="${id}">${l}</label><textarea id="${id}" rows="2" maxlength="${n}" placeholder="${ph}">${e(v)}</textarea></div>`;
 return `<div class="mt-5 rounded-2xl p-3" style="border:1px solid var(--bad);background:rgba(248,113,113,.08)"><h3 class="serif text-base m-0 mb-2" style="color:var(--bad)">🩺 Treatment</h3>
 <div class="text-sm vis-only">${has?row('Problem',p.tp)+row('How it is being treated',p.th)+row('Progress / latest update',p.tn):'<span style="color:var(--mut)">No treatment details added yet.</span>'}${p.ts?`<div class="text-xs" style="color:var(--mut)">Under treatment since ${e(p.ts)}</div>`:''}</div>
 <div class="text-sm adm-only">${ta('trp','Problem / what is wrong',p.tp,'e.g. Leaf-spot fungus on lower leaves',500)}${ta('trh','How it is being treated',p.th,'e.g. Neem oil spray every 3 days, pruned infected branches',600)}${ta('trn','Progress / latest update',p.tn,'e.g. Spots reduced after 2nd spray',600)}<div class="flex items-center gap-2"><button type="button" class="btn" id="trsave">Save treatment details</button>${p.ts?`<span class="text-xs" style="color:var(--mut)">Since ${e(p.ts)}</span>`:''}</div></div></div>`}
function select(id,fly){const p=plants[id];if(!p){closePanel();return}sel=id;selUid=p.uid;pins();
 if(fly){const [cx,cy]=center(),s=Math.max(v.s,2);v.s=s;v.x=cx-p.x/100*W*s-(innerWidth>700?190:0);v.y=cy-p.y/100*H*s-(innerWidth>700?0:90);world.style.transition='transform .5s ease';apply();setTimeout(()=>world.style.transition='',520)}
 const c=S[eff(p)].c,pan=$('#panel');
 pan.innerHTML=`<div class="p-5" style="--c:${c}"><div id="phw"></div><div class="flex justify-between items-start gap-3"><div><h2 class="text-2xl m-0">${p.n}</h2><div class="italic" style="color:var(--mut)">${p.b}</div>${p.nu?`<div class="serif text-lg" style="direction:rtl;text-align:left">${p.nu}</div>`:''}</div><button class="ctl glass" id="x" aria-label="Close panel" style="flex:none">✕</button></div>
 <div class="flex flex-wrap gap-2 mt-3"><span class="chip" style="border-color:${c};color:${c}">● <span>${S[eff(p)].t}</span></span><span class="chip">${G[p.cat]} <span>${p.cat}</span></span>${eff(p)!==p.st?'<span class="chip" style="color:var(--wat);border-color:var(--wat)">⏰ <span>Overdue for water</span></span>':''}</div>
 <dl class="mt-4 mb-0 text-sm grid gap-1" style="grid-template-columns:auto 1fr;column-gap:14px"><dt style="color:var(--mut)">Zone</dt><dd class="m-0">${p.zone}</dd><dt style="color:var(--mut)">Location</dt><dd class="m-0">${p.loc}</dd><dt style="color:var(--mut)">${p.cat==='Fields'?'Sown':'Planted'}</dt><dd class="m-0">${p.pd?ago(p.pd):'\u2014'}</dd><dt style="color:var(--mut)">Added to UniFlora</dt><dd class="m-0">${p.ad?ago(p.ad):'\u2014'}</dd>${p.te&&p.st!=='treatment'?`<dt style="color:var(--mut)">Treatment completed</dt><dd class="m-0">${ago(p.te)}</dd>`:''}<dt style="color:var(--mut)">Sunlight</dt><dd class="m-0">${p.sun}</dd><dt style="color:var(--mut)">Map point</dt><dd class="m-0">${(+p.x).toFixed(1)}% left, ${(+p.y).toFixed(1)}% top</dd></dl>
 ${waterCard(p)}
 ${trBlock(p)}<h3 class="serif text-base mt-5 mb-1">${p.cat==='Fields'?'About this field':'About this plant'}</h3><p class="text-sm m-0" style="line-height:1.6">${p.desc||'No description added yet.'}</p>
 <h3 class="serif text-base mt-4 mb-1">${p.cat==='Fields'?'Crop notes':'Why it matters'}</h3><p class="text-sm m-0" style="line-height:1.6">${p.eco||'—'}</p><h3 class="serif text-base mt-5 mb-1">Care log</h3><div class="text-sm" style="line-height:1.7">${(p.log||[]).slice(-5).reverse().map(l=>`<div><span style="color:var(--mut)">${l.d}</span> \u00b7 <b>${l.t}</b>${l.n?' \u2014 '+l.n:''}${l.w?` <span style="color:var(--mut)">(by ${esc(l.w)})</span>`:''}</div>`).join('')||'<span style="color:var(--mut)">No care recorded yet.</span>'}</div><div class="adm-only mt-3"><div class="flex gap-2"><select id="lt" style="width:auto"><option>Watered</option><option>Treated</option><option>Pruned</option><option>Fertilized</option>${p.cat==='Fields'?'<option>Sown</option><option>Harvested</option><option>Sprayed</option>':''}<option>Note</option></select><input id="ln" placeholder="Note (optional)" maxlength="80"><button class="btn alt" id="la">Add</button></div></div><h3 class="serif text-base mt-5 mb-2 adm-only">Change status</h3><div class="flex gap-2 adm-only" id="stbtns">${Object.keys(S).map(k=>`<button class="chip flex-1" data-k="${k}" aria-pressed="${p.st===k}" style="padding:8px 4px;text-align:center;${p.st===k?`background:${S[k].c};color:#04120d;border-color:${S[k].c};font-weight:700`:`color:${S[k].c}`}">${S[k].t}</button>`).join('')}</div><div class="flex gap-2 mt-4 adm-only"><button class="btn alt flex-1" id="ed">✎ Edit</button><button class="btn alt flex-1" id="del" style="color:var(--bad)">🗑 Remove</button></div><button class="btn alt w-full mt-2" id="qr">▦ QR code</button></div>`;
 pan.classList.add('open');$('#x').onclick=closePanel;$('#ed').onclick=()=>openForm(p);
 $('#mw').onclick=()=>{careAdd(p,'Watered','');p.wd=iso(new Date());if(p.st==='water')p.st='healthy';save();select(id,false);toast('Marked as watered')};
 $('#la').onclick=()=>{const ty=$('#lt').value;careAdd(p,ty,esc($('#ln').value.trim()));if(ty==='Watered'){p.wd=iso(new Date());if(p.st==='water')p.st='healthy'}save();select(id,false)};
 $('#qr').onclick=()=>showQR(p);
 const trs=$('#trsave');if(trs)trs.onclick=()=>{const oldTn=p.tn||'';p.tp=esc($('#trp').value.trim());p.th=esc($('#trh').value.trim());p.tn=esc($('#trn').value.trim());if(!p.ts)p.ts=iso(new Date());if(p.tn&&p.tn!==oldTn)careAdd(p,'Treated',p.tn.slice(0,80));save();select(id,false);toast('Treatment details saved')};
 loadPhotos(p).then(()=>renderPhotos(p,0));document.querySelectorAll('#stbtns button').forEach(b=>b.onclick=()=>{if(p.st===b.dataset.k)return;const was=p.st;p.st=b.dataset.k;if(p.st==='treatment'&&was!=='treatment'){p.ts=iso(new Date());delete p.te;careAdd(p,'Treated','Treatment started')}else if(was==='treatment'&&p.st!=='treatment'){p.te=iso(new Date());careAdd(p,'Recovered','Treatment completed')}save();select(id,false);toast('Status changed to '+S[eff(p)].t)});twice($('#del'),'🗑 Remove',()=>delPlant(id))}
function closePanel(){sel=null;selUid=null;$('#panel').classList.remove('open');pins()}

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
 $('#fn').value=p?p.n:'';$('#fb').value=p&&p.b!=='Species not identified'?p.b:'';$('#fc').value=p?p.cat:'Trees';$('#fs').value=p?p.st:'healthy';$('#fz').value=p?p.zone:'';$('#fl').value=p?p.loc:'';$('#fm').value=p?p.m:40;$('#fsun').value=p?p.sun:'Full sun';$('#fw').value=p?p.wd:today();$('#fd').value=p?p.desc:'';$('#fe').value=p?p.eco:'';$('#fnu').value=p?p.nu||'':'';$('#fwi').value=p?p.wi||10:10;$('#fpd').value=p&&p.pd||'';fpdT();$('#fph').value='';$('#fmsg').textContent='';
 setPos(p?p.x:x,p?p.y:y);$('#modal').classList.remove('hidden');$('#fn').focus()}
function startDraft(x,y){if(pickCb){const fn=pickCb;pickCb=null;vp.classList.remove('adding');fn(x,y);return}if(moving){moving=false;setPos(x,y);vp.classList.remove('adding');$('#modal').classList.remove('hidden');return}openForm(null,x,y)}
$('#fx').oninput=$('#fy').oninput=showDraft;
$('#fmove').onclick=()=>{moving=true;$('#modal').classList.add('hidden');vp.classList.add('adding');toast('Tap the plant’s location on the map')};
$('#fcancel').onclick=()=>{$('#modal').classList.add('hidden');clearDraft();moving=false};
vp.addEventListener('dblclick',e=>{if(moving||(ME&&ME.on)||e.target.closest('.pin'))return;const r=vp.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,2)});
$('#newBtn').onclick=()=>{closePanel();const r=world.getBoundingClientRect(),b=vp.getBoundingClientRect(),cl=n=>Math.min(100,Math.max(0,n));openForm(null,cl((b.left+b.width/2-r.left)/r.width*100),cl((b.top+b.height/2-r.top)/r.height*100))};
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
/* storage: plants, photos, map and GPS calibration live on the server (see /api/*); localStorage helpers below are kept for small local settings */
const LS_GEO='uaf-geo-v1';
const lsGet=k=>{try{const s=localStorage.getItem(k);return s?JSON.parse(s):null}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
let adminPass = '', adminName = '';
try {
  if (sessionStorage.getItem('uf-admin') === '1') {
    adminPass = sessionStorage.getItem('uf-apw') || '';
    adminName = sessionStorage.getItem('uf-who') || '';
    admin = !!adminPass;
  }
} catch (e) {}
function roleUI(){document.body.classList.toggle('adm',admin);$('#role').textContent=admin?'Admin':'Visitor';$('#roleBtn').textContent=admin?'🛡 Admin · Log out':'🔒 Admin login';if(!admin){$('#modal').classList.add('hidden');if(typeof meClose==='function')meClose(true)}}
$('#roleBtn').onclick = async () => {
  if (admin) {
    admin = false;
    adminPass = '';
    adminName = '';
    try {
      sessionStorage.removeItem('uf-admin');
      sessionStorage.removeItem('uf-apw');
      sessionStorage.removeItem('uf-who');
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
    let saved = '';
    try { saved = localStorage.getItem('uf-who') || ''; } catch (e) {}
    const nm = prompt('Your name for the care log (optional):', saved);
    adminName = esc((nm || '').trim()).slice(0, 30);
    try {
      sessionStorage.setItem('uf-who', adminName);
      if (adminName) localStorage.setItem('uf-who', adminName);
    } catch (e) {}
    roleUI();
    if (!hasShared) save();
    toast('Admin mode on');
  } catch (e) {
    toast('Could not reach server');
  }
};
function netBar(msg){const b=$('#netbar');if(!b)return;if(msg){$('#netmsg').textContent=msg;b.classList.remove('off')}else b.classList.add('off')}
let loading=false;
async function loadPlants() {
  if (loading) return;
  loading = true;
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch('/api/plants', { cache: 'no-store', signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error('Unexpected response');
    plants = data;
    norm(plants);
    loaded = hasShared = true;
    loadMsg = 'No plant records yet';
    netBar('');
  } catch (e) {
    plants = [];
    loadMsg = 'Unable to load plant records';
    netBar(e.name === 'AbortError' ? 'Slow connection: plant records did not load in time.' : 'Unable to load plant records. Check your connection.');
  }
  clearTimeout(timer);
  loading = false;
  filters();
  pins();
  openHash();
}
$('#netretry').onclick=()=>{netBar('');loadPlants()};
addEventListener('online',()=>{if(!loaded)loadPlants()});
loadPlants();
const BASE=location.href.split('#')[0].split('?')[0];
let geo=null,pickCb=null,hashDone=false,ur=false;const gx={};
function careAdd(p,t,n){const e={d:iso(new Date()),t,n};if(adminName)e.w=adminName;p.log=(p.log||[]).concat([e]).slice(-40)}
function flyTo(x,y,s2){const [cx,cy]=center(),s=Math.max(v.s,s2||2.5);v.s=s;v.x=cx-x/100*W*s;v.y=cy-y/100*H*s;world.style.transition='transform .5s ease';apply();setTimeout(()=>world.style.transition='',520)}
/* photos (stored on the backend) */
const PHL={},MAXPH=12;
const phUrl=(uid,n,t)=>'/api/photos/'+encodeURIComponent(uid)+'/'+n+(t?'?t='+t:'');
async function loadPhotos(p){
  if(!p||!p.uid)return[];
  if(PHL[p.uid])return PHL[p.uid];
  try{
    const r=await fetch('/api/photos/'+encodeURIComponent(p.uid)+'/list',{cache:'no-store'});
    if(r.ok){const j=await r.json();return PHL[p.uid]=(j.slots||[]).map(n=>({n,url:phUrl(p.uid,n)}))}
    /* older server without the photo list: fall back to the single photo */
    const r1=await fetch('/api/photos/'+encodeURIComponent(p.uid),{cache:'no-store'});
    return PHL[p.uid]=r1.ok?[{n:1,url:'/api/photos/'+encodeURIComponent(p.uid)}]:[];
  }catch(e){return[]}
}
async function savePhoto(uid,img){
  if(!admin||!adminPass){toast('Admin login required to upload photos');return null}
  try{
    const r=await fetch('/api/photos/'+encodeURIComponent(uid),{method:'POST',headers:{'Content-Type':'application/json','x-admin-password':adminPass},body:JSON.stringify({image:img})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.error||'HTTP '+r.status);
    const item={n:j.n||1,url:j.url||phUrl(uid,j.n||1,Date.now())};
    if(PHL[uid])PHL[uid].push(item);
    return item;
  }catch(e){toast('Photo upload failed: '+(e.message||'check connection'));return null}
}
async function addPhotos(p,files){
  if(!admin||!adminPass){toast('Admin login required to upload photos');return 0}
  await loadPhotos(p);
  const room=MAXPH-(PHL[p.uid]||[]).length;files=[...files];
  if(files.length>room){toast(room>0?'Only '+room+' more photo'+(room>1?'s':'')+' fit (limit '+MAXPH+')':'Photo limit reached ('+MAXPH+')');files=files.slice(0,Math.max(0,room))}
  let ok=0;
  for(const f of files){let img;try{img=await shrink(f)}catch(e){toast('Could not read '+f.name);continue}if(await savePhoto(p.uid,img))ok++}
  return ok;
}
async function deletePhoto(uid,n){
  if(!admin||!adminPass)return false;
  try{
    const r=await fetch('/api/photos/'+encodeURIComponent(uid)+'/'+n,{method:'DELETE',headers:{'x-admin-password':adminPass}});
    if(!r.ok)throw new Error('HTTP '+r.status);
    PHL[uid]=(PHL[uid]||[]).filter(q=>q.n!==n);return true;
  }catch(e){toast('Could not remove the photo: '+(e.message||'check connection'));return false}
}
function renderPhotos(p,cur){
  const w=$('#phw');if(!w||sel!==p.id)return;
  const list=PHL[p.uid]||[];cur=Math.min(Math.max(0,cur||0),Math.max(0,list.length-1));
  let h='';
  if(list.length){
    h+=`<img id="phm" alt="${p.n} photo ${cur+1} of ${list.length}. Click to enlarge" title="Click to enlarge" tabindex="0" role="button" src="${list[cur].url}" style="width:100%;max-height:210px;object-fit:cover;border-radius:14px">`;
    if(list.length>1)h+=`<div class="flex gap-2 mt-2" style="overflow-x:auto;padding:2px">${list.map((q,i)=>`<img class="phth" data-i="${i}" alt="Photo ${i+1}" loading="lazy" decoding="async" tabindex="0" role="button" src="${q.url}" style="width:56px;height:56px;flex:none;object-fit:cover;border-radius:8px;cursor:pointer;outline:${i===cur?'2px solid var(--ok)':'1px solid var(--line)'}">`).join('')}</div>`;
  }
  h+=`<div class="adm-only flex flex-wrap gap-2 mt-2"><button type="button" class="chip" id="phadd">📷 Add photos</button>${list.length?'<button type="button" class="chip" id="phdel">🗑 Remove this photo</button>':''}<input type="file" id="phin" accept="image/*" multiple class="off"></div>`;
  w.style.marginBottom=(list.length||admin)?'12px':'';
  w.innerHTML=h;
  const open=()=>openLb(list.map(q=>q.url),cur,p.n),m=$('#phm');
  if(m){m.onclick=open;m.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}}
  if(m&&list.length>1){
    /* swipe the main photo left / right to change photo on a phone */
    let sx=null,sy=0;m.style.touchAction='pan-y';
    m.addEventListener('touchstart',e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
    m.addEventListener('touchend',e=>{if(sx===null)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;sx=null;
      if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))renderPhotos(p,(cur+(dx<0?1:-1)+list.length)%list.length)},{passive:true});
  }
  w.querySelectorAll('.phth').forEach(t=>{const go=()=>renderPhotos(p,+t.dataset.i);t.onclick=go;t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}}});
  const add=$('#phadd'),inp=$('#phin');
  if(add)add.onclick=()=>inp.click();
  if(inp)inp.onchange=async()=>{
    const fs=[...inp.files];inp.value='';if(!fs.length)return;
    add.disabled=true;add.textContent='Uploading\u2026';
    const n=await addPhotos(p,fs);
    if(n)toast(n+(n===1?' photo added':' photos added'));
    renderPhotos(p,n?(PHL[p.uid]||[]).length-1:cur);
  };
  const del=$('#phdel');
  if(del)twice(del,'🗑 Remove this photo',async()=>{if(await deletePhoto(p.uid,list[cur].n)){toast('Photo removed');renderPhotos(p,Math.max(0,cur-1))}});
}
/* photos are resized in the browser to about 2 MP (max 1920 px on the long side, 2.1 MP total) before upload */
const PH_MAX_EDGE=1920,PH_MAX_PIXELS=2.1e6,PH_MAX_BYTES=4.5e6;
const photoScale=(w,h)=>Math.min(1,PH_MAX_EDGE/Math.max(w,h),Math.sqrt(PH_MAX_PIXELS/(w*h)));
function shrink(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{
  const k=photoScale(im.width,im.height),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,c.width,c.height);
  let q=.82,out=c.toDataURL('image/jpeg',q);
  while(out.length*.75>PH_MAX_BYTES&&q>.5){q-=.08;out=c.toDataURL('image/jpeg',q)}
  res(out)};im.onerror=rej;im.src=r.result};r.onerror=rej;r.readAsDataURL(f)})}
function delPlant(id) {
  const p = plants[id];
  plants.splice(id, 1);
  norm(plants);
  if (p.uid) {
    delete PHL[p.uid];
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
let lvStatus='All',lvCat='All';
function listView(presetStatus){
 if(typeof presetStatus==='string'){lvStatus=presetStatus;lvCat='All'}
 const sc=k=>plants.filter(p=>eff(p)===k).length;
 const card=(key,l,n,c)=>{const a=lvStatus===key;return `<button type="button" data-st="${key}" aria-pressed="${a}" class="rounded-2xl p-3 text-left cursor-pointer transition" style="color:inherit;font:inherit;background:${a?'rgba(52,211,153,.18)':'rgba(255,255,255,.06)'};border:2px solid ${a?(c||'var(--ok)'):'var(--line)'}"><div class="text-2xl serif" style="color:${c||'var(--tx)'}">${n}</div><div class="text-xs" style="color:var(--mut)">${l}</div></button>`};
 $('#lvs').innerHTML=`<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">${card('All','Total plants',plants.length)}${card('healthy','Healthy',sc('healthy'),S.healthy.c)}${card('water','Needs water',sc('water'),S.water.c)}${card('treatment','Under treatment',sc('treatment'),S.treatment.c)}</div><div class="flex flex-wrap gap-2 mb-3"><button type="button" class="chip" data-cat="All" aria-pressed="${lvCat==='All'}">All: ${plants.length}</button>${Object.keys(G).map(k=>`<button type="button" class="chip" data-cat="${k}" aria-pressed="${lvCat===k}">${G[k]} <span>${k}</span>: ${plants.filter(p=>p.cat===k).length}</button>`).join('')}</div>`;
 const m=plants.filter(p=>(lvStatus==='All'||eff(p)===lvStatus)&&(lvCat==='All'||p.cat===lvCat));
 $('#lvt').innerHTML=m.length?`<table class="w-full text-sm" style="border-collapse:collapse"><thead><tr style="color:var(--mut);text-align:left"><th class="p-2">Name</th><th class="p-2">Type</th><th class="p-2">Zone</th><th class="p-2">Status</th><th class="p-2">Last watered</th><th class="p-2">Map</th></tr></thead><tbody>${m.map(p=>`<tr data-i="${p.id}" tabindex="0" style="cursor:pointer;border-top:1px solid var(--line)"><td class="p-2"><b>${p.n}</b>${p.nu?`<div style="direction:rtl;text-align:left">${p.nu}</div>`:''}</td><td class="p-2">${G[p.cat]} <span>${p.cat}</span></td><td class="p-2">${p.zone}</td><td class="p-2" style="color:${S[eff(p)].c}">\u25cf <span>${S[eff(p)].t}</span>${eff(p)==='treatment'&&p.tp?`<div class="text-xs" style="color:var(--mut)">${esc(p.tp).slice(0,70)}${p.tp.length>70?'…':''}</div>`:''}</td><td class="p-2">${p.wd}${dueIn(p)<=0?` <span style="color:var(--wat)">💧 ${dueTxt(p)}</span>`:''}</td><td class="p-2"><button type="button" class="chip go-pin" data-i="${p.id}">📍 Locate</button></td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mut)">No plants match this status and type.</p>';
 $('#lvs').querySelectorAll('button[data-st]').forEach(b=>{b.onclick=()=>{lvStatus=b.dataset.st;listView()}});
 $('#lvs').querySelectorAll('button[data-cat]').forEach(b=>{b.onclick=()=>{lvCat=lvCat===b.dataset.cat?'All':b.dataset.cat;listView()}});
 const go=i=>{$('#lv').classList.add('hidden');select(+i,true)};
 $('#lvt').querySelectorAll('tr[data-i]').forEach(r=>{r.onclick=()=>go(r.dataset.i);r.onkeydown=e=>{if(e.key==='Enter'&&e.target===r)go(r.dataset.i)}});
 $('#lvt').querySelectorAll('.go-pin').forEach(b=>{b.onclick=e=>{e.stopPropagation();go(b.dataset.i)}});
 $('#csvbox').classList.add('hidden');$('#lv').classList.remove('hidden')}
const COLS=['uid','name','botanical','category','zone','location','status','moisture','sunlight','last_watered','water_every_days','left_pct','top_pct','description','ecology','urdu_name','planted_date','added_date','treatment_started','treatment_completed','treatment_reason','treatment_method','treatment_progress'];
const qc=s=>{s=String(s==null?'':s);return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
function toCSV(){return [COLS.join(',')].concat(plants.map(p=>[p.uid,p.n,p.b,p.cat,p.zone,p.loc,p.st,p.m,p.sun,p.wd,p.wi||10,(+p.x).toFixed(2),(+p.y).toFixed(2),p.desc,p.eco,p.nu,p.pd||'',p.ad||'',p.ts||'',p.te||'',p.tp||'',p.th||'',p.tn||''].map(qc).join(','))).join('\n')}
function parseCSV(t){const rows=[];let r=[],f='',qt=false;for(let i=0;i<t.length;i++){const c=t[i];if(qt){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else qt=false}else f+=c}else if(c==='"')qt=true;else if(c===','){r.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;r.push(f);f='';if(r.some(x=>x!==''))rows.push(r);r=[]}else f+=c}r.push(f);if(r.some(x=>x!==''))rows.push(r);return rows}
function importCSV(t){const rows=parseCSV(t.trim());if(rows.length<2)throw new Error('No data rows found.');const h=rows[0].map(x=>x.trim().toLowerCase()),ix=k=>h.indexOf(k);if(ix('name')<0)throw new Error('The file needs a "name" column.');let add=0,upd=0;
 rows.slice(1).forEach(r=>{const g=k=>ix(k)<0?'':String(r[ix(k)]||'').trim(),lc=s=>g(s).toLowerCase();
  const o={n:esc(g('name')),b:esc(g('botanical'))||'Species not identified',cat:['Trees','Shrubs','Medicinal','Flowering','Fields'].find(c=>c.toLowerCase()===lc('category'))||'Trees',zone:esc(g('zone'))||'Unassigned',loc:esc(g('location'))||'Not specified',st:['healthy','water','treatment'].includes(lc('status'))?lc('status'):'healthy',m:Math.min(100,Math.max(0,+g('moisture')||0)),sun:['Full sun','Partial shade','Shade'].find(s=>s.toLowerCase()===lc('sunlight'))||'Full sun',wd:/^\d{4}-\d\d-\d\d$/.test(g('last_watered'))?g('last_watered'):iso(new Date()),wi:Math.min(365,Math.max(1,+g('water_every_days')||10)),x:Math.min(100,Math.max(0,+g('left_pct')||50)),y:Math.min(100,Math.max(0,+g('top_pct')||50)),desc:esc(g('description')),eco:esc(g('ecology')),nu:esc(g('urdu_name'))};
  if(!o.n)return;const dt=k=>/^\d{4}-\d\d-\d\d$/.test(g(k))?g(k):'',pdv=dt('planted_date')||dt('sown'),adv=dt('added_date'),tsv=dt('treatment_started'),tev=dt('treatment_completed');if(pdv)o.pd=pdv;if(adv)o.ad=adv;if(tsv)o.ts=tsv;if(tev)o.te=tev;const tr1=esc(g('treatment_reason')).slice(0,500),tr2=esc(g('treatment_method')).slice(0,600),tr3=esc(g('treatment_progress')).slice(0,600);if(tr1)o.tp=tr1;if(tr2)o.th=tr2;if(tr3)o.tn=tr3;const uid=g('uid').replace(/[^A-Za-z0-9]/g,''),ex=uid&&plants.find(p=>p.uid===uid);
  if(ex){Object.assign(ex,o);upd++}else{o.uid=uid||'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);o.log=[];if(!o.ad)o.ad=iso(new Date());plants.push(o);add++}});
 norm(plants);save();pins();return [add,upd]}
$('#listBtn').onclick=()=>listView('All');$('#lvx').onclick=()=>$('#lv').classList.add('hidden');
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
 const g={a:{x:gx.a.x,y:gx.a.y,lat:a,lng:b},b:{x:gx.b.x,y:gx.b.y,lat:c,lng:d}};if(!lsSet(LS_GEO,g))return toast('Not saved: this browser blocked or filled its storage.');geo=g;$('#gm').classList.add('hidden');saveGeo(g)};
{const d=lsGet(LS_GEO);if(d&&d.a&&d.b&&isFinite(d.a.lat+d.b.lat+d.a.lng+d.b.lng))geo=d}
/* calibration is shared from the server so every phone gets the same My location */
async function saveGeo(g){
  if(!admin||!adminPass){toast('GPS calibration saved on this device only. Log in as admin to share it.');return}
  try{
    const r=await fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json','x-admin-password':adminPass},body:JSON.stringify({geo:g})});
    if(!r.ok)throw new Error('HTTP '+r.status);
    toast('GPS calibration saved for everyone');
  }catch(e){toast('Saved on this device, but could not share it: '+(e.message||'check connection'))}
}
(async()=>{try{const r=await fetch('/api/config',{cache:'no-store'});if(!r.ok)return;const c=await r.json(),g=c&&c.geo;
  if(g&&g.a&&g.b&&isFinite(g.a.lat+g.b.lat+g.a.lng+g.b.lng)){geo=g;lsSet(LS_GEO,g)}}catch(e){}})();
/* Urdu */
const UD={'Visitor':'\u0632\u0627\u0626\u0631','Admin':'\u0645\u0646\u062a\u0638\u0645','Healthy':'\u0635\u062d\u062a \u0645\u0646\u062f','Needs water':'\u067e\u0627\u0646\u06cc \u062f\u0631\u06a9\u0627\u0631 \u06c1\u06d2','Under treatment':'\u0632\u06cc\u0631 \u0639\u0644\u0627\u062c','All types':'\u062a\u0645\u0627\u0645 \u0627\u0642\u0633\u0627\u0645','Trees':'\u062f\u0631\u062e\u062a','Shrubs':'\u062c\u06be\u0627\u0691\u06cc\u0627\u06ba','Medicinal':'\u0627\u062f\u0648\u06cc\u0627\u062a\u06cc','Flowering':'\u067e\u06be\u0648\u0644\u062f\u0627\u0631','Any health':'\u06a9\u0648\u0626\u06cc \u0628\u06be\u06cc \u062d\u0627\u0644\u062a','Zone':'\u0639\u0644\u0627\u0642\u06c1','Location':'\u0645\u0642\u0627\u0645','Last watered':'\u0622\u062e\u0631\u06cc \u0628\u0627\u0631 \u067e\u0627\u0646\u06cc','Sunlight':'\u062f\u06be\u0648\u067e','Map point':'\u0646\u0642\u0634\u06d2 \u067e\u0631 \u0645\u0642\u0627\u0645','Soil moisture':'\u0645\u0679\u06cc \u06a9\u06cc \u0646\u0645\u06cc','About this plant':'\u0627\u0633 \u067e\u0648\u062f\u06d2 \u06a9\u06d2 \u0628\u0627\u0631\u06d2 \u0645\u06cc\u06ba','Why it matters':'\u06cc\u06c1 \u06a9\u06cc\u0648\u06ba \u0627\u06c1\u0645 \u06c1\u06d2','Care log':'\u0646\u06af\u06c1\u062f\u0627\u0634\u062a \u06a9\u0627 \u0631\u06cc\u06a9\u0627\u0631\u0688','No care recorded yet.':'\u0627\u0628\u06be\u06cc \u06a9\u0648\u0626\u06cc \u0631\u06cc\u06a9\u0627\u0631\u0688 \u0646\u06c1\u06cc\u06ba','Full sun':'\u067e\u0648\u0631\u06cc \u062f\u06be\u0648\u067e','Partial shade':'\u062c\u0632\u0648\u06cc \u0633\u0627\u06cc\u06c1','Shade':'\u0633\u0627\u06cc\u06c1','Change status':'\u062d\u0627\u0644\u062a \u062a\u0628\u062f\u06cc\u0644 \u06a9\u0631\u06cc\u06ba','Overdue for water':'\u067e\u0627\u0646\u06cc \u06a9\u06cc \u0645\u0642\u0631\u0631\u06c1 \u0645\u062f\u062a \u06af\u0632\u0631 \u06af\u0626\u06cc','\uff0b Add a New Plant':'\uff0b \u0646\u06cc\u0627 \u067e\u0648\u062f\u0627 \u0634\u0627\u0645\u0644 \u06a9\u0631\u06cc\u06ba','\ud83d\udccb List & stats':'\ud83d\udccb \u0641\u06c1\u0631\u0633\u062a \u0627\u0648\u0631 \u0627\u0639\u062f\u0627\u062f','\ud83d\udccd My location':'\ud83d\udccd \u0645\u06cc\u0631\u0627 \u0645\u0642\u0627\u0645','\ud83d\udef0 Satellite view':'\ud83d\udef0 \u0633\u06cc\u0679\u0644\u0627\u0626\u0679 \u0645\u0646\u0638\u0631','\ud83d\uddfa Illustrated map':'\ud83d\uddfa \u062a\u0635\u0648\u06cc\u0631\u06cc \u0646\u0642\u0634\u06c1','\ud83d\udd12 Admin login':'\ud83d\udd12 \u0645\u0646\u062a\u0638\u0645 \u0644\u0627\u06af \u0627\u0646','\ud83d\udee1 Admin \u00b7 Log out':'\ud83d\udee1 \u0645\u0646\u062a\u0638\u0645 \u00b7 \u0644\u0627\u06af \u0622\u0626\u0679','Plant list & stats':'\u067e\u0648\u062f\u0648\u06ba \u06a9\u06cc \u0641\u06c1\u0631\u0633\u062a \u0627\u0648\u0631 \u0627\u0639\u062f\u0627\u062f','Total plants':'\u06a9\u0644 \u067e\u0648\u062f\u06d2','Name':'\u0646\u0627\u0645','Type':'\u0642\u0633\u0645','Status':'\u062d\u0627\u0644\u062a','\u2713 Edit':'','\u270e Edit':'\u270e \u062a\u0631\u0645\u06cc\u0645','\ud83d\uddd1 Remove':'\ud83d\uddd1 \u062d\u0630\u0641 \u06a9\u0631\u06cc\u06ba','\u25a6 QR code':'\u25a6 \u06a9\u06cc\u0648 \u0622\u0631 \u06a9\u0648\u0688','\ud83d\udca7 Mark as watered today':'\ud83d\udca7 \u0622\u062c \u067e\u0627\u0646\u06cc \u062f\u06cc\u0627 \u06af\u06cc\u0627','Close':'\u0628\u0646\u062f \u06a9\u0631\u06cc\u06ba','Fields':'\u06a9\u06be\u06cc\u062a','About this field':'\u06a9\u06be\u06cc\u062a \u06a9\u06d2 \u0628\u0627\u0631\u06d2 \u0645\u06cc\u06ba','Planted':'\u0644\u06af\u0627\u06cc\u0627 \u06af\u06cc\u0627','Added to UniFlora':'\u06cc\u0648\u0646\u06cc \u0641\u0644\u0648\u0631\u0627 \u0645\u06cc\u06ba \u0634\u0627\u0645\u0644','Treatment completed':'\u0639\u0644\u0627\u062c \u0645\u06a9\u0645\u0644','Water reminder':'\u067e\u0627\u0646\u06cc \u06a9\u06cc \u06cc\u0627\u062f \u062f\u06c1\u0627\u0646\u06cc','Crop notes':'\u0641\u0635\u0644 \u06a9\u06d2 \u0646\u0648\u0679\u0633','Sown':'\u0628\u0648\u0627\u0626\u06cc','Harvested':'\u06a9\u0679\u0627\u0626\u06cc','Sprayed':'\u0627\u0633\u067e\u0631\u06d2'};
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
 try{const files=[...$('#fph').files];
  const o={n:name,b:esc($('#fb').value.trim())||'Species not identified',cat:$('#fc').value,zone:esc($('#fz').value.trim())||'Unassigned',loc:esc($('#fl').value.trim())||'Not specified',x:Math.min(100,Math.max(0,+$('#fx').value)),y:Math.min(100,Math.max(0,+$('#fy').value)),st:$('#fs').value,m:Math.min(100,Math.max(0,+$('#fm').value||0)),sun:$('#fsun').value,wd:$('#fw').value||iso(new Date()),desc:esc($('#fd').value.trim()),eco:esc($('#fe').value.trim()),nu:esc($('#fnu').value.trim()),wi:Math.min(365,Math.max(1,+$('#fwi').value||10))};
  if($('#fpd').value)o.pd=$('#fpd').value;
  if(editId===null){o.ad=today();if(o.st==='treatment')o.ts=today()}
  else{const ps=plants[editId].st;if(ps==='treatment'&&o.st!=='treatment')o.te=today();else if(ps!=='treatment'&&o.st==='treatment'){o.ts=today();delete plants[editId].te}}
  const isEdit=editId!==null,old=isEdit?Object.assign({},plants[editId]):null;let id;
  if(isEdit){delete plants[editId].pd;Object.assign(plants[editId],o);id=editId}else{o.id=plants.length;o.uid='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);o.log=[];plants.push(o);id=o.id}
  const ok=await save(true);
  if(!ok){if(old){delete plants[id].pd;Object.assign(plants[id],old)}else plants.splice(id,1);norm(plants);pins();msg.textContent='Not saved: could not reach the server. Check your connection and try again.';btn.disabled=false;return}
  if (files.length) {
    const n = await addPhotos(plants[id], files);
    if (n < files.length) toast('Saved, but only ' + n + ' of ' + files.length + ' photos uploaded');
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

/* printable QR label sheet (admin) */
function qrSheet(){
  const cells=plants.map(p=>{const qr=qrcode(0,'M');qr.addData(BASE+'#plant-'+p.uid);qr.make();
    return `<div class="qrl"><div class="qrc">${qr.createSvgTag({scalable:true})}</div><b>${p.n}</b><i>${p.b}</i><span>${p.zone}</span></div>`}).join('');
  $('#qrsheet').innerHTML=`<div class="qrbar"><b>QR labels (${plants.length})</b><span>Scan opens the plant page</span><button class="btn" id="qrprint">🖨 Print</button><button class="btn alt" id="qrclose">Close</button></div><div class="qrgrid">${cells||'<p>No plants yet.</p>'}</div>`;
  $('#qrsheet').classList.remove('off');
  $('#qrprint').onclick=()=>window.print();
  $('#qrclose').onclick=()=>$('#qrsheet').classList.add('off');
}
$('#qrp').onclick=()=>{$('#lv').classList.add('hidden');qrSheet()};

/* ---------- campus map editor (admin): grass, roads, buildings, labels ---------- */
var ME={on:false,tool:null,sel:null,pts:[],els:[],saved:'[]',dirty:false,loaded:false};
const MEMIN={grass:3,building:3,road:2,label:1},MEICON={grass:'🌱',road:'🛣',building:'🏢',label:'🏷'},MEFILLS=['tr','cr','st','or','pl','dr','fg','fr','wt','sa','hg','pk'],
 MEGSTROKE={wt:'#3f8fb5',sa:'#b9a878',pk:'#6a6f6c',fg:'#2a5a36',fr:'#2a1c16',hg:'#17482a'},
 MEB={acad:['#d9ddd8','#8e948f'],house:['#e6e1d3','#9b9686'],mosque:['#cfe8d6','#5f9a74'],lab:['#6db6e0','#c7e4f4'],gh:['#a8e0c0','#e8fff0'],sports:['#e8c9a0','#a67c4a'],shed:['#b9a58a','#7d6a52'],tank:['#9fb59f','#6c8270']},
 MER={main:{c:'#555d5a',f:'#c4cac5',w:13,mid:1},street:{c:'#555d5a',f:'#c4cac5',w:9},lane:{c:'#6a726e',f:'#d3d8d3',w:6},foot:{c:'#b9a878',f:'#ece3c6',w:4},cycle:{c:'#8a4a45',f:'#d98a80',w:5},dirt:{c:'#7a5a40',f:'#a98562',w:6},canal:{c:'#2f6f8f',f:'#5db3d6',w:7}};
const meN=n=>Math.round(n*10)/10;
function meAnchor(el){
  const p=el.pts.map(q=>[+q[0],+q[1]]);
  if(el.type==='label')return p[0];
  if(el.type==='road'){
    let tot=0;for(let i=1;i<p.length;i++)tot+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
    let h=tot/2;
    for(let i=1;i<p.length;i++){const d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(h<=d&&d>0){const t=h/d;return[p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t]}h-=d}
    return p[0];
  }
  return[p.reduce((a,q)=>a+q[0],0)/p.length,p.reduce((a,q)=>a+q[1],0)/p.length];
}
function renderCustom(){
  const g=$('#custom-map'),lb=$('#custom-labels');if(!g||!lb)return;
  let s='';
  ME.els.forEach(el=>{
    const d='M'+el.pts.map(q=>(+q[0])+' '+(+q[1])).join('L');
    if(el.type==='grass'){const f=MEFILLS.includes(el.fill)?el.fill:'st';s+=`<path d="${d}Z" fill="url(#${f})" stroke="${MEGSTROKE[f]||'#2a5a36'}" stroke-width="1.2" stroke-linejoin="round"/>`}
    else if(el.type==='building'){const[f,k]=MEB[el.bs]||MEB.acad;s+=`<path d="${d}Z" fill="${f}" stroke="${k}" stroke-width="1.4" stroke-linejoin="round"/>`}
    else if(el.type==='road'){const st=MER[el.rs]||MER.street,w=Math.min(30,Math.max(2,+el.w||st.w));s+=`<path d="${d}" fill="none" stroke="${st.c}" stroke-width="${w+4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${st.f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`+(st.mid?`<path d="${d}" fill="none" stroke="#f2d46b" stroke-width="1.3" stroke-dasharray="8 6" stroke-linejoin="round"/>`:'')}
  });
  g.innerHTML=s;lb.innerHTML='';
  ME.els.forEach(el=>{if(!el.name)return;const[x,y]=meAnchor(el),l=document.createElement('div');l.className='ml';l.textContent=el.name;l.dataset.x=x/W*100;l.dataset.y=y/H*100;lb.appendChild(l)});
  refreshPosNodes();place();
}
function meHint(){
  const n=ME.pts.length,m=MEMIN[ME.tool];
  $('#meHint').textContent=!ME.tool?'Tap a shape on the map to select it (then delete it), or pick a tool above to draw.':ME.tool==='label'?'Type a name, then tap the map to place the label.':`Tap points on the map (${n} placed, need ${m}+), then press Finish.${ME.tool==='road'?'':' The shape closes automatically.'}`;
}
function meDraw(){
  const g=$('#me-draft');if(!g)return;const p=ME.pts;let s='';
  const sel=ME.els.find(e=>e.id===ME.sel);
  if(sel){
    const d='M'+sel.pts.map(q=>(+q[0])+' '+(+q[1])).join('L');
    if(sel.type==='label'){const[x,y]=meAnchor(sel);s+=`<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#fbbf24" stroke-width="3"/>`}
    else if(sel.type==='road')s+=`<path d="${d}" fill="none" stroke="rgba(251,191,36,.7)" stroke-width="${(+sel.w||9)+9}" stroke-linecap="round" stroke-linejoin="round"/>`;
    else s+=`<path d="${d}Z" fill="rgba(251,191,36,.2)" stroke="#fbbf24" stroke-width="3" stroke-linejoin="round"/>`;
  }
  if(p.length>1){const closed=ME.tool==='grass'||ME.tool==='building';s+=`<path d="M${p.map(q=>q[0]+' '+q[1]).join('L')}${closed?'Z':''}" fill="${closed?'rgba(255,255,255,.22)':'none'}" stroke="#fff" stroke-width="2.5" stroke-dasharray="6 4" stroke-linejoin="round" stroke-linecap="round"/>`}
  p.forEach((q,i)=>{s+=`<circle cx="${q[0]}" cy="${q[1]}" r="${i?4:6}" fill="${i?'#fbbf24':'#34d399'}" stroke="#04120d" stroke-width="1.5"/>`});
  g.innerHTML=s;meHint();
  const box=$('#meSelBox');if(box){box.classList.toggle('off',!sel);if(sel)$('#meSelTxt').textContent=MEICON[sel.type]+' '+(sel.name||sel.type)+' selected'}
}
function meDirty(){$('#meDirty').textContent=ME.dirty?'● Unsaved changes':'All changes saved'}
function meAdd(el){el.id='e'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);ME.els.push(el);ME.dirty=true;renderCustom();meList();meDirty()}
function meHit(x,y){
  const k=Math.max(.5,10/Math.max(v.s,.3));
  for(let i=ME.els.length-1;i>=0;i--){
    const el=ME.els[i],p=el.pts.map(q=>[+q[0],+q[1]]);
    if(el.type==='label'){if(Math.hypot(x-p[0][0],y-p[0][1])<=k*1.6)return el.id}
    else if(el.type==='road'){const r=(+el.w||9)/2+2+k/2;for(let j=1;j<p.length;j++){const[ax,ay]=p[j-1],[bx,by]=p[j],dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l2));if(Math.hypot(x-(ax+t*dx),y-(ay+t*dy))<=r)return el.id}}
    else{let c=false;for(let a=0,b=p.length-1;a<p.length;b=a++){if((p[a][1]>y)!==(p[b][1]>y)&&x<(p[b][0]-p[a][0])*(y-p[a][1])/(p[b][1]-p[a][1])+p[a][0])c=!c}if(c)return el.id}
  }
  return null;
}
function meClick(x,y){
  x=meN(Math.min(W,Math.max(0,x)));y=meN(Math.min(H,Math.max(0,y)));
  if(!ME.tool){ME.sel=meHit(x,y);meDraw();return}
  if(ME.tool==='label'){
    const nm=esc($('#meName').value.trim());
    if(!nm){toast('Type a name for the label first');$('#meName').focus();return}
    meAdd({type:'label',name:nm,pts:[[x,y]]});$('#meName').value='';return;
  }
  ME.pts.push([x,y]);meDraw();
}
function meDelete(id){
  const i=ME.els.findIndex(e=>e.id===id);if(i<0)return;
  ME.els.splice(i,1);if(ME.sel===id)ME.sel=null;
  ME.dirty=true;renderCustom();meList();meDirty();meDraw();toast('Deleted. Press Save map to keep this change.');
}
function meFinish(){
  const t=ME.tool;if(t==='label')return;
  if(ME.pts.length<MEMIN[t]){toast('Place at least '+MEMIN[t]+' points first');return}
  const el={type:t,name:esc($('#meName').value.trim()),pts:ME.pts.slice()};
  if(t==='grass')el.fill=$('#meFill').value;
  if(t==='building')el.bs=$('#meB').value;
  if(t==='road'){el.rs=$('#meR').value;el.w=Math.min(30,Math.max(2,Math.round(MER[el.rs].w*(+$('#meW').value||1)*10)/10))}
  ME.pts=[];$('#meName').value='';meAdd(el);meTool(null);toast('Shape added. Press Save map to keep it.');
}
function meTool(t){
  if(t&&t===ME.tool)t=null;
  ME.tool=t;ME.pts=[];if(t)ME.sel=null;
  document.querySelectorAll('#meTools button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));
  $('#meFillBox').classList.toggle('off',t!=='grass');
  $('#meBBox').classList.toggle('off',t!=='building');
  $('#meRBox').classList.toggle('off',t!=='road');
  $('#meWBox').classList.toggle('off',t!=='road');
  const draw=t==='grass'||t==='road'||t==='building';
  $('#meFinish').classList.toggle('off',!draw);$('#meUndo').classList.toggle('off',!draw);$('#meCancel').classList.remove('off');
  vp.classList.toggle('meing',!!t);
  meDraw();
}
function meList(){
  const L=$('#meList');$('#meCount').textContent=ME.els.length;
  L.innerHTML=ME.els.length?'':'<span style="color:var(--mut)">Nothing placed yet.</span>';
  ME.els.forEach((el,i)=>{
    const r=document.createElement('div');r.className='mrow';
    const ic=document.createElement('span');ic.className='ic';ic.textContent=MEICON[el.type];
    const inp=document.createElement('input');inp.value=el.name||'';inp.placeholder=el.type+' '+(i+1);inp.maxLength=60;inp.setAttribute('aria-label','Name of '+el.type+' '+(i+1));
    inp.oninput=()=>{el.name=esc(inp.value.trim());ME.dirty=true;renderCustom();meDirty()};
    const go=document.createElement('button');go.type='button';go.textContent='🎯';go.style.color='var(--tx)';go.setAttribute('aria-label','Show on map');
    go.onclick=()=>{ME.sel=el.id;meDraw();meList();const[x,y]=meAnchor(el);flyTo(x/W*100,y/H*100,2)};
    const del=document.createElement('button');del.type='button';del.textContent='🗑';del.setAttribute('aria-label','Delete');
    del.onclick=()=>meDelete(el.id);
    if(el.id===ME.sel)r.style.background='rgba(251,191,36,.15)';r.append(ic,inp,go,del);L.appendChild(r);
  });
}
async function meSave(){
  if(!admin||!adminPass){toast('Log in as admin to save the map');return}
  const b=$('#meSave');b.disabled=true;
  if(!ME.loaded){
    const why=await meLoad(true);
    if(!ME.loaded){toast(why);b.disabled=false;return}
  }
  try{
    const r=await fetch('/api/map',{method:'POST',headers:{'Content-Type':'application/json','x-admin-password':adminPass},body:JSON.stringify({elements:ME.els})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.error||'Save failed ('+r.status+')');
    ME.els=Array.isArray(j.elements)?j.elements:ME.els;ME.saved=JSON.stringify(ME.els);ME.dirty=false;ME.sel=null;
    renderCustom();meList();meDirty();meDraw();toast('Map saved');
  }catch(e){toast('Not saved: '+((e&&e.message)||'could not reach the server'))}
  b.disabled=false;
}
function meOpen(){
  if(!admin)return;
  closePanel();
  if($('#art').style.display==='none')$('#mapMode').click();
  ME.on=true;document.body.classList.add('me-on');vp.classList.add('meing');
  $('#mePanel').classList.remove('off');meTool(ME.tool);meList();meDirty();
}
function meClose(forced){
  if(!ME||!ME.on)return;
  if(ME.dirty){
    if(!forced&&!confirm('Discard unsaved map changes? Shapes you have not saved will be removed, and deleted shapes will come back.'))return;
    ME.els=JSON.parse(ME.saved);ME.dirty=false;renderCustom();
  }
  ME.on=false;ME.pts=[];ME.sel=null;ME.tool=null;meDraw();
  document.body.classList.remove('me-on');vp.classList.remove('meing');$('#mePanel').classList.add('off');
}
$('#mapEdBtn').onclick=()=>ME.on?meClose():meOpen();
$('#meClose').onclick=()=>meClose();
$('#meMin').onclick=()=>{const m=$('#mePanel').classList.toggle('min'),b=$('#meMin');b.textContent=m?'▲':'▼';b.setAttribute('aria-expanded',!m);b.setAttribute('aria-label',m?'Expand map editor':'Minimize map editor')};
$('#meSave').onclick=meSave;
$('#meFinish').onclick=meFinish;
$('#meUndo').onclick=()=>{ME.pts.pop();meDraw()};
$('#meCancel').onclick=()=>{
  if(ME.pts.length){ME.pts=[];meDraw();toast('Drawing cancelled');return}
  const keep=new Set(JSON.parse(ME.saved).map(e=>e.id)),n=ME.els.filter(e=>!keep.has(e.id)).length;
  if(!n){toast('Nothing to cancel');return}
  ME.els=ME.els.filter(e=>keep.has(e.id));
  if(ME.sel&&!ME.els.some(e=>e.id===ME.sel))ME.sel=null;
  ME.dirty=JSON.stringify(ME.els)!==ME.saved;
  renderCustom();meList();meDirty();meDraw();toast(n+(n===1?' unsaved shape':' unsaved shapes')+' cancelled');
};
$('#meSelDel').onclick=()=>{if(ME.sel)meDelete(ME.sel)};
document.querySelectorAll('#meTools button').forEach(b=>b.onclick=()=>meTool(b.dataset.t));
addEventListener('beforeunload',e=>{if(ME.dirty){e.preventDefault();e.returnValue=''}});
/* Loads the saved map. Returns an error message (or '' on success). A failed load blocks saving, so a bad connection can never wipe the saved map. */
async function meLoad(keepEdits){
  try{
    const r=await fetch('/api/map',{cache:'no-store'});
    if(r.status===404)return'The server has no /api/map route. Replace server.js with the new version and restart Node.';
    if(!r.ok)return'Could not load the map from the server (error '+r.status+').';
    const j=await r.json();
    if(!j||!Array.isArray(j.elements))return'The server sent an unexpected map response.';
    ME.saved=JSON.stringify(j.elements);
    if(!keepEdits||!ME.dirty){ME.els=j.elements;ME.dirty=false;renderCustom();if(ME.on){meList();meDirty()}}
    ME.loaded=true;return'';
  }catch(e){return'Could not reach the server to load the map. Check your connection.'}
}
meLoad();

/* ---------- photo lightbox: click a plant photo to view it full size, zoom and pan ---------- */
const LB={s:1,x:0,y:0,min:1,max:8,open:false,list:[],i:0,title:''};
const lbPtrs=new Map();let lbMoved=0,lbLast=null,lbPd=0,lbTap=0,lbStart=null,lbPinch=false;
function lbClamp(){
  const st=$('#lbst'),im=$('#lbimg'),sr=st.getBoundingClientRect(),w=im.offsetWidth*LB.s,h=im.offsetHeight*LB.s;
  const mx=Math.max(0,(w-sr.width)/2),my=Math.max(0,(h-sr.height)/2);
  LB.x=Math.min(mx,Math.max(-mx,LB.x));LB.y=Math.min(my,Math.max(-my,LB.y));
}
function lbApply(){lbClamp();$('#lbimg').style.transform=`translate(${LB.x}px,${LB.y}px) scale(${LB.s})`}
function lbZoom(f,px,py){
  const st=$('#lbst'),r=st.getBoundingClientRect(),s2=Math.min(LB.max,Math.max(LB.min,LB.s*f));
  if(px===undefined){px=r.width/2;py=r.height/2}
  /* keep the point under the cursor fixed (transform origin is the stage centre) */
  const cx=px-r.width/2,cy=py-r.height/2,k=s2/LB.s;
  LB.x=cx-(cx-LB.x)*k;LB.y=cy-(cy-LB.y)*k;LB.s=s2;
  if(s2<=LB.min){LB.x=0;LB.y=0}
  lbApply();
}
function lbReset(){LB.s=1;LB.x=0;LB.y=0;lbApply()}
function lbShow(first){
  const im=$('#lbimg'),n=LB.list.length;LB.s=1;LB.x=0;LB.y=0;lbPtrs.clear();
  im.style.transform='';im.alt=LB.title+' photo';im.src=LB.list[LB.i];
  $('#lbt').textContent=(LB.title||'')+(n>1?' ('+(LB.i+1)+'/'+n+')':'');
  $('#lbprev').classList.toggle('off',n<2);$('#lbnext').classList.toggle('off',n<2);
  if(first){$('#lb').classList.remove('off');LB.open=true;$('#lbx').focus()}
}
function openLb(list,i,title){LB.list=Array.isArray(list)?list:[list];LB.i=i||0;LB.title=title||'';lbShow(true)}
function lbStep(d){if(LB.list.length<2)return;LB.i=(LB.i+d+LB.list.length)%LB.list.length;lbShow(false)}
$('#lbprev').onclick=()=>lbStep(-1);$('#lbnext').onclick=()=>lbStep(1);
function closeLb(){if(!LB.open)return;LB.open=false;$('#lb').classList.add('off');$('#lbimg').removeAttribute('src');lbPtrs.clear()}
$('#lbin').onclick=()=>lbZoom(1.5);$('#lbout').onclick=()=>lbZoom(1/1.5);$('#lbfit').onclick=lbReset;$('#lbx').onclick=closeLb;
$('#lbimg').addEventListener('load',lbApply);
addEventListener('resize',()=>{if(LB.open)lbApply()});
$('#lbst').addEventListener('wheel',e=>{e.preventDefault();const r=$('#lbst').getBoundingClientRect();lbZoom(Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top)},{passive:false});
let lbTouchDbl=0;
$('#lbst').addEventListener('dblclick',e=>{if(Date.now()-lbTouchDbl<600)return;const r=$('#lbst').getBoundingClientRect();if(LB.s>1.05)lbReset();else lbZoom(2.5,e.clientX-r.left,e.clientY-r.top)});
$('#lbst').addEventListener('pointerdown',e=>{
  $('#lbst').setPointerCapture(e.pointerId);lbPtrs.set(e.pointerId,[e.clientX,e.clientY]);lbMoved=0;lbLast=[e.clientX,e.clientY];
  if(lbPtrs.size===1){lbStart=[e.clientX,e.clientY];lbPinch=false}else lbPinch=true;
  if(lbPtrs.size===2){const [a,b]=[...lbPtrs.values()];lbPd=Math.hypot(a[0]-b[0],a[1]-b[1])}
  $('#lbst').classList.add('drag');
});
$('#lbst').addEventListener('pointermove',e=>{
  if(!lbPtrs.has(e.pointerId))return;lbPtrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(lbPtrs.size===2){const [a,b]=[...lbPtrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),r=$('#lbst').getBoundingClientRect();
    if(lbPd)lbZoom(d/lbPd,(a[0]+b[0])/2-r.left,(a[1]+b[1])/2-r.top);lbPd=d;lbMoved=99;return}
  const dx=e.clientX-lbLast[0],dy=e.clientY-lbLast[1];lbMoved+=Math.abs(dx)+Math.abs(dy);
  if(LB.s>1.05){LB.x+=dx;LB.y+=dy;lbApply()}
  else if(!lbPinch&&lbStart&&LB.list.length>1)$('#lbimg').style.transform=`translate(${e.clientX-lbStart[0]}px,0)`;
  lbLast=[e.clientX,e.clientY];
});
const lbUp=e=>{
  if(!lbPtrs.has(e.pointerId))return;
  const wasTap=lbPtrs.size===1&&lbMoved<=6&&e.type==='pointerup';
  lbPtrs.delete(e.pointerId);if(!lbPtrs.size)$('#lbst').classList.remove('drag');
  if(lbPtrs.size===1){lbLast=[...lbPtrs.values()][0];lbPd=0}
  /* swipe left/right (when not zoomed in) shows the next / previous photo */
  if(!lbPtrs.size&&!lbPinch&&lbStart&&LB.s<=1.05){
    const dx=e.clientX-lbStart[0],dy=e.clientY-lbStart[1];
    if(e.type==='pointerup'&&LB.list.length>1&&Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy)){lbStart=null;lbStep(dx<0?1:-1);return}
    lbApply();
  }
  /* tap on the dark area around the picture closes it (the pointer is captured, so e.target is always the stage: test the picture's position instead); a double-tap zooms */
  const ir=$('#lbimg').getBoundingClientRect(),onImg=e.clientX>=ir.left&&e.clientX<=ir.right&&e.clientY>=ir.top&&e.clientY<=ir.bottom;
  if(wasTap&&!onImg){closeLb();return}
  if(wasTap&&e.pointerType==='touch'){const n=Date.now();if(n-lbTap<300){lbTouchDbl=n;const r=$('#lbst').getBoundingClientRect();if(LB.s>1.05)lbReset();else lbZoom(2.5,e.clientX-r.left,e.clientY-r.top);lbTap=0}else lbTap=n}
};
$('#lbst').addEventListener('pointerup',lbUp);$('#lbst').addEventListener('pointercancel',lbUp);
/* keyboard: Esc closes (before the panel's own Esc handler), + / - zoom, 0 resets */
document.addEventListener('keydown',e=>{
  if(!LB.open)return;
  if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();closeLb()}
  else if(e.key==='ArrowLeft'){e.preventDefault();lbStep(-1)}else if(e.key==='ArrowRight'){e.preventDefault();lbStep(1)}
  else if(e.key==='+'||e.key==='='){e.preventDefault();lbZoom(1.5)}
  else if(e.key==='-'||e.key==='_'){e.preventDefault();lbZoom(1/1.5)}
  else if(e.key==='0'){e.preventDefault();lbReset()}
},true);

/* ---------- planted / sown date label follows the category ---------- */
function fpdT(){$('#fpdl').textContent=$('#fc').value==='Fields'?'Sown date (optional)':'Planted date (optional)'}
$('#fc').addEventListener('change',fpdT);

console.info('UniFlora build 20261214c: photos resized to about 2 MP (max '+PH_MAX_EDGE+' px)');
