/* Taller de voz: TTS por concatenación de grabaciones propias. Sin servidores ni IA. */
const $=s=>document.querySelector(s), {SR,PH,SYL,VOW,itemOf,g2p,tokensOfName,planWord,xfade,cat,resample,normGain,trimSil,snapSel,suggest}=TTS;
let ctx; const AC=()=>ctx||(ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:SR}));
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(m,err){const t=$('#toast');t.textContent=m;t.className=err?'er':'';t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',3500)}
function show(t){document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id==t));document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==t));if(t=='lib')renderLib();if(t=='gen')refreshPlan();if(t=='guide')renderGuide();if(t=='quick'&&window.qRender)qRender();if(t=='twitch'&&window.twRender)twRender();if(t=='rec')rtip();if(t=='edit'&&ed)draw()}
$('#tabs').onclick=e=>e.target.dataset.t&&show(e.target.dataset.t);
const tipHTML=p=>`<b>Di «${esc(p.say)}»</b> <span class="tag">${({vocal:'vocal',syl:'sílaba',tsyl:'sílaba',exp:'sonido suelto · solo la consonante',tap:'sonido suelto · golpe de lengua'})[p.t]||'sonido suelto · sostenido'}</span><p>${esc(p.how)}</p>`;
function setTip(el,name){const p=itemOf(name);el.hidden=!p;if(p)el.innerHTML=tipHTML(p)}
const rtip=()=>setTip($('#rtip'),$('#rname').value),etip=()=>ed&&setTip($('#etip'),$('#ename').value);
$('#rname').oninput=rtip;

/* ---------- Almacenamiento (IndexedDB) ---------- */
const db=new Promise((ok,ko)=>{const r=indexedDB.open('vozdb',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
const tx=async(m,f)=>{const d=await db;return new Promise((ok,ko)=>{const t=d.transaction('clips',m),q=f(t.objectStore('clips'));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>ko(t.error)})};
let clips=[];const cache=new Map();
async function load(){clips=(await tx('readonly',s=>s.getAll())).sort((a,b)=>a.name.localeCompare(b.name))}
async function putClip(c){cache.delete(c.id);await tx('readwrite',s=>s.put(c));await load()}
async function delClip(id){cache.delete(id);await tx('readwrite',s=>s.delete(id));await load()}

/* ---------- Audio: WAV <-> Float32 mono ---------- */
function toWav(f){const b=new DataView(new ArrayBuffer(44+f.length*2)),s=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
 s(0,'RIFF');b.setUint32(4,36+f.length*2,true);s(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,SR,true);b.setUint32(28,SR*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);s(36,'data');b.setUint32(40,f.length*2,true);
 f.forEach((v,i)=>b.setInt16(44+i*2,Math.max(-1,Math.min(1,v))*32767,true));return new Blob([b],{type:'audio/wav'})}
async function decode(blob){const ab=await AC().decodeAudioData(await blob.arrayBuffer());return ab.getChannelData(0).slice()}
async function getData(c){if(!cache.has(c.id))cache.set(c.id,await decode(c.wav));return cache.get(c.id)}
const mkBuf=d=>{const b=AC().createBuffer(1,Math.max(1,d.length),SR);b.copyToChannel(d,0);return b};
let pv=null;function preview(d){stopPv();pv=AC().createBufferSource();pv.buffer=mkBuf(d);pv.connect(AC().destination);pv.start()}
function stopPv(){if(pv){try{pv.stop()}catch{}pv=null}}

/* ---------- Grabación ---------- */
let mr,chunks,stream,replaceId=null,tmr,t0r;
$('#rbtn').onclick=async()=>{
 if(mr&&mr.state=='recording'){mr.stop();return}
 if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Este navegador no permite grabar. Usa un servidor local (ver README).',1);
 try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}})}
 catch(e){return toast(e.name=='NotAllowedError'?'Permiso de micrófono denegado: actívalo en el candado de la barra de direcciones.':'No se pudo abrir el micrófono: '+e.message,1)}
 chunks=[];mr=new MediaRecorder(stream);mr.ondataavailable=e=>chunks.push(e.data);
 mr.onstop=async()=>{clearInterval(tmr);stream.getTracks().forEach(t=>t.stop());$('#rbtn').textContent='● Grabar';$('#rbtn').classList.remove('rec');$('#rinfo').textContent='';
  try{openEditor({data:await decode(new Blob(chunks)),name:$('#rname').value.trim(),id:replaceId,auto:true})}catch(e){toast('No se pudo leer la grabación: '+e.message,1)}};
 mr.start();t0r=Date.now();$('#rbtn').textContent='■ Parar';$('#rbtn').classList.add('rec');
 tmr=setInterval(()=>$('#rinfo').textContent='Grabando… '+((Date.now()-t0r)/1000).toFixed(1)+' s',100)};

