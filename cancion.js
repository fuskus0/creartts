/* Estudio de canciones: mezcla tus voces (y un instrumental) en varias pistas. Todo local, sin servidores. */
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(m,err){const t=$('#toast');t.textContent=m;t.className=err?'er':'';t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',3500)}
const AC=new (window.AudioContext||window.webkitAudioContext)();
const TH=64,RH=24,COL=['#f2b134','#59c48a','#6aa9ff','#ef6a5b','#c58bff','#4fd1c5'];
let lib=[],tracks=[],items=[],sel=null,active=null,pps=60,ph0=0,playing=false,paused=false,base=0,from=0,live=null,nid=1,dr=null,pv=null;
const cv=$('#cv'),inner=$('#inner'),wrap=$('#wrap'),ph=$('#ph');
const bufOf=it=>(lib.find(l=>l.key==it.key)||{}).buf,nameOf=it=>(lib.find(l=>l.key==it.key)||{name:'?'}).name;
const rate=it=>Math.pow(2,it.st/12);                       // semitonos -> velocidad (sube el tono y acorta, como un disco)
const endOf=it=>{const b=bufOf(it);return it.t+(b?b.duration/rate(it):0)};
const fmt=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');
const total=()=>Math.max(0,...items.map(endOf));

/* ---------- Biblioteca de sonidos ---------- */
function libSet(key,name,kind,buf){const i=lib.findIndex(l=>l.key==key);const o={key,name,kind,buf};i>=0?lib[i]=o:lib.push(o)}
const dec=async blob=>AC.decodeAudioData(await blob.arrayBuffer());
const openDB=()=>new Promise((ok,ko)=>{const r=indexedDB.open('vozdb',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
async function loadVoices(){try{const d=await openDB(),all=await new Promise((ok,ko)=>{const q=d.transaction('clips').objectStore('clips').getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>ko(q.error)});
 for(const c of all.sort((a,b)=>a.name.localeCompare(b.name)))libSet('v'+c.id,c.name,'voz',await dec(c.wav));
 renderLib();draw();if(!all.length)toast('No hay voces en este navegador/dirección. Importa tu copia (.json) o usa la misma dirección que el Taller.',1)}
 catch(e){toast('No se pudieron leer las voces: '+e.message,1)}}
function renderLib(){const q=$('#q').value.toLowerCase(),l=lib.filter(x=>x.name.toLowerCase().includes(q));
 $('#lib').innerHTML=l.length?l.map(x=>`<div class="item" data-k="${x.key}"><b>${esc(x.name)}</b><span>${x.kind} · ${x.buf.duration.toFixed(2)} s</span><button data-a="pv" title="Escuchar">▶</button><button data-a="add" title="Añadir a la pista seleccionada">+</button></div>`).join(''):'<p class="hint">Aún no hay sonidos. Carga un audio o importa tus voces.</p>'}
$('#q').oninput=renderLib;
$('#lib').onclick=ev=>{const a=ev.target.dataset.a,k=ev.target.closest('.item')?.dataset.k,x=lib.find(l=>l.key==k);if(!a||!x)return;if(a=='pv')preview(x.buf);else addItem(k)};
$('#bfile').onclick=()=>$('#ffile').click();$('#bjson').onclick=()=>$('#fjson').click();$('#breload').onclick=loadVoices;
$('#ffile').onchange=async ev=>{for(const f of ev.target.files){try{libSet('f'+nid++,f.name.replace(/\.[^.]+$/,''),'audio',await dec(f))}catch{toast('No se pudo leer «'+f.name+'».',1)}}ev.target.value='';renderLib()};
$('#fjson').onchange=async ev=>{try{const arr=JSON.parse(await ev.target.files[0].text());for(const c of arr)libSet('v'+c.id,c.name,'voz',await dec(await (await fetch(c.wav)).blob()));renderLib();toast('Voces importadas: '+arr.length)}catch(e){toast('Copia no válida: '+e.message,1)}ev.target.value=''};
function preview(b,r=1,g=1){stopPv();pv=AC.createBufferSource();const n=AC.createGain();n.gain.value=g;pv.buffer=b;pv.playbackRate.value=r;pv.connect(n);n.connect(AC.destination);if(!paused)AC.resume();pv.start()}
function stopPv(){try{pv&&pv.stop()}catch{}pv=null}

/* ---------- Pistas ---------- */
function addTrack(name,vol=.9){const t={id:nid++,name,vol,pan:0,mute:false,col:COL[tracks.length%COL.length]};tracks.push(t);active=t.id;return t}
function renderTracks(){$('#heads').innerHTML=tracks.map(t=>`<div class="th${t.id==active?' on':''}" data-id="${t.id}" style="border-left:4px solid ${t.col}"><input type="text" data-k="name" value="${esc(t.name)}"><button data-a="mute" class="${t.mute?'rec':''}" title="Silenciar">M</button><button data-a="del" title="Eliminar pista">✕</button><input type="range" data-k="vol" min="0" max="1.5" step=".05" value="${t.vol}" title="Volumen"><input type="range" data-k="pan" min="-1" max="1" step=".05" value="${t.pan}" title="Izquierda ← → Derecha"></div>`).join('')}
$('#heads').oninput=ev=>{const k=ev.target.dataset.k,t=tracks.find(x=>x.id==ev.target.closest('.th').dataset.id);if(!k||!t)return;
 if(k=='name')t.name=ev.target.value;else{t[k]=+ev.target.value;const n=live&&live.nodes[t.id];if(n){n.g.gain.value=t.mute?0:t.vol;n.p.pan.value=t.pan}}};
$('#heads').onclick=ev=>{const th=ev.target.closest('.th');if(!th)return;const id=+th.dataset.id,t=tracks.find(x=>x.id==id),a=ev.target.dataset.a;
 if(a=='mute'){t.mute=!t.mute;renderTracks();const n=live&&live.nodes[id];if(n)n.g.gain.value=t.mute?0:t.vol;return}
 if(a=='del'){if(items.some(i=>i.track==id)&&!confirm('Esta pista tiene sonidos. ¿Eliminarla?'))return;items=items.filter(i=>i.track!=id);tracks=tracks.filter(x=>x!=t);
  if(!tracks.length)addTrack('Pista 1');if(!tracks.some(x=>x.id==active))active=tracks[0].id;sel=null;renderTracks();draw();panel();refresh();return}
 active=id;document.querySelectorAll('.th').forEach(x=>x.classList.toggle('on',+x.dataset.id==id));draw()};
$('#badd').onclick=()=>{addTrack('Pista '+(tracks.length+1));renderTracks();draw()};

/* ---------- Línea de tiempo ---------- */
function draw(){const len=Math.max(30,total()+5);pps=Math.max(8,Math.min(pps,30000/len));
 const W=Math.max(wrap.clientWidth,Math.ceil(len*pps)),H=RH+tracks.length*TH,k=W*devicePixelRatio>30000?1:devicePixelRatio;
 inner.style.width=W+'px';cv.width=W*k;cv.height=H*k;cv.style.width=W+'px';cv.style.height=H+'px';
 const g=cv.getContext('2d');g.scale(k,k);g.fillStyle='#0f1114';g.fillRect(0,0,W,H);
 tracks.forEach((t,i)=>{g.fillStyle=t.id==active?'#1b1f27':(i%2?'#13161b':'#101318');g.fillRect(0,RH+i*TH,W,TH);g.fillStyle='#2e333c';g.fillRect(0,RH+(i+1)*TH-1,W,1)});
 const bpm=+$('#bpm').value||100,gr=+$('#grid').value,gl=60/bpm*(gr||1);
 if(gl*pps>=6){g.fillStyle='rgba(255,255,255,.06)';for(let t=0;t<len;t+=gl)g.fillRect(t*pps,RH,1,H)}
 g.fillStyle='#1a1d22';g.fillRect(0,0,W,RH);g.font='11px Consolas,monospace';g.textBaseline='middle';
 const st=[.1,.25,.5,1,2,5,10,15,30,60,120].find(s=>s*pps>=70)||300;
 for(let t=0;t<len;t+=st){g.fillStyle='#aaa';g.fillRect(t*pps,10,1,14);g.fillStyle='#ccc';g.fillText(fmt(t),t*pps+3,8)}
 items.forEach(it=>{const b=bufOf(it),tr=tracks.findIndex(t=>t.id==it.track);if(!b||tr<0)return;
  const x=it.t*pps,w=Math.max(2,Math.ceil((b.duration/rate(it))*pps)),y=RH+tr*TH+3,h=TH-7,col=tracks[tr].col;
  g.fillStyle=col+'44';g.fillRect(x,y,w,h);g.fillStyle=col;
  const d=b.getChannelData(0),n=d.length,mid=y+h/2,amp=h/2-2;
  for(let i=0;i<w;i++){const a=Math.floor(i/w*n),e=Math.max(a+1,Math.floor((i+1)/w*n)),sk=Math.max(1,Math.floor((e-a)/16));let lo=0,hi=0;
   for(let j=a;j<e&&j<n;j+=sk){const v=d[j];if(v<lo)lo=v;if(v>hi)hi=v}g.fillRect(x+i,mid-hi*amp*it.gain,1,(hi-lo)*amp*it.gain+1)}
  g.fillStyle='#fff';g.fillText(nameOf(it)+(it.st?' ('+(it.st>0?'+':'')+it.st+')':''),x+3,y+8);
  if(it===sel){g.strokeStyle='#fff';g.lineWidth=2;g.strokeRect(x+1,y+1,w-2,h-2)}});
 setPh(playing?pos():ph0)}
const setPh=t=>{ph.style.left=(t*pps)+'px';$('#time').textContent=fmt(t)};
function snap(t){const g=+$('#grid').value;if(!g)return t;const s=60/(+$('#bpm').value||100)*g;return Math.round(t/s)*s}
const xy=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
cv.onpointerdown=e=>{const[x,y]=xy(e),t=x/pps;cv.setPointerCapture(e.pointerId);
 if(y<RH){dr={seek:1};seek(t);return}
 const row=Math.min(tracks.length-1,Math.max(0,Math.floor((y-RH)/TH))),id=tracks[row].id,it=[...items].reverse().find(i=>i.track==id&&bufOf(i)&&t>=i.t&&t<=endOf(i));
 active=id;renderTracks();
 if(it){sel=it;dr={it,dx:t-it.t}}else{sel=null;dr={seek:1};seek(t)}
 draw();panel()};
cv.onpointermove=e=>{if(!dr)return;const[x,y]=xy(e),t=x/pps;if(dr.seek){seek(t);return}
 dr.it.t=Math.max(0,snap(t-dr.dx));dr.it.track=tracks[Math.min(tracks.length-1,Math.max(0,Math.floor((y-RH)/TH)))].id;draw()};
cv.onpointerup=cv.onpointercancel=()=>{if(dr){dr=null;refresh();panel()}};
function seek(t){ph0=Math.max(0,t);setPh(ph0)}
function zoom(f){const c=(wrap.scrollLeft+wrap.clientWidth/2)/pps;pps*=f;draw();wrap.scrollLeft=c*pps-wrap.clientWidth/2}
$('#zi').onclick=()=>zoom(1.5);$('#zo').onclick=()=>zoom(1/1.5);$('#bpm').onchange=$('#grid').onchange=draw;

/* ---------- Panel del bloque seleccionado ---------- */
function panel(){const p=$('#sp');if(!sel){p.innerHTML='<span class="hint">Selecciona un bloque para cambiar su tono, volumen o inicio.</span>';return}
 p.innerHTML=`<b>${esc(nameOf(sel))}</b><label>Tono (semitonos) <input data-k="st" type="number" min="-36" max="36" step="1" value="${sel.st}"></label><label>Volumen <input data-k="gain" type="range" min="0" max="2" step=".05" value="${sel.gain}"></label><label>Inicio (s) <input data-k="t" type="number" min="0" step=".01" value="${sel.t.toFixed(3)}"></label><button data-a="pv">▶ Oír</button><button data-a="dup">Duplicar</button><button data-a="del">Eliminar</button><span class="hint">+12 = una octava más aguda (también más rápido)</span>`}
$('#sp').onchange=ev=>{const k=ev.target.dataset.k;if(!k||!sel)return;let v=+ev.target.value;if(k=='st')v=Math.round(Math.max(-36,Math.min(36,v)));if(k=='t')v=Math.max(0,v);sel[k]=v;draw();panel();refresh()};
$('#sp').onclick=ev=>{const a=ev.target.dataset.a;if(!a||!sel)return;
 if(a=='pv')preview(bufOf(sel),rate(sel),sel.gain);
 if(a=='dup'){sel={...sel,id:nid++,t:endOf(sel)};items.push(sel);draw();panel();refresh()}
 if(a=='del')delSel()};
function delSel(){if(!sel)return;items=items.filter(i=>i!==sel);sel=null;draw();panel();refresh()}
function addItem(key){const tr=tracks.find(t=>t.id==active)||tracks[0],b=lib.find(l=>l.key==key);if(!tr||!b)return;
 const it={id:nid++,track:tr.id,t:playing&&!paused?pos():ph0,key,gain:1,st:0};items.push(it);sel=it;
 if(!playing&&b.kind=='voz')ph0=endOf(it);   // encadena: el siguiente sonido entra justo después
 draw();panel();refresh()}

/* ---------- Reproducción y mezcla (el mismo grafo sirve para escuchar y exportar) ---------- */
function build(c,dest,fr,bs){const m=c.createGain();m.gain.value=+$('#mv').value;m.connect(dest);const nodes={},srcs=[];
 tracks.forEach(t=>{const g=c.createGain(),p=c.createStereoPanner();g.gain.value=t.mute?0:t.vol;p.pan.value=t.pan;g.connect(p);p.connect(m);nodes[t.id]={g,p}});
 items.forEach(it=>{const b=bufOf(it);if(!b||!nodes[it.track])return;const r=rate(it);if(endOf(it)<=fr)return;
  const s=c.createBufferSource(),ig=c.createGain();s.buffer=b;s.playbackRate.value=r;ig.gain.value=it.gain;s.connect(ig);ig.connect(nodes[it.track].g);
  s.start(bs+Math.max(0,it.t-fr),Math.max(0,(fr-it.t)*r));srcs.push(s)});
 return{m,nodes,srcs}}
const pos=()=>from+Math.max(0,AC.currentTime-base);
function play(){if(paused){AC.resume();paused=false;ui();tick();return}
 if(!items.length)return toast('Añade algún sonido a la línea de tiempo.',1);
 stopAll();AC.resume();from=ph0;base=AC.currentTime+.05;live=build(AC,AC.destination,from,base);playing=true;ui();tick()}
function pause(){ph0=pos();AC.suspend();paused=true;ui()}
function stopAll(){if(live){live.srcs.forEach(s=>{try{s.stop()}catch{}});try{live.m.disconnect()}catch{}live=null}playing=false;paused=false;AC.resume();ui()}
function refresh(){if(playing&&!paused){const p=pos();stopAll();ph0=p;play()}}
function ui(){$('#bp').textContent=playing&&!paused?'⏸':'▶'}
function tick(){if(!playing||paused)return;const p=pos();setPh(p);const x=p*pps;if(x<wrap.scrollLeft||x>wrap.scrollLeft+wrap.clientWidth-30)wrap.scrollLeft=x-30;
 if(p>total()+.3){stopAll();ph0=0;setPh(0);wrap.scrollLeft=0;return}requestAnimationFrame(tick)}
$('#bp').onclick=()=>playing&&!paused?pause():play();
$('#bs').onclick=()=>{const f=from;stopAll();ph0=playing?ph0:f;setPh(ph0)};
$('#b0').onclick=()=>{stopAll();seek(0);wrap.scrollLeft=0};
document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!='range')return;
 if(e.key==' '){e.preventDefault();$('#bp').click()}if(e.key=='Delete'||e.key=='Backspace'){delSel()}});
$('#mv').oninput=()=>{if(live)live.m.gain.value=+$('#mv').value};

/* ---------- Exportar mezcla a WAV estéreo ---------- */
function wavSt(L,R,sr,g){const n=L.length,b=new DataView(new ArrayBuffer(44+n*4)),s=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
 s(0,'RIFF');b.setUint32(4,36+n*4,true);s(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,2,true);b.setUint32(24,sr,true);b.setUint32(28,sr*4,true);b.setUint16(32,4,true);b.setUint16(34,16,true);s(36,'data');b.setUint32(40,n*4,true);
 const c=v=>Math.max(-1,Math.min(1,v*g))*32767;for(let i=0;i<n;i++){b.setInt16(44+i*4,c(L[i]),true);b.setInt16(46+i*4,c(R[i]),true)}return new Blob([b],{type:'audio/wav'})}
$('#bexp').onclick=async()=>{if(!items.length)return toast('No hay nada que exportar.',1);
 try{toast('Mezclando…');const sr=AC.sampleRate,oc=new OfflineAudioContext(2,Math.ceil((total()+.5)*sr),sr);build(oc,oc.destination,0,0);
  const out=await oc.startRendering(),L=out.getChannelData(0),R=out.getChannelData(1);let pk=0;for(let i=0;i<L.length;i++)pk=Math.max(pk,Math.abs(L[i]),Math.abs(R[i]));
  const g=$('#norm').checked&&pk>0?.95/pk:1,a=document.createElement('a');a.href=URL.createObjectURL(wavSt(L,R,sr,g));a.download='mi-cancion.wav';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  toast(pk>1&&!$('#norm').checked?'Exportado, pero la mezcla satura: activa «Nivelar» o baja volúmenes.':'Exportado mi-cancion.wav')}
 catch(e){toast('No se pudo exportar: '+e.message,1)}};

window.onbeforeunload=e=>{if(items.length){e.preventDefault();e.returnValue=''}};  // el proyecto no se guarda: exporta antes de salir
addTrack('Instrumental',.7);addTrack('Voz');renderTracks();panel();draw();loadVoices();
