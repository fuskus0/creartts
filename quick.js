/* Grabación rápida: lees una lista de una sola vez; la app corta, nombra y deriva las consonantes sueltas. */
const {voicedSegments,assignSegments}=TTS;
const Q={};let qmr=null,qstream=null,qtm=null;
const qSYL=new Map(SYL.map(s=>[s.name,s]));
const qItem=n=>{if(VOW.includes(n))return{name:n,label:n,big:n,t:'vocal'};const s=qSYL.get(n);
 return{name:n,label:s.label,big:s.t=='tsyl'?s.say:n,t:s.t,c:s.c,v:s.v}};
const HINT={za:'como «za» de zapato',zi:'como «zi» de zinc',ze:'como «ce» de cena',ja:'como «ja» de jamón',cha:'como «cha» de chato',lla:'como «lla» de llave',ña:'como «ña» de caña',
 rra:'r fuerte, como en «rama»','r.a':'«ara» con r suave, un solo golpe','r.e':'«ere» con r suave','r.o':'«oro» con r suave',ya:'como «ya» de yate',ga:'como «ga» de gato',gue:'como «gue» de guerra',gui:'como «gui» de guitarra'};
const BASE=['a','e','i','o','u','pa','ta','ka','ba','da','ga','cha','lla','ya','fa','sa','za','ja','ma','na','ña','la','rra','r.a'];
const FREQ=['de','ke','ko','do','te','to','ti','ne','no','ni','se','so','si','le','lo','li','me','mi','mo','pe','po','di','be','bo','bi','r.e','r.o','zi','ze','tu'].filter(n=>qSYL.has(n)&&!BASE.includes(n));
function qPacks(){const used=new Set([...BASE,...FREQ]),rest=SYL.map(s=>s.name).filter(n=>!used.has(n)),P=[
 {title:'Básico',desc:'Las 5 vocales y una sílaba por consonante (pa, ta, ka…). Con esto ya se puede decir cualquier palabra: de ahí se sacan también las consonantes sueltas.',names:BASE},
 {title:'Sílabas más comunes',desc:'de, que, co, to, ti, no, se, lo, me… Las que más se oyen en español: mejoran mucho la naturalidad.',names:FREQ}];
 for(let i=0;i<rest.length;i+=25)P.push({title:'Completar '+(i/25+1),desc:'Resto de combinaciones consonante + vocal. Opcional.',names:rest.slice(i,i+25)});
 P.forEach(p=>p.items=p.names.map(qItem));return P}
const qShow=n=>{['q1','q2','q3'].forEach((id,i)=>$('#'+id).hidden=i!=n-1)};
const qT=()=>+$('#qint').value;
const qHave=()=>{const m=new Map();clips.forEach(c=>{const k=tokensOfName(c.name,false).join('.');if(!m.has(k))m.set(k,c)});return m};
function qRender(){Q.packs=qPacks();const names=new Set(clips.map(c=>c.name));
 $('#qpacks').innerHTML=Q.packs.map((p,i)=>{const done=p.items.filter(x=>names.has(x.name)).length,n=p.items.length,min=Math.max(.5,Math.round((n*qT()+5)/6)/10);
  return `<div class="pk${i==0&&done<n?' rec':''}${done==n?' full':''}"><div><b>${p.title}</b>${i==0&&done<n?' <span class="tag">empieza por aquí</span>':''}<p>${p.desc}</p><small>${n} cosas · ≈${min.toFixed(1)} min · hechas ${done}/${n}</small></div><button class="big" data-p="${i}">${done==n?'Repetir':'Grabar'}</button></div>`}).join('');
 const have=qHave(),miss=PH.map(p=>p.k).filter(k=>!have.has(k));
 $('#qcov').textContent=!clips.length?'Todavía no tienes voz: empieza por el paquete Básico.':miss.length?'Sonidos sueltos que aún faltan: '+miss.join(', ')+'. El paquete Básico los cubre.':'Tienes los 24 sonidos básicos: puedes decir cualquier palabra.'}
$('#qint').oninput=()=>{$('#qintv').textContent=(+$('#qint').value).toFixed(1)+' s';qRender()};
$('#qpacks').onclick=e=>{const i=e.target.dataset.p;if(i!=null)qStart(Q.packs[i].items)};
$('#qplay').onclick=async()=>{const t=$('#qtest').value.trim();if(!t)return;$('#gtext').value=t;refreshPlan();const d=await render();if(d)preview(d)};

/* ---- Teleprompter + grabación ---- */
function qMeter(st){const a=AC();a.resume();const an=a.createAnalyser();an.fftSize=1024;a.createMediaStreamSource(st).connect(an);const b=new Float32Array(1024);Q.meter=true;
 (function f(){if(!Q.meter)return;an.getFloatTimeDomainData(b);let s=0;for(let i=0;i<1024;i++)s+=b[i]*b[i];$('#qlvl i').style.width=Math.min(100,Math.sqrt(s/1024)*500)+'%';requestAnimationFrame(f)})()}