/* ---------- Editor de forma de onda ---------- */
let ed=null,hist=[],drag=-1,esrc=null,playing=false,pFrom=0,pTo=0,pT0=0;
const wrap=$('#wrap'),inner=$('#inner'),cv=$('#cv'),ph=$('#ph');
function openEditor(o){stopEd();ed={...o,pps:1,buf:mkBuf(o.data)};const d=o.data.length/SR;ed.sel=[0,d];hist=[];
 $('#ename').value=o.name;$('#eempty').hidden=true;$('#ebox').hidden=false;show('edit');ed.pps=Math.min(wrap.clientWidth/d,30000/d);draw();etip();
 if(o.auto&&itemOf(o.name)){ed.sel=suggest(o.data,itemOf(o.name).t);draw();toast('Corte sugerido. Pulsa «▶ Selección» para comprobarlo y ajusta los bordes si hace falta.')}}
$('#ename').oninput=etip;
$('#bsil').onclick=()=>{if(!ed)return;hist.push([...ed.sel]);ed.sel=trimSil(ed.data);draw()};
$('#bsug').onclick=()=>{if(!ed)return;const p=itemOf($('#ename').value);if(!p)return toast('Pon como nombre el sonido (k, a, ch…) para sugerir el corte.',1);hist.push([...ed.sel]);ed.sel=suggest(ed.data,p.t);draw();toast('Corte sugerido: compruébalo con «▶ Selección».')};
const dur=()=>ed.data.length/SR;
function draw(){if(!ed)return;const n=ed.data.length,d=dur(),fit=Math.max(wrap.clientWidth,1)/d;ed.pps=Math.min(Math.max(ed.pps,fit),30000/d);
 const W=Math.max(wrap.clientWidth,Math.ceil(d*ed.pps)),H=220,k=W*devicePixelRatio>30000?1:devicePixelRatio;ed.W=W;
 inner.style.width=W+'px';cv.width=W*k;cv.height=H*k;cv.style.width=W+'px';cv.style.height=H+'px';
 const g=cv.getContext('2d');g.scale(k,k);const px=t=>t/d*W;g.fillStyle='#0f1114';g.fillRect(0,0,W,H);
 g.fillStyle='#1a1d22';g.fillRect(0,0,W,24);g.font='11px Consolas,monospace';g.textBaseline='middle';
 const steps=[.001,.002,.005,.01,.02,.05,.1,.2,.5,1,2,5,10,30,60,300],st=steps.find(s=>s*ed.pps>=80)||600;
 for(let t=0;t<=d;t+=st/5){const x=px(t),major=Math.abs(t/st-Math.round(t/st))<1e-6;g.fillStyle=major?'#aaa':'#555';g.fillRect(x,major?10:17,1,major?14:7);if(major){g.fillStyle='#ccc';g.fillText(t.toFixed(st<.01?3:st<.1?2:st<1?1:0)+'s',x+3,8)}}
 const mid=24+(H-24)/2,amp=(H-24)/2-4;g.fillStyle='#2e333c';g.fillRect(0,mid,W,1);g.fillStyle='#f2b134';
 for(let x=0;x<W;x++){const a=Math.floor(x/W*n),b=Math.max(a+1,Math.floor((x+1)/W*n)),sk=Math.max(1,Math.floor((b-a)/64));let lo=0,hi=0;
  for(let i=a;i<b&&i<n;i+=sk){const v=ed.data[i];if(v<lo)lo=v;if(v>hi)hi=v}g.fillRect(x,mid-hi*amp,1,(hi-lo)*amp+1)}
 const [s,e]=ed.sel;g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,24,px(s),H);g.fillRect(px(e),24,W-px(e),H);
 g.fillStyle='#59c48a';[s,e].forEach((t,i)=>{const x=px(t);g.fillRect(x-1,24,2,H);g.fillRect(i?x-12:x,24,12,30)});info()}
