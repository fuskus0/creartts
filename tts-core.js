/* Núcleo del TTS por fonemas: inventario de sonidos, texto → fonemas, segmentación
   y utilidades de audio. Sin DOM: se puede probar con Node. */
(function(root){
const SR=44100;
const key=s=>s.toLowerCase().replace(/ñ/g,'#').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/#/g,'ñ');
const V='aeiou';

/* ---------- Inventario de sonidos del español ----------
   t = tipo de corte: vocal | cont (continua, se sostiene) | exp (se graba con una vocal y se corta solo la consonante) | tap (r simple) */
const T_EXP=(s)=>`En el editor verás primero un pico breve (la ${s}, unos 30–120 ms) y después ondas regulares y grandes (la vocal). Borde izquierdo justo antes del pico; borde derecho justo antes de que empiecen las ondas regulares. Guarda solo la ${s}.`;
const T_CONT=(s)=>`Sostén el sonido ~1 s sin cambiar. Deja solo la parte estable del centro (150–250 ms), sin el arranque ni el final. Con «Sugerir corte» te lo propone.`;
const PH=[
 {k:'a',t:'vocal',say:'aaaa',ej:'a',how:'Di la vocal larga, con volumen y tono constantes. Deja la parte estable del centro (150–250 ms), sin silencio a los lados.'},
 {k:'e',t:'vocal',say:'eeee',ej:'e',how:'Igual que la A: larga y constante. Recorta a la parte estable del centro (150–250 ms).'},
 {k:'i',t:'vocal',say:'iiii',ej:'i, y final',how:'Larga y constante; recorta el centro estable (150–250 ms).'},
 {k:'o',t:'vocal',say:'oooo',ej:'o',how:'Larga y constante; recorta el centro estable (150–250 ms).'},
 {k:'u',t:'vocal',say:'uuuu',ej:'u, w',how:'Larga y constante; recorta el centro estable (150–250 ms).'},
 {k:'p',t:'exp',say:'paaa',ej:'p',how:T_EXP('P')},
 {k:'t',t:'exp',say:'taaa',ej:'t',how:T_EXP('T')},
 {k:'k',t:'exp',say:'kaaa',ej:'c, k, qu',how:T_EXP('K')},
 {k:'b',t:'exp',say:'baaa',ej:'b, v',how:T_EXP('B')},
 {k:'d',t:'exp',say:'daaa',ej:'d',how:T_EXP('D')},
 {k:'g',t:'exp',say:'gaaa',ej:'g, gu',how:T_EXP('G')},
 {k:'ch',t:'exp',say:'chaaa',ej:'ch',how:T_EXP('CH')},
 {k:'ll',t:'exp',say:'llaaa',ej:'ll',how:T_EXP('LL')},
 {k:'y',t:'exp',say:'yaaa',ej:'y + vocal',how:T_EXP('Y')},
 {k:'f',t:'cont',say:'ffff',ej:'f',how:T_CONT()},
 {k:'s',t:'cont',say:'ssss',ej:'s (y c, z si usas seseo)',how:T_CONT()},
 {k:'z',t:'cont',say:'zzzz (como «th» de «zapato»)',ej:'z, c+e/i',how:T_CONT()},
 {k:'j',t:'cont',say:'jjjj (como en «jota»)',ej:'j, g+e/i',how:T_CONT()},
 {k:'m',t:'cont',say:'mmmm',ej:'m',how:T_CONT()},
 {k:'n',t:'cont',say:'nnnn',ej:'n',how:T_CONT()},
 {k:'ñ',t:'cont',say:'ññññ',ej:'ñ',how:T_CONT()},
 {k:'l',t:'cont',say:'llll (solo la L, lengua arriba)',ej:'l',how:T_CONT()},
 {k:'rr',t:'cont',say:'rrrrr (vibrante larga)',ej:'rr, r inicial',how:'Haz vibrar la lengua ~1 s. Deja unos 200–300 ms del centro, con la vibración regular.'},
 {k:'r',t:'tap',say:'ara',ej:'r suave',how:'Di «ara» y recorta solo el golpe de lengua: el hueco breve (20–40 ms) entre las dos A. Borde izquierdo y derecho pegados a las vocales.'}
];
const PHK=new Set(PH.map(p=>p.k));
/* Sílabas: cada consonante con las 5 vocales. «r.a» = r suave + a (la «ra» suelta se lee rr). g+e/i se guardan como gue/gui. */
const VOW=['a','e','i','o','u'],CONS=PH.filter(p=>p.t!='vocal'&&p.k!='r'||p.k=='r').map(p=>p.k);
const SYL=[];CONS.forEach(cn=>VOW.forEach(v=>{
 const tap=cn=='r',name=tap?'r.'+v:(cn=='g'&&(v=='e'||v=='i')?'gu'+v:cn+v);
 const say=tap?v+'r'+v:name.replace(/^(.*?)([aeiou])$/,(m,a,b)=>a+b+b+b).replace(/^gu([ei])/,'gu$1');
 const cap=cn[0].toUpperCase()+cn.slice(1);
 SYL.push({name,c:cn,v,label:tap?'R·'+v+' (suave)':cap+(name.slice(cn.length)||v),say:tap?say:name+v+v,t:tap?'tsyl':'syl',
  how:tap?`Di «${say}» y quédate desde el golpe de lengua hasta unos 150 ms de la segunda vocal (quita la primera vocal).`
   :`Di «${say}». Corta desde justo antes de la consonante hasta unos 150–200 ms de vocal, sin silencio delante. «Sugerir corte» te lo propone.`})}));
const ALIAS={c:'k',q:'k',v:'b',w:'u'};
const itemOf=name=>{const n=name.trim().toLowerCase(),p=phOf(n);return p||SYL.find(s=>s.name==n)||null};
const phOf=name=>{const k=key(name).replace(/[^a-zñ]/g,'');return PH.find(p=>p.k==(PHK.has(k)?k:ALIAS[k]))||null};

/* ---------- Texto → fonemas (español) ---------- */
function g2p(word,seseo){
 let w=key(word.toLowerCase().replace(/gü/g,'g\u0001')).replace(/[^\p{L}\p{N}\u0001]/gu,'');
 const o=[],n=w.length,ei=c=>!!c&&'ei'.includes(c);
 for(let i=0;i<n;i++){const c=w[i],x=w[i+1],p=w[i-1]||'';
  switch(c){
   case 'c': if(x=='h'){o.push('ch');i++}else o.push(ei(x)?(seseo?'s':'z'):'k');break;
   case 'q': o.push('k');if(x=='u')i++;break;
   case 'g': if(x=='\u0001'){o.push('g','u');i++}else if(x=='u'&&ei(w[i+2])){o.push('g');i++}else o.push(ei(x)?'j':'g');break;
   case 'l': if(x=='l'){o.push('ll');i++}else o.push('l');break;
   case 'r': if(x=='r'){o.push('rr');i++}else if(i==0||'nls'.includes(p))o.push('rr');else o.push('r');break;
   case 'h': case '\u0001': break;
   case 'v': o.push('b');break;
   case 'w': o.push('u');break;
   case 'x': o.push('k','s');break;
   case 'y': o.push(x&&V.includes(x)?'y':'i');break;
   case 'z': o.push(seseo?'s':'z');break;
   default: o.push(c)}}
 return o}
/* Nombre de un fragmento → fonemas. Si el nombre ES un sonido del inventario (r, y, z, ch…), se respeta tal cual. */
function tokensOfName(name,seseo){if(name.includes('.')){const pr=name.trim().toLowerCase().split('.');if(pr.every(x=>PHK.has(x)))return pr}
 const k=key(name).replace(/[^a-zñ]/g,'');if(PHK.has(k))return[k];if(ALIAS[k]&&k.length==1&&k!='w')return[ALIAS[k]];return g2p(name,seseo)}

/* ---------- Segmentación por programación dinámica ----------
   map: «f.o.n» → clip. Prefiere piezas largas (menos uniones). Dos piezas pueden COMPARTIR una vocal (ti + in): se marcan ov
   y se funden. Los sonidos que faltan se devuelven con c:null. */
function planWord(tokens,map,maxL){
 const n=tokens.length,best=[{c:0}];
 for(let i=1;i<=n;i++){best[i]={c:1e9};
  for(let j=Math.max(0,i-maxL);j<i;j++){const cl=map.get(tokens.slice(j,i).join('.'));
   if(cl){if(best[j].c+1<best[i].c)best[i]={c:best[j].c+1,p:j,s:j,cl};
    const pv=best[j+1];
    if(V.includes(tokens[j])&&i-j>=2&&pv&&pv.cl&&pv.s<j&&pv.c+1.5<best[i].c)best[i]={c:pv.c+1.5,p:j+1,s:j,cl,ov:true}}
   else if(i-j==1&&best[j].c+100<best[i].c)best[i]={c:best[j].c+100,p:j,s:j}}}
 const segs=[];
 for(let i=n;i>0;i=best[i].p){const b=best[i],tk=tokens.slice(b.s,i);
  if(b.cl)segs.unshift({t:b.cl.name,tk,c:b.cl,ov:!!b.ov});
  else if(segs[0]&&!segs[0].c){segs[0].tk=tk.concat(segs[0].tk);segs[0].t=segs[0].tk.join('')}
  else segs.unshift({t:tk.join(''),tk,c:null,ov:false})}
 return segs}

/* ---------- Audio ---------- */
function xfade(a,b,n,pow){n=Math.max(0,Math.min(n,a.length>>1,b.length>>1));const o=new Float32Array(a.length+b.length-n);o.set(a);
 for(let i=0;i<n;i++){const t=(i+.5)/n,g1=pow?Math.cos(t*Math.PI/2):1-t,g2=pow?Math.sin(t*Math.PI/2):t; /* pow: potencia constante (sonidos distintos); lineal: misma vocal solapada */
  o[a.length-n+i]=a[a.length-n+i]*g1+b[i]*g2}
 o.set(b.subarray(n),a.length);return o}
function cat(...x){const o=new Float32Array(x.reduce((s,a)=>s+a.length,0));let p=0;x.forEach(a=>{o.set(a,p);p+=a.length});return o}
function resample(d,sp){const n=Math.max(1,Math.floor(d.length/sp)),o=new Float32Array(n);
 for(let i=0;i<n;i++){const x=i*sp,j=x|0,f=x-j;o[i]=d[j]*(1-f)+(d[j+1]||0)*f}
 const F=Math.min(Math.floor(.0015*SR),n>>1);for(let i=0;i<F;i++){o[i]*=i/F;o[n-1-i]*=i/F}return o}
function normGain(d,target=.09,max=4){let s=0,pk=0;for(let i=0;i<d.length;i++){const v=d[i];s+=v*v;const a=Math.abs(v);if(a>pk)pk=a}
 const rms=Math.sqrt(s/Math.max(1,d.length));if(!rms||!pk)return 1;return Math.max(.25,Math.min(max,target/rms,.95/pk))}

/* ---------- Ayudas de recorte (devuelven [inicio, fin] en segundos) ---------- */
function trimSil(d,rel=.05,pad=.006){let pk=0;for(let i=0;i<d.length;i++)pk=Math.max(pk,Math.abs(d[i]));
 if(!pk)return[0,d.length/SR];const th=pk*rel;let a=0,b=d.length-1;while(a<b&&Math.abs(d[a])<th)a++;while(b>a&&Math.abs(d[b])<th)b--;
 const P=Math.round(pad*SR);return[Math.max(0,a-P)/SR,Math.min(d.length,b+P+1)/SR]}
function snap(d,t,ms=4){const c=Math.round(t*SR),R=Math.round(ms/1000*SR);let best=c,bd=1e9;
 for(let i=Math.max(1,c-R);i<=Math.min(d.length-1,c+R);i++)if((d[i-1]<=0)!=(d[i]<=0)){const dist=Math.abs(i-c);if(dist<bd){bd=dist;best=i}}
 return best/SR}
const snapSel=(d,[s,e])=>{s=snap(d,s);e=snap(d,e);return e>s+.002?[s,e]:[s,e<=s?s+.002:e]};
function envelope(d,a,b,w){const env=[];for(let i=a;i+w<=b;i+=w){let s=0;for(let k=i;k<i+w;k++)s+=d[k]*d[k];env.push(Math.sqrt(s/w))}return env}
function suggest(d,type){
 let [s,e]=trimSil(d,.06,.004);const L=e-s;
 const center=keep=>{if(L>keep+.08){const m=(s+e)/2;s=m-keep/2;e=m+keep/2}};
 if(type=='vocal')center(.22);
 else if(type=='cont')center(.22);
 else if(type=='syl')e=Math.min(e,s+.22);
 else{const w=Math.round(.008*SR),a=Math.floor(s*SR),b=Math.floor(e*SR),env=envelope(d,a,b,w);
  if(env.length>8){
   if(type=='exp'||type=='pre'){const mx=Math.max(...env),f1=type=='pre'?.6:.4,f2=type=='pre'?.4:.25;let k=-1;
    for(let i=0;i<env.length-4;i++){if(env[i]>=f1*mx&&Math.min(env[i],env[i+1],env[i+2],env[i+3])>=f2*mx){k=i;break}}
    if(k>0)e=(a+k*w)/SR}
   else if(type=='tsyl'){const lo=Math.floor(env.length*.1),hi=Math.ceil(env.length*.6);let m=lo;for(let i=lo;i<hi;i++)if(env[i]<env[m])m=i;s=(a+Math.max(0,m-1)*w)/SR;e=Math.min(e,s+.2)}
   else if(type=='tap'){const lo=Math.floor(env.length*.25),hi=Math.ceil(env.length*.75);let m=lo;
    for(let i=lo;i<hi;i++)if(env[i]<env[m])m=i;
    s=(a+Math.max(0,m-1)*w)/SR;e=(a+Math.min(env.length,m+3)*w)/SR}}}
 return snapSel(d,[Math.max(0,s),Math.min(d.length/SR,e)])}


/* ---------- Grabación por lista: cortar una toma larga en trozos ---------- */
/* Devuelve [[inicio,fin],…] (s) de las zonas con voz. sens>1 = más sensible. */
function voicedSegments(d,sens=1,gap=.16,minLen=.06){
 const w=Math.round(.01*SR),env=[];for(let i=0;i+w<=d.length;i+=w){let s=0;for(let k=i;k<i+w;k++)s+=d[k]*d[k];env.push(Math.sqrt(s/w))}
 if(env.length<5)return[];const so=[...env].sort((a,b)=>a-b),noise=so[Math.floor(so.length*.2)],peak=so[Math.floor(so.length*.98)];
 if(peak<1e-4)return[];const on=Math.max(noise*3,peak*.05)/sens,off=on*.5,runs=[];let a=-1;
 for(let i=0;i<env.length;i++){if(a<0&&env[i]>on)a=i;else if(a>=0&&env[i]<off){runs.push([a,i]);a=-1}}if(a>=0)runs.push([a,env.length]);
 const g=Math.round(gap/.01),m=[];runs.forEach(r=>{const l=m[m.length-1];if(l&&r[0]-l[1]<g)l[1]=r[1];else m.push([...r])});
 const out=[];m.filter(r=>(r[1]-r[0])*.01>=minLen).forEach(r=>{const s=Math.max(out.length?out[out.length-1][1]:0,r[0]*.01-.03);out.push([s,Math.min(d.length/SR,r[1]*.01+.05)])});return out}
/* Reparte los trozos entre los n elementos de la lista. marks[i] = segundo en que se mostró el elemento i. */
function assignSegments(segs,marks,n){
 if(segs.length==n)return segs.map(s=>({seg:s,q:'ok'}));
 const out=Array.from({length:n},()=>({seg:null,q:'falta'})),gr=Array.from({length:n},()=>[]);
 segs.forEach(s=>{let w=-1;for(let i=0;i<n;i++)if(marks[i]-.15<=s[0])w=i;if(w>=0)gr[w].push(s)});
 gr.forEach((g,i)=>{if(!g.length)return;g.sort((a,b)=>a[0]-b[0]);const m=[];g.forEach(s=>{const l=m[m.length-1];if(l&&s[0]-l[1]<.35)l[1]=s[1];else m.push([...s])});
  m.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));out[i]={seg:m[0],q:'dudoso'}});return out}

const api={voicedSegments,assignSegments,SR,key,PH,PHK,SYL,VOW,CONS,itemOf,phOf,g2p,tokensOfName,planWord,xfade,cat,resample,normGain,trimSil,snap,snapSel,suggest};
if(typeof module!='undefined'&&module.exports)module.exports=api;else root.TTS=api;
})(typeof window!='undefined'?window:globalThis);
