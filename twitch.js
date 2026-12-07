/* Chat de Twitch → voz. Usa la misma biblioteca de voz (clips) que el resto del Taller. */
(()=>{
const {SR,PH,g2p,tokensOfName,planWord,xfade,resample,normGain}=TTS;
const T=s=>document.querySelector(s);

/* ---------- Ajustes ---------- */
const DEF={channel:'',auto:false,vol:.8,spd:1,jn:12,pw:220,eq:true,ses:false,rname:false,who:'all',cmd:true,
 ign:'nightbot, streamelements, streamlabs, moobot, fossabot',blk:'',max:140,qmax:8,cd:15};
const FMT={vol:v=>Math.round(v*100)+'%',spd:v=>(+v).toFixed(2)+'×',jn:v=>v+' ms',pw:v=>v+' ms'};
let S={...DEF};try{Object.assign(S,JSON.parse(localStorage.getItem('twitch-chat-tts')||'{}'))}catch{}
const saveS=()=>{try{localStorage.setItem('twitch-chat-tts',JSON.stringify(S))}catch{}};
const P=new URLSearchParams(location.search),urlChan=(P.get('canal')||P.get('channel')||'').trim();
if(urlChan)S.channel=urlChan;if(P.get('obs'))document.body.classList.add('obs');
let gain=null;
const linkUpd=()=>{const c=S.channel.trim().replace(/^#/,'');T('#twlink').value=c?location.origin+location.pathname+'?canal='+encodeURIComponent(c)+'&obs=1':''};
document.querySelectorAll('[data-tw]').forEach(el=>{const k=el.dataset.tw,isC=el.type=='checkbox';isC?el.checked=!!S[k]:el.value=S[k];
 const upd=()=>{const b=document.querySelector(`[data-twv="${k}"]`);if(b&&FMT[k])b.textContent=FMT[k](S[k])};upd();
 el.oninput=()=>{S[k]=isC?el.checked:el.type=='range'||el.type=='number'?+el.value:el.value;saveS();upd();if(k=='vol'&&gain)gain.gain.value=S.vol;if(k=='channel')linkUpd()}});
linkUpd();T('#twcopy').onclick=async()=>{const l=T('#twlink').value;if(!l)return toast('Escribe primero el canal.',1);try{await navigator.clipboard.writeText(l);toast('Enlace copiado.')}catch{T('#twlink').select();toast('Cópialo con Ctrl+C.')}};

/* ---------- Voz (la biblioteca compartida) ---------- */
let lastClips=null,lastSes=null,map=new Map(),maxL=1;const pcm=new Map();
function ensureMap(){if(lastClips===clips&&lastSes===S.ses)return;lastClips=clips;lastSes=S.ses;map=new Map();maxL=1;
 clips.forEach(c=>{const t=tokensOfName(c.name,S.ses);if(!t.length)return;const k=t.join('.');if(!map.has(k))map.set(k,c);maxL=Math.max(maxL,t.length)})}
window.twRender=()=>{ensureMap();const need=PH.map(p=>p.k).filter(k=>!(S.ses&&k=='z')),miss=need.filter(k=>!map.has(k));
 T('#twvoz').textContent=clips.length?`Tu voz: ${clips.length} fragmentos · sonidos sueltos ${need.length-miss.length}/${need.length}`+(miss.length?` (faltan: ${miss.join(', ')})`:' — completa')+'.':'Aún no tienes voz. Grábala en «Inicio» (≈1 min) o importa una copia.';
 T('#twcon').textContent=want?'Desconectar':'Conectar'};
T('#twrec').onclick=()=>show('quick');
T('#twimp').onclick=()=>T('#fimp').click();T('#fimp').addEventListener('change',()=>setTimeout(window.twRender,1200));
const out=()=>{const a=AC();if(!gain){gain=a.createGain();gain.gain.value=S.vol;gain.connect(a.destination)}a.resume();return a};

/* ---------- Texto del chat → texto hablable ---------- */
const U='cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
const TN=['','','','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
const CN=['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
function num(n){if(n<30)return U[n];if(n<100)return TN[Math.floor(n/10)]+(n%10?' y '+U[n%10]:'');
 if(n<1000)return n==100?'cien':CN[Math.floor(n/100)]+(n%100?' '+num(n%100):'');
 if(n<1e6){const m=Math.floor(n/1000);return(m==1?'mil':num(m)+' mil')+(n%1000?' '+num(n%1000):'')}
 const m=Math.floor(n/1e6);return(m==1?'un millón':num(m)+' millones')+(n%1e6?' '+num(n%1e6):'')}
const digits=s=>s.split('').map(d=>U[+d]).join(' ');
const normalize=t=>t.replace(/https?:\/\/\S+|www\.\S+/gi,' ').replace(/[@#_]/g,' ').replace(/(\p{L})\1{3,}/gu,'$1$1$1').replace(/\d+/g,m=>m.length>9?digits(m):num(+m)).replace(/\s+/g,' ').trim();
function stripEmotes(text,emotes){if(!emotes)return text;const a=Array.from(text);
 emotes.split('/').forEach(e=>(e.split(':')[1]||'').split(',').forEach(r=>{const[s,f]=r.split('-').map(Number);for(let i=s;i<=f&&i<a.length;i++)a[i]=' '}));return a.join('')}

/* ---------- Síntesis y reproducción ---------- */
async function pcmOf(c){if(!pcm.has(c.id)||pcm.get(c.id).src!==c)pcm.set(c.id,{src:c,d:await getData(c)});return pcm.get(c.id).d}
async function synth(text){ensureMap();const ms=v=>Math.round(v/1000*SR),jn=ms(S.jn),pw=ms(S.pw),fu=ms(80),parts=[],miss=new Set();
 for(const w of text.split(/\s+/).filter(Boolean)){const toks=g2p(w,S.ses);if(!toks.length)continue;let wb=null;
  for(const s of planWord(toks,map,maxL)){if(!s.c){s.tk.forEach(t=>miss.add(t));continue}
   let d=await pcmOf(s.c);if(S.eq){const g=normGain(d);d=d.map(v=>v*g)}d=resample(d,S.spd);
   wb=!wb?d:s.ov?xfade(wb,d,fu,false):xfade(wb,d,jn,true)}
  if(wb){parts.push(wb);parts.push(new Float32Array(pw))}}
 if(parts.length)parts.pop();const len=parts.reduce((a,p)=>a+p.length,0);if(!len)return{audio:null,miss};
 const o=new Float32Array(len);let p0=0;parts.forEach(p=>{o.set(p,p0);p0+=p.length});
 let pk=0;for(let i=0;i<len;i++)pk=Math.max(pk,Math.abs(o[i]));if(pk>0)for(let i=0;i<len;i++)o[i]*=.9/pk;return{audio:o,miss}}
let cur=null;
const play=d=>new Promise(res=>{const a=out(),b=a.createBuffer(1,d.length,SR);b.copyToChannel(d,0);const s=a.createBufferSource();s.buffer=b;s.connect(gain);
 s.onended=()=>{if(cur==s)cur=null;res()};cur=s;s.start()});
T('#twtest').onclick=async()=>{out();if(!clips.length)return toast('Primero crea o importa tu voz.',1);const r=await synth('hola, esto es una prueba de mi voz');if(r.audio)play(r.audio);else toast('No hay sonidos disponibles.',1)};

/* ---------- Cola y registro ---------- */
const Qu=[],lastBy=new Map(),missCount=new Map();let paused=false,running=false;
function logMsg(user,text,state,note){const el=document.createElement('div'),log=T('#twlog'),stick=log.scrollTop+log.clientHeight>=log.scrollHeight-30;
 el.className='tm '+state;el.innerHTML=`<b>${esc(user)}</b> <span>${esc(text)}</span>`+(note?`<small>${esc(note)}</small>`:'');log.appendChild(el);
 while(log.children.length>120)log.firstChild.remove();if(stick)log.scrollTop=log.scrollHeight;return el}
const setState=(el,st,note)=>{el.className='tm '+st;let s=el.querySelector('small');if(note){if(!s){s=document.createElement('small');el.appendChild(s)}s.textContent=note}};
function qInfo(){T('#twq').textContent=Qu.length?Qu.length+' en cola':'';T('#twpause').textContent=paused?'▶ Reanudar':'⏸ Pausar'}
function showMiss(){const l=[...missCount].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,n])=>k+' ×'+n);T('#twmiss').textContent=l.length?'Sonidos que han faltado en mensajes: '+l.join(', ')+'. Grábalos en «Inicio» para completarlos.':''}
async function pump(){if(running)return;running=true;
 while(Qu.length&&!paused){const it=Qu.shift();qInfo();setState(it.el,'reading');
  try{const r=await synth(it.speak);r.miss.forEach(t=>missCount.set(t,(missCount.get(t)||0)+1));if(r.miss.size)showMiss();
   if(r.audio)await play(r.audio);else setState(it.el,'skip','sin sonidos disponibles')}catch(e){setState(it.el,'skip','error: '+e.message)}
  if(it.el.classList.contains('reading'))setState(it.el,'done')}
 running=false;qInfo()}
const list=s=>s.toLowerCase().split(',').map(x=>x.trim().replace(/^@/,'')).filter(Boolean);
function onChat(user,disp,text,tags={},force){
 text=text.replace(/^\u0001ACTION (.*)\u0001$/,'$1');const badges=tags.badges||'',mod=tags.mod=='1'||/moderator|broadcaster/.test(badges),sub=tags.subscriber=='1'||/subscriber|vip|founder/.test(badges);
 const skip=r=>{logMsg(disp,text,'skip',r)};
 if(!force){
  if(S.cmd&&text.trim().startsWith('!'))return skip('comando');
  if(list(S.ign).includes(user.toLowerCase()))return skip('usuario ignorado');
  if(S.who=='mods'&&!mod)return skip('solo mods');if(S.who=='subs'&&!mod&&!sub)return skip('solo suscriptores, VIP y mods');
  const low=text.toLowerCase();if(list(S.blk).some(w=>low.includes(w)))return skip('palabra bloqueada');
  const last=lastBy.get(user);if(S.cd>0&&last&&Date.now()-last<S.cd*1000)return skip('espera por usuario')}
 let speak=normalize(stripEmotes(text,tags.emotes));if(speak.length>S.max)speak=speak.slice(0,S.max).replace(/\s+\S*$/,'');
 if(!/\p{L}/u.test(speak))return skip('sin texto que leer');
 if(S.rname)speak=normalize(disp)+' dice '+speak;
 if(Qu.length>=S.qmax)return skip('cola llena');
 if(!force)lastBy.set(user,Date.now());
 Qu.push({el:logMsg(disp,text,'queued'),speak});qInfo();pump()}
T('#twpause').onclick=()=>{paused=!paused;qInfo();if(!paused)pump()};
T('#twskip').onclick=()=>{if(cur)cur.stop()};
T('#twflush').onclick=()=>{Qu.splice(0).forEach(i=>setState(i.el,'skip','vaciado'));qInfo()};
const send=()=>{const t=T('#twmsg').value.trim();if(!t)return;out();if(!clips.length)toast('Primero crea o importa tu voz.',1);onChat('prueba','Prueba',t,{},true);T('#twmsg').value=''};
T('#twsend').onclick=send;T('#twmsg').onkeydown=e=>{if(e.key=='Enter')send()};

/* ---------- Conexión a Twitch (chat anónimo, solo lectura) ---------- */
function parseIRC(l){const tags={};if(l[0]=='@'){const sp=l.indexOf(' ');l.slice(1,sp).split(';').forEach(kv=>{const e=kv.indexOf('=');tags[kv.slice(0,e)]=kv.slice(e+1).replace(/\\s/g,' ')});l=l.slice(sp+1)}
 let pre='';if(l[0]==':'){const sp=l.indexOf(' ');pre=l.slice(1,sp);l=l.slice(sp+1)}
 let trail=null;const t=l.indexOf(' :');if(t>=0){trail=l.slice(t+2);l=l.slice(0,t)}const p=l.split(' ').filter(Boolean);return{tags,pre,cmd:p[0],params:p.slice(1),trail}}
let ws=null,want=false,retry=0,chan='';
const status=(c,t)=>{const s=T('#twst');s.className='pill '+c;s.textContent=t;T('#twcon').textContent=want?'Desconectar':'Conectar'};
function handleLine(line){const m=parseIRC(line);
 if(m.cmd=='PING')return ws&&ws.send('PONG :'+(m.trail||'tmi.twitch.tv'));
 if(m.cmd=='PRIVMSG'&&m.trail!=null){const user=m.pre.split('!')[0];onChat(user,m.tags['display-name']||user,m.trail,m.tags)}
 else if(m.cmd=='ROOMSTATE'||m.cmd=='366'){retry=0;status('on','Conectado a #'+chan)}
 else if(m.cmd=='RECONNECT'&&ws)ws.close()
 else if(m.cmd=='NOTICE'&&m.trail)toast('Twitch: '+m.trail,1)}
function openWS(){status('wait','Conectando…');ws=new WebSocket('wss://irc-ws.chat.twitch.tv:443');
 ws.onopen=()=>{ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');ws.send('PASS SCHMOOPIIE');ws.send('NICK justinfan'+(10000+Math.floor(Math.random()*89999)));ws.send('JOIN #'+chan)};
 ws.onmessage=e=>String(e.data).split(/\r?\n/).filter(Boolean).forEach(handleLine);
 ws.onclose=()=>{ws=null;if(want){status('wait','Reconectando…');setTimeout(()=>{if(want&&!ws)openWS()},Math.min(30000,1000*2**retry++))}else status('off','Desconectado')};ws.onerror=()=>{}}
function connect(){chan=S.channel.trim().toLowerCase().replace(/^#/,'').replace(/[^a-z0-9_]/g,'');if(!chan)return toast('Escribe el nombre del canal.',1);
 out();if(!clips.length)toast('Aún no tienes voz: no se oirá nada.',1);want=true;retry=0;if(!ws)openWS();else status('wait','Conectando…')}
function disconnect(){want=false;if(ws)ws.close();else status('off','Desconectado')}
T('#twcon').onclick=()=>want?disconnect():connect();
T('#twchan').onkeydown=e=>{if(e.key=='Enter')connect()};

/* Arranque: un enlace con ?canal=… abre esta pestaña y se conecta solo */
Promise.resolve(db).then(load).then(()=>{window.twRender();qInfo();if(urlChan){show('twitch')}if((urlChan||S.auto)&&S.channel)connect()});
})();