async function qStart(items){
 if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Este navegador no permite grabar. Usa un servidor local (ver README).',1);
 try{qstream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}})}
 catch(e){return toast(e.name=='NotAllowedError'?'Permiso de micrófono denegado: actívalo en el candado de la barra de direcciones.':'No se pudo abrir el micrófono: '+e.message,1)}
 Object.assign(Q,{items,chunks:[],marks:[],i:-1,cancel:false});qShow(2);qMeter(qstream);
 $('#qbig').textContent='…';$('#qhint').textContent='Prepárate: lee cada cosa una vez, corta y plana.';$('#qnext').textContent='';$('#qcnt').textContent='';$('#qbar').style.width='0';
 $('#qnbtn').hidden=$('#qmode').value=='auto';
 qmr=new MediaRecorder(qstream);qmr.ondataavailable=e=>Q.chunks.push(e.data);
 qmr.onstart=()=>{Q.t0=performance.now();let n=3;const cd=()=>{if(Q.cancel)return;if(n>0){$('#qbig').textContent=n--;qtm=setTimeout(cd,1000)}else qNext()};cd()};
 qmr.onstop=qFinish;qmr.start()}
function qNext(){clearTimeout(qtm);if(Q.cancel)return;Q.i++;const n=Q.items.length;
 if(Q.i>=n){$('#qbig').textContent='✓';$('#qhint').textContent='Procesando…';qtm=setTimeout(()=>qmr.state=='recording'&&qmr.stop(),500);return}
 const it=Q.items[Q.i];Q.marks.push((performance.now()-Q.t0)/1000);
 $('#qbig').textContent=it.big;$('#qhint').textContent=HINT[it.name]||'';$('#qcnt').textContent=(Q.i+1)+' de '+n;
 $('#qnext').textContent=Q.i+1<n?'Siguiente: '+Q.items[Q.i+1].big:'Última';$('#qbar').style.width=Q.i/n*100+'%';
 if($('#qmode').value=='auto')qtm=setTimeout(qNext,qT()*1000)}
$('#qnbtn').onclick=qNext;
document.addEventListener('keydown',e=>{if(e.code=='Space'&&!$('#q2').hidden&&$('#qmode').value=='man'&&Q.i>=0){e.preventDefault();qNext()}});
$('#qcancel').onclick=()=>{Q.cancel=true;clearTimeout(qtm);if(qmr&&qmr.state=='recording')qmr.stop();else{qEnd();qShow(1)}};
function qEnd(){Q.meter=false;if(qstream)qstream.getTracks().forEach(t=>t.stop())}
async function qFinish(){qEnd();if(Q.cancel){qShow(1);return}
 try{Q.audio=await decode(new Blob(Q.chunks))}catch(e){toast('No se pudo leer la grabación: '+e.message,1);qShow(1);return}
 $('#qsens').value=1;$('#qsv').textContent='1.0';qAnalyze();qShow(3)}

/* ---- Revisión ---- */
const qSub=(d,[s,e])=>d.slice(Math.max(0,Math.floor(s*SR)),Math.min(d.length,Math.ceil(e*SR)));
function qAnalyze(){const sens=+$('#qsens').value;Q.segs=voicedSegments(Q.audio,sens);Q.assign=assignSegments(Q.segs,Q.marks,Q.items.length);
 const ok=Q.assign.filter(a=>a.q=='ok').length,miss=Q.assign.filter(a=>!a.seg).length,n=Q.items.length;
 $('#qsum').textContent=Q.segs.length==n?`He detectado exactamente ${n} sonidos, en orden: todo encaja.`:`He detectado ${Q.segs.length} sonidos para ${n} cosas. Escucha las dudosas (▶), marca las buenas o repite las que faltan.`;
 $('#qrows').innerHTML=Q.assign.map((a,i)=>`<div class="qr"><input type="checkbox" id="qr${i}" ${a.q=='ok'?'checked':''} ${a.seg?'':'disabled'}><b>${esc(Q.items[i].big)}</b><em class="${a.q}">${a.q=='ok'?'seguro':a.q}</em>${a.seg?`<button data-i="${i}">▶</button><small>${((a.seg[1]-a.seg[0])*1000).toFixed(0)} ms</small>`:''}</div>`).join('');
 qDraw()}