function info(){const [s,e]=ed.sel;$('#einfo').textContent=`Inicio ${s.toFixed(3)} s · Fin ${e.toFixed(3)} s · Duración ${((e-s)*1000).toFixed(0)} ms (total ${dur().toFixed(3)} s)`}
const tAt=ev=>Math.min(dur(),Math.max(0,(ev.clientX-cv.getBoundingClientRect().left)/ed.W*dur()));
cv.onpointerdown=ev=>{if(!ed)return;cv.setPointerCapture(ev.pointerId);const t=tAt(ev);hist.push([...ed.sel]);drag=Math.abs(t-ed.sel[0])<Math.abs(t-ed.sel[1])?0:1;move(t)};
cv.onpointermove=ev=>{if(drag>=0)move(tAt(ev))};cv.onpointerup=cv.onpointercancel=()=>{drag=-1};
function move(t){const m=.001;ed.sel[drag]=drag?Math.max(t,ed.sel[0]+m):Math.min(t,ed.sel[1]-m);ed.sel=ed.sel.map(v=>Math.min(dur(),Math.max(0,v)));draw()}
function zoom(f,ax=wrap.clientWidth/2){if(!ed)return;const t=(wrap.scrollLeft+ax)/ed.W*dur();ed.pps*=f;draw();wrap.scrollLeft=t/dur()*ed.W-ax}
$('#zin').onclick=()=>zoom(2);$('#zout').onclick=()=>zoom(.5);$('#zfit').onclick=()=>{ed.pps=0;draw();wrap.scrollLeft=0};
$('#zsel').onclick=()=>{const[s,e]=ed.sel;ed.pps=wrap.clientWidth*.8/(e-s);draw();wrap.scrollLeft=s/dur()*ed.W-wrap.clientWidth*.1};
wrap.addEventListener('wheel',ev=>{if(ev.ctrlKey&&ed){ev.preventDefault();zoom(ev.deltaY<0?1.25:.8,ev.clientX-wrap.getBoundingClientRect().left)}},{passive:false});
$('#bundo').onclick=()=>{if(hist.length){ed.sel=hist.pop();draw()}};$('#ball').onclick=()=>{hist.push([...ed.sel]);ed.sel=[0,dur()];draw()};
$('#b0').onclick=()=>{stopEd();setPh(0);wrap.scrollLeft=0};
const setPh=t=>{ph.style.left=(t/dur()*ed.W)+'px'};
function playEd(a,b){stopEd();const c=AC();c.resume();esrc=c.createBufferSource();esrc.buffer=ed.buf;esrc.connect(c.destination);esrc.start(0,a,b-a);
 pFrom=a;pTo=b;pT0=c.currentTime;playing=true;const me=esrc;esrc.onended=()=>{if(esrc===me){playing=false;setPh(pTo)}};requestAnimationFrame(tick)}
function tick(){if(!playing)return;const t=Math.min(pTo,pFrom+ctx.currentTime-pT0);setPh(t);const x=parseFloat(ph.style.left);
 if(x<wrap.scrollLeft||x>wrap.scrollLeft+wrap.clientWidth-20)wrap.scrollLeft=x-20;requestAnimationFrame(tick)}
function stopEd(){if(esrc){esrc.onended=null;try{esrc.stop()}catch{}esrc=null}playing=false;if(ctx)ctx.resume();if(ed)setPh(ed.sel[0])}
$('#bplay').onclick=()=>playEd(0,dur());$('#bsel').onclick=()=>playEd(ed.sel[0],ed.sel[1]);$('#bstop').onclick=stopEd;
$('#bpause').onclick=()=>{if(ctx)ctx.state=='running'?ctx.suspend():ctx.resume()};
$('#esave').onclick=async()=>{const name=$('#ename').value.trim();if(!name)return toast('Escribe un nombre para el fragmento.',1);
 const [s,e]=snapSel(ed.data,ed.sel),seg=ed.data.slice(Math.floor(s*SR),Math.ceil(e*SR));if(seg.length<10)return toast('La selección es demasiado corta.',1);
 const id=ed.id||crypto.randomUUID();await putClip({id,name,dur:seg.length/SR,wav:toWav(seg)});stopEd();ed=null;replaceId=null;$('#rname').value='';
 $('#ebox').hidden=true;$('#eempty').hidden=false;toast('Guardado «'+name+'»');show(itemOf(name)?'guide':'lib')};

