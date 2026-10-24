/* Taller de voz: TTS por concatenación de grabaciones propias. Sin servidores ni IA. */
const $=s=>document.querySelector(s), SR=44100;
let ctx; const AC=()=>ctx||(ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:SR}));
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(m,err){const t=$('#toast');t.textContent=m;t.className=err?'er':'';t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',3500)}
function show(t){document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id==t));document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==t));if(t=='lib')renderLib();if(t=='gen')refreshPlan();if(t=='edit'&&ed)draw()}
$('#tabs').onclick=e=>e.target.dataset.t&&show(e.target.dataset.t);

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
  try{openEditor({data:await decode(new Blob(chunks)),name:$('#rname').value.trim(),id:replaceId})}catch(e){toast('No se pudo leer la grabación: '+e.message,1)}};
 mr.start();t0r=Date.now();$('#rbtn').textContent='■ Parar';$('#rbtn').classList.add('rec');
 tmr=setInterval(()=>$('#rinfo').textContent='Grabando… '+((Date.now()-t0r)/1000).toFixed(1)+' s',100)};

/* ---------- Editor de forma de onda ---------- */
let ed=null,hist=[],drag=-1,esrc=null,playing=false,pFrom=0,pTo=0,pT0=0;
const wrap=$('#wrap'),inner=$('#inner'),cv=$('#cv'),ph=$('#ph');
function openEditor(o){stopEd();ed={...o,pps:1,buf:mkBuf(o.data)};const d=o.data.length/SR;ed.sel=[0,d];hist=[];
 $('#ename').value=o.name;$('#eempty').hidden=true;$('#ebox').hidden=false;show('edit');ed.pps=Math.min(wrap.clientWidth/d,30000/d);draw()}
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
 const [s,e]=ed.sel,seg=ed.data.slice(Math.floor(s*SR),Math.ceil(e*SR));if(seg.length<10)return toast('La selección es demasiado corta.',1);
 const id=ed.id||crypto.randomUUID();await putClip({id,name,dur:seg.length/SR,wav:toWav(seg)});stopEd();ed=null;replaceId=null;$('#rname').value='';
 $('#ebox').hidden=true;$('#eempty').hidden=false;toast('Guardado «'+name+'»');show('lib')};

/* ---------- Biblioteca ---------- */
function renderLib(){const q=$('#q').value.trim().toLowerCase(),f=$('#flt').value;
 const l=clips.filter(c=>c.name.toLowerCase().includes(q)&&(!f||(f=='s')==(c.name.length<=3)));
 $('#list').innerHTML=l.length?l.map(c=>`<div class="item" data-id="${c.id}"><b>${esc(c.name)}</b><span>${(c.dur*1000).toFixed(0)} ms</span>
 <button data-a="p">▶</button><button data-a="e">Editar recorte</button><button data-a="n">Renombrar</button><button data-a="r">Regrabar</button><button data-a="d">Eliminar</button></div>`).join(''):'<p class="hint">No hay fragmentos. Graba el primero en «Grabaciones».</p>'}
$('#q').oninput=$('#flt').onchange=renderLib;
$('#list').onclick=async ev=>{const a=ev.target.dataset.a,id=ev.target.closest('.item')?.dataset.id,c=clips.find(x=>x.id==id);if(!a||!c)return;
 if(a=='p')preview(await getData(c));
 if(a=='e')openEditor({data:await getData(c),name:c.name,id:c.id});
 if(a=='n'){const n=prompt('Nuevo nombre:',c.name);if(n&&n.trim()){await putClip({...c,name:n.trim()});renderLib()}}
 if(a=='r'){replaceId=c.id;$('#rname').value=c.name;show('rec');toast('Graba de nuevo «'+c.name+'»: sustituirá al anterior.')}
 if(a=='d'&&confirm('¿Eliminar «'+c.name+'»?')){await delClip(id);renderLib()}};