function qDraw(){const cv=$('#qcv'),g=cv.getContext('2d'),W=cv.width,H=cv.height,d=Q.audio,tot=d.length/SR;g.clearRect(0,0,W,H);
 Q.assign.forEach((a,i)=>{if(!a.seg)return;g.fillStyle=a.q=='ok'?'rgba(89,196,138,.28)':'rgba(242,177,52,.28)';g.fillRect(a.seg[0]/tot*W,0,(a.seg[1]-a.seg[0])/tot*W,H)});
 g.fillStyle='#d9a441';const step=d.length/W;for(let x=0;x<W;x++){let mn=0,mx=0;for(let k=Math.floor(x*step);k<(x+1)*step;k+=4){const v=d[k];if(v<mn)mn=v;if(v>mx)mx=v}g.fillRect(x,H/2+mn*H*.9/1,1,Math.max(1,(mx-mn)*H*.9))}
 g.fillStyle='#fff';g.font='13px system-ui';Q.assign.forEach((a,i)=>{if(a.seg)g.fillText(Q.items[i].big,a.seg[0]/tot*W+2,14)})}
$('#qcv').onclick=e=>{const r=$('#qcv').getBoundingClientRect(),t=(e.clientX-r.left)/r.width*Q.audio.length/SR,i=Q.assign.findIndex(a=>a.seg&&t>=a.seg[0]&&t<=a.seg[1]);if(i>=0)preview(qSub(Q.audio,Q.assign[i].seg))};
$('#qrows').onclick=e=>{const i=e.target.dataset.i;if(i!=null)preview(qSub(Q.audio,Q.assign[i].seg))};
$('#qsens').oninput=()=>{$('#qsv').textContent=(+$('#qsens').value).toFixed(1);qAnalyze()};
$('#qall').onclick=()=>Q.assign.forEach((a,i)=>{if(a.seg)$('#qr'+i).checked=true});
$('#qdisc').onclick=()=>{qShow(1);qRender()};

/* ---- De la toma recortada a clips (con derivación automática de consonantes) ---- */
const qDur=a=>a.length/SR;
function qCons(seg,type){const L=qDur(seg);let r=suggest(seg,type);const len=r[1]-r[0];
 if(len<.02||len>.35||r[1]>L*.85)r=snapSel(seg,[0,Math.min(.18,L*.45)]);return qSub(seg,r)}
function makeClips(it,raw){const[s,e]=trimSil(raw,.05,.01),seg=qSub(raw,[s,e]),L=qDur(seg),out=[];
 if(it.t=='vocal')return[{name:it.name,data:qSub(seg,[0,Math.min(L,.35)])}];
 if(it.t=='syl'){out.push({name:it.name,data:qSub(seg,[0,Math.min(L,.45)])});
  const ph=PH.find(p=>p.k==it.c);out.push({name:it.c,auto:true,prefer:it.v=='a',data:qCons(seg,ph.t=='exp'?'exp':'pre')});return out}
 if(it.t=='tsyl'){out.push({name:it.name,data:qSub(seg,suggest(seg,'tsyl'))});
  if(it.v=='a'){const t=suggest(seg,'tap'),l=t[1]-t[0];if(l>=.012&&l<=.15)out.push({name:'r',auto:true,prefer:true,data:qSub(seg,t)})}}
 return out}
async function qSaveChecked(){const rows=[],batch=new Map();let main=0,der=0;
 Q.assign.forEach((a,i)=>{if(!a.seg||!$('#qr'+i).checked)return;makeClips(Q.items[i],qSub(Q.audio,a.seg)).forEach(c=>{
  const ex=batch.get(c.name)||clips.find(x=>x.name==c.name);
  if(c.auto){if(ex&&!ex.auto)return;if(ex&&ex.auto&&!c.prefer)return}
  if(batch.has(c.name)){const j=rows.findIndex(r=>r.name==c.name);rows.splice(j,1)}
  const row={id:(clips.find(x=>x.name==c.name)||{}).id||crypto.randomUUID(),name:c.name,dur:c.data.length/SR,wav:toWav(c.data)};if(c.auto)row.auto=true;
  rows.push(row);batch.set(c.name,row);c.auto?der++:main++})});
 rows.forEach(r=>cache.delete(r.id));await tx('readwrite',s=>{rows.forEach(r=>s.put(r))});await load();return{main,der}}
async function qAfter(r,msg){qShow(1);qRender();const d=$('#qdone');d.hidden=false;d.textContent=`Guardado: ${r.main} grabaciones + ${r.der} sonidos sueltos sacados automáticamente. ${msg||'Pruébalo aquí abajo.'}`;refreshPlan();renderGuide()}
$('#qsave').onclick=async()=>{const r=await qSaveChecked();if(!r.main&&!r.der)return toast('No hay nada marcado.',1);qAfter(r)};
$('#qagain').onclick=async()=>{const rest=Q.items.filter((_,i)=>!Q.assign[i].seg||!$('#qr'+i).checked);const r=await qSaveChecked();
 if(!rest.length){qAfter(r,'Todo estaba bien.');return}toast('Repite las '+rest.length+' que faltaban.');qStart(rest)};

Promise.resolve(db).then(load).then(qRender);