/* ---------- Biblioteca ---------- */
const selIds=new Set();
const libList=()=>{const q=$('#q').value.trim().toLowerCase(),f=$('#flt').value;return clips.filter(c=>c.name.toLowerCase().includes(q)&&(!f||(f=='s')==(c.name.length<=3)))};
function libInfo(){const n=selIds.size;$('#lsel').textContent=n?n+' seleccionados':clips.length+' fragmentos';$('#bexp').textContent=n?'Exportar seleccionados ('+n+')':'Exportar copia';$('#bdels').disabled=!n;$('#bdela').disabled=!clips.length;
 const l=libList();$('#lall').checked=!!l.length&&l.every(c=>selIds.has(c.id))}
function renderLib(){[...selIds].forEach(id=>{if(!clips.some(c=>c.id==id))selIds.delete(id)});const l=libList();
 $('#list').innerHTML=l.length?l.map(c=>`<div class="item" data-id="${c.id}"><input type="checkbox" class="ck"${selIds.has(c.id)?' checked':''}><b>${esc(c.name)}</b><span>${(c.dur*1000).toFixed(0)} ms</span>
 <button data-a="p">▶</button><button data-a="e">Editar recorte</button><button data-a="n">Renombrar</button><button data-a="r">Regrabar</button><button data-a="d">Eliminar</button></div>`).join(''):'<p class="hint">No hay fragmentos. Graba el primero desde la Guía de sonidos.</p>';libInfo()}
$('#q').oninput=$('#flt').onchange=renderLib;
$('#list').onchange=ev=>{if(!ev.target.classList.contains('ck'))return;const id=ev.target.closest('.item').dataset.id;ev.target.checked?selIds.add(id):selIds.delete(id);libInfo()};
$('#lall').onchange=ev=>{libList().forEach(c=>ev.target.checked?selIds.add(c.id):selIds.delete(c.id));renderLib()};
$('#list').onclick=async ev=>{const a=ev.target.dataset.a,id=ev.target.closest('.item')?.dataset.id,c=clips.find(x=>x.id==id);if(!a||!c)return;
 if(a=='p')preview(await getData(c));
 if(a=='e')openEditor({data:await getData(c),name:c.name,id:c.id});
 if(a=='n'){const n=prompt('Nuevo nombre:',c.name);if(n&&n.trim()){await putClip({...c,name:n.trim()});renderLib()}}
 if(a=='r'){replaceId=c.id;$('#rname').value=c.name;show('rec');toast('Graba de nuevo «'+c.name+'»: sustituirá al anterior.')}
 if(a=='d'&&confirm('¿Eliminar «'+c.name+'»?')){await delClip(id);renderLib()}};