const b64=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
const dl=(blob,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
$('#bexp').onclick=async()=>{if(!clips.length)return toast('La biblioteca está vacía.',1);
 dl(new Blob([JSON.stringify(await Promise.all(clips.map(async c=>({id:c.id,name:c.name,dur:c.dur,wav:await b64(c.wav)}))))],{type:'application/json'}),'copia-voz.json')};
$('#bimp').onclick=()=>$('#fimp').click();
$('#fimp').onchange=async ev=>{try{const arr=JSON.parse(await ev.target.files[0].text());
 for(const c of arr)await putClip({id:c.id,name:c.name,dur:c.dur,wav:await (await fetch(c.wav)).blob()});renderLib();toast('Importados '+arr.length+' fragmentos.')}catch(e){toast('Copia no válida: '+e.message,1)}ev.target.value=''};

/* ---------- Generador por concatenación ---------- */
const key=s=>s.toLowerCase().replace(/ñ/g,'#').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/#/g,'ñ');
let plan=[];
/* Segmentación por programación dinámica. Además de piezas consecutivas, permite que dos piezas
   COMPARTAN una vocal (ti + in = «tin»): la segunda empieza en la misma vocal con la que acaba la primera
   y luego se fusionan con un fundido (campo ov). */
const VOC=/[aeiouáéíóúü]/;
function buildPlan(){const map=new Map();clips.forEach(c=>map.set(key(c.name),c));const maxL=Math.max(1,...[...map.keys()].map(k=>k.length));
 plan=$('#gtext').value.toLowerCase().split(/\s+/).map(w=>w.replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean).map(w=>{
  const k=key(w),n=k.length,best=[{c:0}];
  for(let i=1;i<=n;i++){best[i]={c:1e9};
   for(let j=Math.max(0,i-maxL);j<i;j++){const cl=map.get(k.slice(j,i));
    if(cl){if(best[j].c+1<best[i].c)best[i]={c:best[j].c+1,p:j,s:j,cl};
     const pv=best[j+1]; /* solape: la pieza anterior termina en k[j] (vocal) y esta empieza en k[j] */
     if(VOC.test(k[j])&&i-j>=2&&pv&&pv.cl&&pv.s<j&&pv.c+1.5<best[i].c)best[i]={c:pv.c+1.5,p:j+1,s:j,cl,ov:true}}
    else if(i-j==1&&best[j].c+100<best[i].c)best[i]={c:best[j].c+100,p:j,s:j}}}
  const segs=[];for(let i=n;i>0;i=best[i].p){const b=best[i],t=w.slice(b.s,i);
   if(b.cl)segs.unshift({t,c:b.cl,ov:b.ov});else if(segs[0]&&!segs[0].c)segs[0].t=t+segs[0].t;else segs.unshift({t,c:null})}
  return{w,segs}})}
function refreshPlan(){buildPlan();const miss=[];
 $('#plan').innerHTML=plan.map((p,wi)=>'<div class="word">'+p.segs.map((s,si)=>{if(!s.c)miss.push(`«${s.t}» (en «${p.w}»)`);return `<span class="chip${s.c?'':' no'}${s.ov?' ov':''}" data-w="${wi}" data-s="${si}" title="${s.c?(s.ov?'Se fusiona con la anterior · clic para escuchar':'Clic para escuchar'):'Falta grabar'}">${esc(s.t)}</span>`}).join('')+'</div>').join('');
 $('#gwarn').textContent=!clips.length?'No hay grabaciones todavía.':miss.length?'No se puede pronunciar: '+miss.join(', ')+'. Graba esos fragmentos.':''}
$('#plan').onclick=async ev=>{const{w,s}=ev.target.dataset;if(w!=null&&plan[w].segs[s].c)preview(await getData(plan[w].segs[s].c))};
$('#gtext').oninput=refreshPlan;
[['fus','vf',v=>v+' ms'],['spd','vs',v=>(+v).toFixed(2)+'×'],['pS','vp',v=>v+' ms'],['pW','vw',v=>v+' ms']].forEach(([i,o,f])=>$('#'+i).oninput=()=>$('#'+o).textContent=f($('#'+i).value));
/* Fundido cruzado lineal: la cola de a se mezcla con el principio de b (n muestras) */
function xfade(a,b,n){n=Math.max(0,Math.min(n,a.length>>1,b.length>>1));const o=new Float32Array(a.length+b.length-n);o.set(a);
 for(let i=0;i<n;i++)o[a.length-n+i]=a[a.length-n+i]*(1-i/n)+b[i]*(i/n);o.set(b.subarray(n),a.length);return o}
function cat(...x){const o=new Float32Array(x.reduce((s,a)=>s+a.length,0));let p=0;x.forEach(a=>{o.set(a,p);p+=a.length});return o}
function resample(d,sp){const n=Math.floor(d.length/sp),o=new Float32Array(n);for(let i=0;i<n;i++){const x=i*sp,j=x|0,f=x-j;o[i]=d[j]*(1-f)+(d[j+1]||0)*f}
 const F=Math.min(Math.floor(.003*SR),n>>1);for(let i=0;i<F;i++){o[i]*=i/F;o[n-1-i]*=i/F}return o}
async function render(){refreshPlan();if(!plan.length){toast('Escribe un texto primero.',1);return null}
 const sp=+$('#spd').value,ps=Math.round($('#pS').value/1000*SR),pw=Math.round($('#pW').value/1000*SR),parts=[];
 const fu=Math.round($('#fus').value/1000*SR);
 for(const [wi,p] of plan.entries()){let wb=null;for(const s of p.segs){if(!s.c)continue;const d=resample(await getData(s.c),sp);
  wb=!wb?d:s.ov?xfade(wb,d,fu):cat(wb,new Float32Array(ps),d)}
  if(wb){parts.push(wb);if(wi<plan.length-1&&pw)parts.push(new Float32Array(pw))}}
 const len=parts.reduce((a,p)=>a+p.length,0);if(!len){toast('Ningún fragmento disponible para este texto.',1);return null}
 const out=new Float32Array(len);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});return out}
$('#gplay').onclick=async()=>{const d=await render();if(d)preview(d)};
$('#gdl').onclick=async()=>{const d=await render();if(d)dl(toWav(d),'frase.wav')};

load().then(refreshPlan).catch(e=>toast('IndexedDB no disponible: '+e,1));