async function delMany(ids){ids.forEach(id=>cache.delete(id));await tx('readwrite',s=>{ids.forEach(id=>s.delete(id))});await load()}
$('#bdels').onclick=async()=>{const n=selIds.size;if(n&&confirm('¿Eliminar los '+n+' fragmentos seleccionados?')){await delMany([...selIds]);selIds.clear();renderLib();toast('Eliminados '+n+'.')}};
$('#bdela').onclick=async()=>{if(!clips.length)return;if(confirm('¿Eliminar TODA la biblioteca ('+clips.length+' fragmentos)? No se puede deshacer. Exporta una copia antes si quieres conservarla.')&&confirm('Última confirmación: borrar todo.')){const n=clips.length;await delMany(clips.map(c=>c.id));selIds.clear();renderLib();toast('Biblioteca vacía ('+n+' eliminados).')}};
const b64=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
const dl=(blob,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
$('#bexp').onclick=async()=>{const l=selIds.size?clips.filter(c=>selIds.has(c.id)):clips;if(!l.length)return toast('No hay nada que exportar.',1);
 dl(new Blob([JSON.stringify(await Promise.all(l.map(async c=>({id:c.id,name:c.name,dur:c.dur,wav:await b64(c.wav)}))))],{type:'application/json'}),selIds.size?'copia-voz-seleccion.json':'copia-voz.json');toast('Exportados '+l.length+' fragmentos.')};
$('#bimp').onclick=()=>$('#fimp').click();
$('#fimp').onchange=async ev=>{try{const arr=JSON.parse(await ev.target.files[0].text()),rows=[];
 for(const c of arr)rows.push({id:c.id,name:c.name,dur:c.dur,wav:await (await fetch(c.wav)).blob()});
 rows.forEach(r=>cache.delete(r.id));await tx('readwrite',s=>{rows.forEach(r=>s.put(r))});await load();renderLib();toast('Importados '+rows.length+' fragmentos.')}catch(e){toast('Copia no válida: '+e.message,1)}ev.target.value=''};

/* ---------- Guía de sonidos: 1 vocales · 2 sílabas · 3 sonidos sueltos ---------- */
const seseo=()=>$('#ses').checked;
const SHORT={cont:'Sostenlo ~1 s; deja el centro estable (150–250 ms).',exp:'Solo la consonante, justo antes de la vocal.',vocal:'Larga y constante; deja el centro estable.'};
const asItem=p=>({name:p.k,label:p.k,say:p.say,how:p.how,t:p.t,ej:p.ej,short:p.k=='rr'||p.k=='r'?p.how:SHORT[p.t]});
const STEPS=[{n:'Paso 1 · Vocales',items:PH.filter(p=>p.t=='vocal').map(asItem)},
 {n:'Paso 2 · Sílabas (cada consonante con las 5 vocales)',groups:TTS.CONS.map(c=>({c,items:SYL.filter(x=>x.c==c)}))},
 {n:'Paso 3 · Sonidos sueltos (solo la consonante)',items:PH.filter(p=>p.t!='vocal').map(asItem)}];
STEPS[1].items=SYL;const ALL=[...STEPS[0].items,...SYL,...STEPS[2].items];
const tkKey=n=>tokensOfName(n,false).join('.');let have=new Map(),gOpen=null;
const clipFor=n=>have.get(tkKey(n));
function renderGuide(){have=new Map();clips.forEach(c=>{const k=tkKey(c.name);if(!have.has(k))have.set(k,c)});
 const done=l=>l.filter(i=>clipFor(i.name)).length,tot=ALL.length,ok=done(ALL);
 $('#gcount').textContent=ok+' de '+tot;$('#gbar').style.width=ok/tot*100+'%';$('#gnext').hidden=ok==tot;
 if(gOpen==null){gOpen=STEPS.findIndex(s=>done(s.items)<s.items.length);if(gOpen<0)gOpen=0}
 const btn=(i)=>clipFor(i.name)?`<button data-a="p" title="Escuchar">▶</button><button data-a="r" title="Regrabar">↻</button>`:`<button data-a="r" class="big" title="Grabar">●</button>`;
 $('#gcards').innerHTML=STEPS.map((st,si)=>`<details data-s="${si}"${gOpen==si?' open':''}><summary>${st.n} <span class="cnt">${done(st.items)}/${st.items.length}</span></summary>`+
  (st.groups?st.groups.map(g=>{const p=PH.find(x=>x.k==g.c);return `<div class="sg"><div class="sgh"><b>${esc(g.c.toUpperCase())}</b><small>${esc(p.ej)}</small></div><div class="sgc">`+
    g.items.map(i=>`<div class="sy${clipFor(i.name)?' ok':''}" data-n="${esc(i.name)}" title="${esc(i.how)}"><span>${esc(i.label)}</span>${btn(i)}</div>`).join('')+'</div></div>'}).join('')
  :'<div class="cards">'+st.items.map(i=>`<div class="gc${clipFor(i.name)?' ok':''}" data-n="${esc(i.name)}"><div class="gl">${esc(i.label)}</div><div class="gm"><b>«${esc(i.say)}»</b><small>${esc(i.ej||'')}</small><p>${esc(i.short)}</p></div><div class="gb">${btn(i)}</div></div>`).join('')+'</div>')+'</details>').join('')}
$('#gcards').addEventListener('toggle',e=>{if(e.target.open&&e.target.dataset.s!=null)gOpen=+e.target.dataset.s},true);
function startRec(name){const c=clipFor(name);replaceId=c?c.id:null;$('#rname').value=name;show('rec');if(c)toast('Regrabar «'+name+'»: sustituirá al anterior.')}
$('#gcards').onclick=async ev=>{const a=ev.target.dataset.a,n=ev.target.closest('[data-n]')?.dataset.n;if(!a||!n)return;
 if(a=='p'){const c=clipFor(n);if(c)preview(await getData(c))}if(a=='r')startRec(n)};
$('#gnext').onclick=()=>{const i=ALL.find(i=>!clipFor(i.name));if(i)startRec(i.name)};

/* ---------- Generador por fonemas ----------
   Texto → fonemas → piezas grabadas (lo más largo posible). Lo que no esté entero se completa con sonidos sueltos. */
let plan=[];
function buildPlan(){const map=new Map();let maxL=1;
 clips.forEach(c=>{const t=tokensOfName(c.name,seseo());if(!t.length)return;const k=t.join('.');if(!map.has(k))map.set(k,c);maxL=Math.max(maxL,t.length)});
 plan=$('#gtext').value.split(/\s+/).map(w=>w.replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean).map(w=>({w,segs:planWord(g2p(w,seseo()),map,maxL)}))}
function refreshPlan(){buildPlan();const miss=new Set();
 $('#plan').innerHTML=plan.map((p,wi)=>'<div class="word"><small>'+esc(p.w)+'</small><div>'+p.segs.map((s,si)=>{if(!s.c)s.tk.forEach(t=>miss.add(t));
  return `<span class="chip${s.c?'':' no'}${s.ov?' ov':''}" data-w="${wi}" data-s="${si}" title="${s.c?(s.ov?'Se fusiona con la anterior · clic para escuchar':'Clic para escuchar'):'Falta grabar'}">${esc(s.t)}</span>`}).join('')+'</div></div>').join('');
 $('#gwarn').textContent=!clips.length?'No hay grabaciones todavía. Empieza por la Guía de sonidos.':miss.size?'Faltan estos sonidos: '+[...miss].join(', ')+'.':'';
 $('#gfix').hidden=!(miss.size||!clips.length)}
$('#gfix').onclick=()=>{const m=$('#gwarn').textContent.match(/: (.*)\./),k=m&&m[1].split(', ').find(x=>PH.some(p=>p.k==x));k?startRec(k):show('guide')};
$('#plan').onclick=async ev=>{const{w,s}=ev.target.dataset;if(w!=null&&plan[w].segs[s].c)preview(await getData(plan[w].segs[s].c))};
$('#gtext').oninput=refreshPlan;$('#ses').onchange=refreshPlan;
document.querySelectorAll('.ex').forEach(b=>b.onclick=()=>{$('#gtext').value=b.textContent;refreshPlan()});
[['fus','vf',v=>v+' ms'],['spd','vs',v=>(+v).toFixed(2)+'×'],['pS','vp',v=>v+' ms'],['pW','vw',v=>v+' ms'],['jn','vj',v=>v+' ms']].forEach(([i,o,f])=>$('#'+i).oninput=()=>$('#'+o).textContent=f($('#'+i).value));
async function render(){refreshPlan();if(!plan.length){toast('Escribe un texto primero.',1);return null}
 const sp=+$('#spd').value,ms=id=>Math.round($('#'+id).value/1000*SR),ps=ms('pS'),pw=ms('pW'),fu=ms('fus'),jn=ms('jn'),eq=$('#eq').checked,parts=[];
 const get=async c=>{let d=await getData(c);if(eq){const g=normGain(d);d=d.map(v=>v*g)}return resample(d,sp)};
 for(const [wi,p] of plan.entries()){let wb=null;for(const s of p.segs){if(!s.c)continue;const d=await get(s.c);
   wb=!wb?d:s.ov?xfade(wb,d,fu,false):ps>0?cat(wb,new Float32Array(ps),d):xfade(wb,d,jn,true)}
  if(wb){parts.push(wb);if(wi<plan.length-1&&pw)parts.push(new Float32Array(pw))}}
 const len=parts.reduce((a,p)=>a+p.length,0);if(!len){toast('Ningún fragmento disponible para este texto.',1);return null}
 const out=new Float32Array(len);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});
 let pk=0;for(let i=0;i<len;i++)pk=Math.max(pk,Math.abs(out[i]));if(pk>0){const g=.9/pk;for(let i=0;i<len;i++)out[i]*=g}
 const miss=plan.some(p=>p.segs.some(s=>!s.c));if(miss)toast('Hay sonidos sin grabar: se han omitido (marcados en rojo).',1);
 return out}
$('#gplay').onclick=async()=>{const d=await render();if(d)preview(d)};
$('#gdl').onclick=async()=>{const d=await render();if(d)dl(toWav(d),'frase.wav')};

load().then(()=>{refreshPlan();renderGuide()}).catch(e=>toast('IndexedDB no disponible: '+e,1));
