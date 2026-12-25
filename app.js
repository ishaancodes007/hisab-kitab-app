'use strict';
const KEY='helpinghand-v1', DAY=864e5, MODES=['cash','upi','card'];
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>{const n=parseFloat(String(v??'').replace(/[₹,\s]/g,''));return isFinite(n)&&n>0?n:0};
const rs=n=>'₹'+(Math.round(n*100)/100).toLocaleString('en-IN');
const iso=t=>{const d=new Date(t);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const today=()=>iso(Date.now());
const okDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&!isNaN(new Date(d));
const L=(en,hi)=>S.lang==='hi'?hi:en;
const key=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
const nice=d=>new Date(d+'T12:00').toLocaleDateString(S.lang==='hi'?'hi-IN':'en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'});

/* ---------- storage: everything lives on this device ---------- */
const blank=()=>({lang:'en',shop:'My Shop',demo:false,entries:[],phones:{},lows:{},drafts:[],queue:[]});
function sample(){
  const d=n=>iso(Date.now()+n*DAY), E=(o,n)=>({id:uid(),created:Date.now()+n*DAY,date:d(n),source:'typed',note:'',lines:[],cash:0,upi:0,card:0,total:0,customer:'',item:'',qty:0,expiry:'',...o});
  return {...blank(),demo:true,entries:[
    E({type:'stock',item:'Maggi',qty:24,expiry:d(90)},-22),E({type:'stock',item:'Milk 500ml',qty:12,expiry:d(1)},-1),E({type:'stock',item:'Bread',qty:8,expiry:d(3)},-2),
    E({type:'sale',customer:'Ramesh',total:450,note:'monthly ration'},-22),
    E({type:'sale',lines:[{name:'Maggi',qty:20}],total:280,cash:200,upi:80},-2),
    E({type:'sale',lines:[{name:'Milk 500ml',qty:4},{name:'Bread',qty:2}],total:210,upi:210},-1),
    E({type:'payment',customer:'Ramesh',total:150,cash:150},-1),
    E({type:'sale',lines:[{name:'Bread',qty:2}],total:90,cash:90},0)]};
}
function fromOld(){ /* carry over what was entered in the first version */
  try{
    const o=JSON.parse(localStorage.getItem('kirana-v1')); if(!o||o.demo)return null;
    const s={...blank(),lang:o.lang||'en',shop:o.shop||'My Shop'};
    const E=(x,t)=>s.entries.push({id:uid(),created:t,date:iso(t),source:'typed',note:'',lines:[],cash:0,upi:0,card:0,total:0,customer:'',item:'',qty:0,expiry:'',...x});
    o.items.forEach(i=>{E({type:'count',item:i.name,qty:i.qty,expiry:i.exp||'',total:0},Date.now());s.lows[key(i.name)]=i.low});
    o.cust.forEach(c=>{if(c.phone)s.phones[key(c.name)]=c.phone;c.log.forEach(l=>E(l.amt>0?{type:'sale',customer:c.name,total:l.amt}:{type:'payment',customer:c.name,total:-l.amt,cash:-l.amt},l.t))});
    o.sales.filter(x=>x.mode!=='udhaar').forEach(x=>E({type:'sale',lines:x.lines.map(l=>({name:l.name,qty:l.qty})),total:x.total,[x.mode]:x.total},x.t));
    return s;
  }catch(e){return null}
}
let S;
try{const raw=localStorage.getItem(KEY);S=raw?{...blank(),...JSON.parse(raw)}:fromOld()||sample()}
catch(e){try{localStorage.setItem(KEY+'-damaged',localStorage.getItem(KEY))}catch(_){}S=sample()}
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(S));return true}
  catch(e){toast(L('⚠️ Could not save on this phone. Take a backup now.','⚠️ इस फ़ोन पर सेव नहीं हुआ। अभी बैकअप लें।'));return false}
}

/* ---------- everything is worked out from the logbook ---------- */
const sorted=()=>[...S.entries].sort((a,b)=>a.date.localeCompare(b.date)||a.created-b.created);
const paid=e=>e.cash+e.upi+e.card;
const credit=e=>e.type==='sale'?Math.max(0,Math.round((e.total-paid(e))*100)/100):0;
function stock(){
  const m=new Map();
  for(const e of sorted()){
    if(e.type==='stock'||e.type==='count'){
      const k=key(e.item), x=m.get(k)||{name:e.item,qty:0,exp:''};
      if(e.expiry&&(e.type==='count'||x.qty<=0||!x.exp||e.expiry<x.exp))x.exp=e.expiry; else if(x.qty<=0)x.exp='';
      x.qty=e.type==='count'?e.qty:x.qty+e.qty; m.set(k,x);
    }else if(e.type==='sale') for(const l of e.lines){const x=m.get(key(l.name));if(x)x.qty-=l.qty}
  }
  return [...m].map(([k,x])=>({...x,k,low:S.lows[k]??5,days:x.exp?Math.round((new Date(x.exp)-new Date(today()))/DAY):null}));
}
function people(){
  const m=new Map();
  for(const e of sorted()){
    if(!e.customer)continue;
    const k=key(e.customer), c=m.get(k)||{k,name:e.customer,took:[],got:0,log:[]};
    if(credit(e))c.took.push({date:e.date,amt:credit(e)});
    if(e.type==='payment')c.got+=e.total;
    c.log.push(e); m.set(k,c);
  }
  return [...m.values()].map(c=>{
    const due=Math.round((c.took.reduce((a,t)=>a+t.amt,0)-c.got)*100)/100;
    let left=c.got, age=0;
    for(const t of c.took){if(left>=t.amt){left-=t.amt;continue}age=Math.max(0,Math.round((new Date(today())-new Date(t.date))/DAY));break}
    return {...c,due,age};
  });
}
const totals=list=>list.reduce((a,e)=>{if(e.type==='sale'){a.sales+=e.total;a.udhaar+=credit(e)}if(e.type==='sale'||e.type==='payment')MODES.forEach(m=>a[m]+=e[m]);return a},{sales:0,udhaar:0,cash:0,upi:0,card:0});

/* ---------- words ---------- */
const typeName=t=>({sale:L('Sale','बिक्री'),payment:L('Money received','पैसे मिले'),stock:L('New stock','नया माल'),count:L('Stock on shelf','बचा हुआ माल')})[t];
const modeName=m=>({cash:L('Cash','नकद'),upi:'UPI',card:L('Card','कार्ड')})[m];
const linesText=l=>l.map(x=>`${x.qty} ${x.name}`).join(', ');
const textLines=t=>String(t||'').split(/[,;\n+]/).map(s=>s.trim()).filter(Boolean).map(s=>{const a=s.match(/^(\d+(?:\.\d+)?)\s*[x×]?\s+(.+)$/),b=s.match(/^(.+?)\s*[x×]\s*(\d+(?:\.\d+)?)$/);return a?{qty:+a[1],name:a[2]}:b?{qty:+b[2],name:b[1]}:{qty:1,name:s}});

/* ---------- making entries from AI output or plain words ---------- */
function draft(o={},source='typed'){
  const type=['sale','payment','stock','count'].includes(o.type)?o.type:'sale';
  const lines=Array.isArray(o.items)?o.items.filter(i=>i&&i.name).map(i=>({name:String(i.name),qty:num(i.qty)||1})):[];
  const e={id:uid(),type,date:okDate(o.date)?o.date:'',customer:String(o.customer||''),itemsText:linesText(lines),item:String(o.item||''),qty:o.qty==null||o.qty===''?'':num(o.qty),expiry:okDate(o.expiry)?o.expiry:'',total:num(o.total)||'',cash:num(o.cash)||'',upi:num(o.upi)||'',card:num(o.card)||'',note:String(o.note||''),credit:!!o.credit,source};
  if(type==='payment'&&!e.total)e.total=num(e.cash)+num(e.upi)+num(e.card)||'';
  return e;
}
const EXAMPLE='{"entries":[{"type":"sale","date":"","customer":"Ramesh","items":[{"name":"Maggi","qty":2}],"total":28,"cash":20,"upi":0,"card":0,"credit":true,"note":""},{"type":"payment","date":"2026-01-05","customer":"Sunita","total":200,"upi":200},{"type":"stock","date":"","item":"Sugar 1kg","qty":10,"expiry":"","total":450}],"unclear":""}';
function prompt(what){
  return `You are filling a shop logbook for an Indian kirana store. Extract EVERY record from ${what}. It may be in English, Hindi or Hinglish, with a messy layout.
Types: "sale" (goods sold), "payment" (a customer paying back old udhaar), "stock" (goods arrived from supplier), "count" (how much is left on the shelf).
Rules:
- Today is ${today()}. Dates are day/month in India. Output YYYY-MM-DD. A date heading applies to the lines under it. If there is NO date written or said for a record, use "". Never guess a date.
- For a sale: total is the bill amount. cash, upi, card are the amounts actually paid by each mode, so split payments are separate numbers. Any unpaid rest is udhaar: set credit true ONLY if udhaar, credit, baaki or part payment is indicated. If the mode is not stated, leave cash, upi and card at 0 and credit false. Never guess the mode. Unknown numbers are 0.
- Put extra remarks in "note". Put anything you could not read or were unsure about in "unclear". Do not invent values.
- Known items: ${stock().map(x=>x.name).join(', ')||'none'}. Known customers: ${people().map(c=>c.name).join(', ')||'none'}. Reuse these spellings when they are clearly the same.
Reply with only JSON shaped like this example: ${EXAMPLE}`;
}
/* simple rules, used when AI is not available */
function parse(text){
  let s=' '+text.toLowerCase().replace(/[,;]/g,' ').replace(/\s+/g,' ').trim()+' ';
  const mode=/ (upi|gpay|phonepe|paytm) /.test(s)?'upi':/ card /.test(s)?'card':/ (cash|nakad|नकद) /.test(s)?'cash':'';
  const owes=/ (udhaar|udhar|credit|baaki|khata|उधार) /.test(s);
  const date=/ (today|aaj|आज) /.test(s)?today():/ (yesterday|kal|कल) /.test(s)?iso(Date.now()-DAY):'';
  const known=people().find(c=>s.includes(' '+c.k+' '));
  const base={date,note:text};
  let m=s.match(/^ (.+?) (?:paid|gave|jama|diya|diye) (?:rs |₹ ?)?(\d+)/);
  if(m){const who=known?known.name:cap(m[1].replace(/ (ne|ji)$/,''));return draft({...base,type:'payment',customer:who,total:+m[2],[mode||'cash']:mode?+m[2]:0},'voice')}
  m=s.match(/^ (?:stock|new stock|maal) (\d+) (.+?) (?:(?:today|yesterday|aaj|kal) )?$/)||s.match(/^ (\d+) (.+?) (?:aaya|aaye|came|received) /);
  if(m)return draft({...base,type:'stock',qty:+m[1],item:cap(m[2])},'voice');
  const amt=s.match(/ (?:total|rs|₹|for|rupees|rupaye) ?(\d+)/)||s.match(/ (\d+) ?(?:rs|rupees|rupaye|₹) /);
  if(amt)s=s.replace(amt[0],' ');
  const items=[...s.matchAll(/ (\d+) ([a-z\u0900-\u097f]+)(?= )/g)].map(x=>({qty:+x[1],name:(stock().find(i=>i.k.split(' ')[0]===x[2])||{}).name||cap(x[2])}));
  let who=known&&known.name;
  if(!who&&owes){const w=s.match(/ ([a-z\u0900-\u097f]{3,}) (?:ko |ka )?(?:udhaar|udhar|credit|baaki|khata|उधार)/);who=w&&cap(w[1])}
  const total=amt?+amt[1]:0;
  return draft({...base,type:'sale',items,customer:who||'',total,credit:owes,...(mode&&!owes?{[mode]:total}:{})},'voice');
}
const cap=s=>s.replace(/^./,c=>c.toUpperCase());

/* ---------- checking before anything is saved ---------- */
function problem(d){
  if(!okDate(d.date))return L('Add the date','तारीख डालें');
  if(d.type==='stock'||d.type==='count'){
    if(!d.item.trim())return L('Which item?','कौन सा सामान?');
    if(d.qty===''||!(+d.qty>=0)||(d.type==='stock'&&!num(d.qty)))return L('How many?','कितने?');
    return '';
  }
  const p=num(d.cash)+num(d.upi)+num(d.card), t=num(d.total);
  if(d.type==='payment'){
    if(!d.customer.trim())return L('Who paid?','किसने दिया?');
    if(!t)return L('How much?','कितना?');
    if(Math.abs(p-t)>.01)return L('Split the amount into Cash / UPI / Card','रकम को नकद / UPI / कार्ड में बाँटें');
    return '';
  }
  if(!t)return L('What is the total ₹?','कुल कितना ₹?');
  if(p>t+.01)return L('Paid is more than the total','दिया गया पैसा कुल से ज़्यादा है');
  if(p<t-.01){
    if(!d.credit&&!p)return L('How was it paid?','पैसे कैसे मिले?');
    if(!d.customer.trim())return L('Who owes the rest? Add the name','बाकी किस पर है? नाम लिखें');
  }
  return '';
}
function toEntry(d){
  const goods=d.type==='stock'||d.type==='count', sale=d.type==='sale';
  return {id:d.id,type:d.type,date:d.date,source:d.source,note:d.note.trim(),created:d.created||Date.now(),
    customer:goods?'':d.customer.trim(),lines:sale?textLines(d.itemsText):[],item:goods?d.item.trim():'',qty:goods?+d.qty||0:0,expiry:goods?d.expiry:'',
    total:num(d.total),cash:goods?0:num(d.cash),upi:goods?0:num(d.upi),card:goods?0:num(d.card)};
}

/* ---------- AI, voice and files (each one is optional) ---------- */
let ai=null, dict=null, dl=null, canPhoto=false, busy=null, rec=null;
const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):Promise.resolve(null);
use('sample').then(async s=>{ai=s;canPhoto=!!(s&&(await s.limits().catch(()=>null))?.images);render()});
use('dictation').then(d=>{dict=d;if(d){d.onFinal(({text})=>hear(text,true));d.onPartial(({text})=>hear(text,false));d.onState(({state})=>{if(state==='idle')stopped()})}});
use('downloads').then(d=>dl=d);
/* On our own web host (not inside Claude), reading goes through /api/read */
let serverAI=false;
const PIN='hisab-pin';
const getPin=()=>{try{return localStorage.getItem(PIN)||''}catch(e){return ''}};
const b64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(blob)});
if(!window.claude&&location.protocol.startsWith('http'))fetch('api/read').then(r=>r.json()).then(j=>{
  if(!j.ready)return;
  ai={json:async(prompt,{images,signal}={})=>{
    let r;try{r=await fetch('api/read',{method:'POST',signal,headers:{'content-type':'application/json','x-shop-pin':getPin()},body:JSON.stringify({prompt,image:images?await b64(images):undefined})})}
    catch(e){throw{code:signal?.aborted?'cancelled':'upstream_error'}}
    const out=await r.json().catch(()=>({code:'upstream_error'}));
    if(!r.ok)throw{code:out.code};
    return out;
  }};
  serverAI=canPhoto=true;
}).catch(()=>{});
const aiErr=e=>e?.code==='pin'?L('Type the shop PIN in ⚙️ Settings, then try again.','⚙️ सेटिंग में दुकान का PIN डालें, फिर कोशिश करें।'):e?.code==='rate_limited'?L('Too many tries just now. Wait a little.','थोड़ी देर बाद कोशिश करें।'):e?.code==='not_granted'?L('AI reading was not allowed.','AI पढ़ने की अनुमति नहीं मिली।'):e?.code==='invalid_json'?L('Could not understand it. Try a clearer photo.','समझ नहीं आया। साफ़ फ़ोटो लें।'):L('Could not reach the AI. Check the internet.','AI तक नहीं पहुँचे। इंटरनेट देखें।');

async function read(input,options,source){
  busy=new AbortController();
  sheet(`<h2>📖 ${L('Reading…','पढ़ रहे हैं…')}</h2><div class="card">${L('This can take up to a minute.','इसमें एक मिनट तक लग सकता है।')}</div>`);
  try{
    const out=await ai.json(input,{...options,signal:busy.signal});
    const found=(Array.isArray(out?.entries)?out.entries:[]).filter(Boolean).map(o=>draft(o,source));
    if(!found.length){close();toast(L('No entries found','कोई एंट्री नहीं मिली'));return false}
    S.drafts.push(...found);S.unclear=String(out.unclear||'');save();render();review();return true;
  }catch(e){if(e?.code!=='cancelled'){close();toast(aiErr(e))}return false}
}
function shrink(file){
  return new Promise((ok,no)=>{const img=new Image(),url=URL.createObjectURL(file);
    img.onload=()=>{const k=Math.min(1,1400/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',.75))};
    img.onerror=()=>{URL.revokeObjectURL(url);no()};img.src=url});
}
const toBlob=u=>{const b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:'image/jpeg'})};
async function scanQueued(id){
  const p=S.queue.find(x=>x.id===id); if(!p)return;
  if(!ai||!canPhoto||!navigator.onLine){toast(L('Photo is kept. Reading needs internet and AI.','फ़ोटो रखी गई है। पढ़ने के लिए इंटरनेट और AI चाहिए।'));return}
  if(await read(prompt('the photo of a handwritten or printed shop notebook page'),{images:toBlob(p.data),modelTier:'default'},'scan')){S.queue=S.queue.filter(x=>x.id!==id);save();render()}
}
$('#photo').onchange=async e=>{
  const f=e.target.files[0]; e.target.value=''; if(!f)return;
  let data; try{data=await shrink(f)}catch(_){toast(L('Could not open that photo','फ़ोटो नहीं खुली'));return}
  const p={id:uid(),data,date:today()}; S.queue.push(p);
  if(!save()){S.queue.pop();return}
  render(); scanQueued(p.id);
};

function speak(){
  sheet(`<h2>🎤 ${L('Say it','बोलिए')}</h2><div class="m">${L('“Yesterday Ramesh took 2 Maggi, 28 rupees, udhaar” · “Sunita paid 200 by UPI” · “20 bread came today”','“कल रमेश ने 2 मैगी ली, 28 रुपये, उधार” · “सुनीता ने 200 UPI से दिए”')}</div>
  <textarea id="said" aria-label="${L('Your words','आपके शब्द')}"></textarea><div class="m" id="live"></div>
  <button class="wide" id="mic">🎤 ${L('Start listening','सुनना शुरू करें')}</button>
  <div class="m">${L('No mic button working? Use the 🎤 on your phone keyboard.','माइक न चले तो कीबोर्ड का 🎤 दबाएँ।')}</div>
  <button class="p wide" id="go">✔ ${L('Make entry','एंट्री बनाएँ')}</button>`);
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!dict&&(window.claude||!SR))$('#mic').hidden=true;
  $('#mic').onclick=()=>{
    if(rec){rec==='d'?dict.stop():rec.stop();return}
    if(dict){rec='d';dict.start().catch(()=>{stopped();toast(L('Mic not allowed. Type instead.','माइक की अनुमति नहीं। लिखें।'))})}
    else{rec=new SR();rec.lang=S.lang==='hi'?'hi-IN':'en-IN';rec.interimResults=true;rec.continuous=true;
      rec.onresult=ev=>{let live='';for(let i=ev.resultIndex;i<ev.results.length;i++){const r=ev.results[i];r.isFinal?hear(r[0].transcript,true):live+=r[0].transcript}hear(live,false)};
      rec.onend=stopped;rec.onerror=()=>toast(L('Voice did not work. Type instead.','आवाज़ नहीं चली। लिखें।'));rec.start()}
    $('#mic').textContent='⏹ '+L('Stop','रोकें');
  };
  $('#go').onclick=async()=>{
    if(rec){if(rec==='d')await dict.stop();else rec.stop()}
    const text=$('#said').value.trim(); if(!text){toast(L('Say or type something first','पहले कुछ बोलें या लिखें'));return}
    if(ai&&navigator.onLine){const ok=await read(prompt('these spoken words')+'\n\nWords:\n'+text,{},'voice');if(ok)return}
    S.drafts.push(parse(text));S.unclear='';save();render();review();
  };
}
function hear(text,final){const box=$('#said');if(!box)return;if(final){box.value=(box.value+' '+text.trim()).trim();$('#live').textContent=''}else $('#live').textContent=text}
function stopped(){rec=null;const b=$('#mic');if(b)b.textContent='🎤 '+L('Start listening','सुनना शुरू करें')}

/* ---------- low stock alert, shown the moment an entry is saved ---------- */
const levels=()=>new Map(stock().map(x=>[x.k,x]));
function lowAlert(before,more){
  const hit=stock().filter(x=>{const b=before.get(x.k);return x.qty<=x.low&&(!b||b.qty>b.low||(b.qty>0&&x.qty<=0))});
  if(!hit.length)return false;
  const text=`${L('Order from','ऑर्डर')} ${S.shop}:\n`+hit.map(x=>`• ${x.name} – ${Math.max(1,x.low*2-Math.max(0,x.qty))}`).join('\n');
  sheet(`<h2>🔔 ${L('Running low!','सामान कम हो गया!')}</h2>${hit.map(x=>`<div class="card">📦 <b>${esc(x.name)}</b> <span class="tag ${x.qty<=0?'red':'amb'}">${x.qty<=0?L('Finished','ख़त्म'):L(`Only ${x.qty} left`,`सिर्फ़ ${x.qty} बचे`)}</span></div>`).join('')}
  <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">💬 ${L('Send order on WhatsApp','WhatsApp पर ऑर्डर भेजें')}</a>${more?`<button class="p wide" data-act="review">${L('Continue checking entries','बाकी एंट्री जाँचें')}</button>`:''}`);
  return true;
}

/* ---------- the entry form (used for new, checked and edited entries) ---------- */
const sumPaid=d=>num(d.cash)+num(d.upi)+num(d.card);
const chosen=d=>{const t=num(d.total);if(d.type==='sale'&&d.credit&&!sumPaid(d))return 'udhaar';return MODES.find(m=>t&&num(d[m])===t)||''};
const payButtons=(d,i)=>`<div class="pay">${[...MODES,...(d.type==='sale'?['udhaar']:[])].map(m=>`<button type="button" data-all="${m}" data-i="${i}" class="${chosen(d)===m?'p':''}" aria-pressed="${chosen(d)===m}">${{cash:'💵',upi:'📱',card:'💳',udhaar:'📒'}[m]} ${m==='udhaar'?L('Udhaar','उधार'):modeName(m)}</button>`).join('')}</div>`;
function fields(d,i){
  const f=(k,label,type='text',extra='')=>`<div><label for="${k}${i}">${label}</label><input id="${k}${i}" data-i="${i}" data-k="${k}" type="${type}" value="${esc(d[k])}" ${type==='number'?'inputmode="decimal" min="0" step="any"':''} ${extra}></div>`;
  const goods=d.type==='stock'||d.type==='count';
  const split=d.split||(!chosen(d)&&sumPaid(d)>0);
  let h=`<div class="two"><div><label for="type${i}">${L('Kind','किस्म')}</label><select id="type${i}" data-i="${i}" data-k="type">${['sale','payment','stock','count'].map(t=>`<option value="${t}" ${t===d.type?'selected':''}>${typeName(t)}</option>`).join('')}</select></div>${f('date',L('Date','तारीख'),'date')}</div>`;
  let more=f('note',L('Note (anything special)','नोट (कोई खास बात)'));
  if(goods){
    h+=f('item',L('Item','सामान'),'text','list="items"')+f('qty',L('Quantity','कितने'),'number');
    more=f('expiry',L('Expiry date','एक्सपायरी'),'date')+f('total',L('Cost ₹','लागत ₹'),'number')+more;
  }else{
    h+=f('customer',L('Customer name','ग्राहक का नाम'),'text','list="names"');
    if(d.type==='sale')h+=f('itemsText',L('Items (like 2 Maggi, 1 Bread)','सामान (जैसे 2 Maggi, 1 Bread)'));
    h+=f('total',L('Total ₹','कुल ₹'),'number')+`<label>${L('How was it paid?','पैसे कैसे मिले?')}</label>${payButtons(d,i)}`
      +(split?`<div class="three">${MODES.map(m=>f(m,modeName(m)+' ₹','number')).join('')}</div>`:`<button type="button" class="link" data-split="${i}">${L('Part payment / mixed','आधा या मिला-जुला भुगतान')}</button>`);
  }
  return h+`<details ${d.note||d.expiry?'open':''}><summary>${L('More (note, expiry)','और (नोट, एक्सपायरी)')}</summary>${more}</details>`;
}
const lists=()=>`<datalist id="names">${people().map(c=>`<option value="${esc(c.name)}">`).join('')}</datalist><datalist id="items">${stock().map(x=>`<option value="${esc(x.name)}">`).join('')}</datalist>`;
function status(d){
  const p=problem(d); if(p)return `<span class="tag red">⚠ ${p}</span>`;
  const due=d.type==='sale'?num(d.total)-num(d.cash)-num(d.upi)-num(d.card):0;
  return `<span class="tag grn">✔ ${L('Ready','तैयार')}</span>${due>.01?`<span class="tag amb">${L('Udhaar','उधार')} ${rs(due)}</span>`:''}`;
}
let editing=null; /* the drafts currently on screen */
function refresh(){
  editing.forEach((d,i)=>{const el=$('#st'+i);if(el)el.innerHTML=status(d)});
}
function summary(d){
  if(d.type==='stock'||d.type==='count')return `${d.qty===''?'?':d.qty} ${d.item||'?'}`;
  const udhaar=d.type==='sale'&&(sumPaid(d)||d.credit)?Math.max(0,num(d.total)-sumPaid(d)):0;
  return [d.customer,d.itemsText,num(d.total)?rs(num(d.total)):'',...MODES.filter(m=>num(d[m])).map(m=>modeName(m)+(udhaar?' '+rs(num(d[m])):'')),udhaar?L('Udhaar','उधार')+' '+rs(udhaar):''].filter(Boolean).join(' · ')||typeName(d.type);
}
/* the single next thing still missing */
function question(d,i){
  const ask=(k,label,type='text',extra='')=>`<label class="ask" for="ans${i}">${label}</label><div class="row"><input id="ans${i}" class="f" type="${type}" ${type==='number'?'inputmode="decimal" min="0" step="any"':''} ${extra}><button class="p" data-ans="${k}" data-i="${i}">OK</button></div>`;
  if(d.type==='stock'||d.type==='count'){
    if(!d.item.trim())return ask('item',L('Which item?','कौन सा सामान?'),'text','list="items"');
    return ask('qty',L('How many?','कितने?'),'number');
  }
  const t=num(d.total),p=sumPaid(d);
  if(d.type==='payment'&&!d.customer.trim())return ask('customer',L('Who paid?','किसने दिया?'),'text','list="names"');
  if(!t)return ask('total',L('How much ₹?','कितने ₹?'),'number');
  if(p>t+.01||(d.type==='payment'&&p&&p<t-.01)){return `<div class="ask">${problem(d)}</div>`}
  if(!p&&(d.type==='payment'||!d.credit))return `<div class="ask">${L('How was it paid?','पैसे कैसे मिले?')}</div>${payButtons(d,i)}<button class="link" data-split="${i}">${L('Part payment / mixed','आधा या मिला-जुला भुगतान')}</button>`;
  return ask('customer',L('Who owes this? Name','किस पर उधार है? नाम'),'text','list="names"');
}
function commit(good){
  const undo=snapshot(), before=levels(), ids=new Set(good.map(d=>d.id));
  S.entries.push(...good.map(toEntry)); S.drafts=S.drafts.filter(d=>!ids.has(d.id)); if(!S.drafts.length)S.unclear='';
  if(!save()){undo();return}
  const left=S.drafts.length;
  day=good.map(x=>x.date).sort().pop(); if(!left)go('book'); else render();
  if(!lowAlert(before,left))left?review():close();
  toast(`${good.length} ${L('saved','सेव हुईं')}`,undo);
}
function review(){
  editDraw=review; editing=S.drafts; if(!editing.length){close();return}
  const undated=editing.filter(d=>!okDate(d.date)).length, ready=editing.filter(d=>!problem(d));
  const top=$('#sb').scrollTop;
  sheet(`<h2>${L('Is this right?','क्या यह सही है?')} (${editing.length})</h2>
  ${S.unclear?`<div class="card amb">👀 ${L('Not sure about','पक्का नहीं')}: ${esc(S.unclear)}</div>`:''}
  ${undated?`<div class="card red"><div class="ask">📅 ${L('Which date is this?','यह किस तारीख का है?')}</div><button class="p wide" id="tod">${L('Today','आज')}</button><button class="wide" id="yes">${L('Yesterday','कल')}</button><label for="alld">${L('Another day','कोई और दिन')}</label><input id="alld" type="date"></div>`:''}
  ${editing.map((d,i)=>{const p=problem(d);return `<div class="card"><div class="sum">${esc(summary(d))}</div><div class="m">${typeName(d.type)}${d.date?' · '+nice(d.date):''}${d.note?' · ✎ '+esc(d.note):''}</div>
    ${!undated&&p?question(d,i):''}
    <div class="row acts">${!p?`<button class="p f" data-ok="${i}">✔ ${L('Correct','सही है')}</button>`:'<span class="f"></span>'}<button data-change="${i}">✏️ ${L('Change','बदलें')}</button><button data-drop="${i}" aria-label="${L('Remove','हटाएँ')}">🗑</button></div></div>`}).join('')}
  ${lists()}${ready.length>1?`<button class="p wide" id="saveall">✔ ${L('All correct, save','सब सही है, सेव करें')} (${ready.length})</button>`:''}`);
  $('#sb').scrollTop=top;
  if(undated){
    const apply=v=>{if(!okDate(v))return;editing.forEach(d=>{if(!okDate(d.date))d.date=v});save();review()};
    $('#tod').onclick=()=>apply(today()); $('#yes').onclick=()=>apply(iso(Date.now()-DAY)); $('#alld').onchange=e=>apply(e.target.value);
  }
  if(ready.length>1)$('#saveall').onclick=()=>commit(S.drafts.filter(d=>!problem(d)));
}
function changeDraft(d){
  const draw=()=>{editing=[d];sheet(`<h2>✏️ ${L('Change','बदलें')}</h2><div class="card">${fields(d,0)}<div id="st0">${status(d)}</div></div>${lists()}<button class="p wide" data-act="review">✔ ${L('Done','हो गया')}</button>`)};
  editDraw=draw; draw();
}

/* ---------- evening hisaab: the day on one screen ---------- */
function hisaab(){
  const list=S.entries.filter(e=>e.date===today()), t=totals(list);
  const gave=list.filter(e=>credit(e)), got=list.filter(e=>e.type==='payment');
  const low=stock().filter(x=>x.qty<=x.low), inHand=t.cash+t.upi+t.card;
  const orderText=low.map(x=>`• ${x.name} – ${Math.max(1,x.low*2-Math.max(0,x.qty))}`).join('\n');
  const text=[`${S.shop} – ${nice(today())}`,`${L('Sales','बिक्री')}: ${rs(t.sales)}`,`${L('Money received','पैसे मिले')}: ${rs(inHand)} (${MODES.map(m=>`${modeName(m)} ${rs(t[m])}`).join(', ')})`,`${L('New udhaar','नया उधार')}: ${rs(t.udhaar)}`,...gave.map(e=>`  ${e.customer} ${rs(credit(e))}`),low.length?`${L('To order','मँगाना है')}:\n${orderText}`:''].filter(Boolean).join('\n');
  const rows=(a,f)=>a.map(f).join('')||`<div class="m">${L('Nothing','कुछ नहीं')}</div>`;
  sheet(`<h2>🌙 ${L("Today's hisaab",'आज का हिसाब')}</h2><div class="m">${nice(today())}</div>
  ${S.drafts.length?`<button class="wide amb" data-act="review">📝 ${S.drafts.length} ${L('entries not saved yet. Check them first','एंट्री अभी सेव नहीं हुई। पहले जाँचें')}</button>`:''}
  <div class="card"><div class="m">${L('Money received today','आज पैसे मिले')}</div><div class="big">${rs(inHand)}</div>${MODES.map(m=>`<div class="row"><span class="f">${modeName(m)}</span><b>${rs(t[m])}</b></div>`).join('')}</div>
  <div class="card"><div class="row"><span class="f">${L('Total sales','कुल बिक्री')}</span><b>${rs(t.sales)}</b></div></div>
  <div class="card"><b>📒 ${L('New udhaar','नया उधार')} ${rs(t.udhaar)}</b>${rows(gave,e=>`<div class="row"><span class="f">${esc(e.customer)}</span><b>${rs(credit(e))}</b></div>`)}</div>
  <div class="card"><b>💰 ${L('Old udhaar paid back','पुराना उधार वापस')}</b>${rows(got,e=>`<div class="row"><span class="f">${esc(e.customer)}</span><b>${rs(e.total)}</b></div>`)}</div>
  <div class="card"><b>🛒 ${L('To order','मँगाना है')}</b>${rows(low,x=>`<div class="row"><span class="f">${esc(x.name)}</span><span class="tag amb">${Math.max(0,x.qty)} ${L('left','बचे')}</span></div>`)}</div>
  <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">💬 ${L('Send hisaab on WhatsApp','हिसाब WhatsApp करें')}</a>`);
}

function editSheet(e,isNew){
  const d=isNew?e:{...e,itemsText:linesText(e.lines),total:e.total||'',cash:e.cash||'',upi:e.upi||'',card:e.card||'',credit:credit(e)>0};
  editing=[d];
  const draw=()=>{
    sheet(`<h2>${isNew?L('Write an entry','एंट्री लिखें'):L('Edit entry','एंट्री बदलें')}</h2><div class="card">${fields(d,0)}<div id="st0">${status(d)}</div></div>${lists()}<button class="p wide" id="one">✔ ${L('Save','सेव करें')}</button>${isNew?'':`<button class="wide" id="del">🗑 ${L('Delete entry','एंट्री हटाएँ')}</button>`}`);
    $('#one').onclick=()=>{const p=problem(d);if(p){toast(p);return}const undo=snapshot(),before=levels(),n=toEntry(d);const at=S.entries.findIndex(x=>x.id===n.id);at<0?S.entries.push(n):S.entries[at]=n;if(!save()){undo();return}day=n.date;close();render();lowAlert(before);toast(L('Saved','सेव हुआ'),undo)};
    if(!isNew)$('#del').onclick=()=>{const undo=snapshot();S.entries=S.entries.filter(x=>x.id!==e.id);save();close();render();toast(L('Deleted','हटाया गया'),undo)};
  };
  editDraw=draw; draw();
}
let editDraw=review;

/* ---------- screens ---------- */
const PAGES=['welcome','home','book','money','stock'];
const fromHash=()=>PAGES.includes(location.hash.slice(1))?location.hash.slice(1):'welcome';
let tab=fromHash(), day=today(), q='';
function go(t){tab=t;q='';if(location.hash!=='#'+t)try{location.hash=t}catch(e){}render();scrollTo(0,0)}
addEventListener('hashchange',()=>{const t=fromHash();if(t!==tab){close();tab=t;q='';render()}});
const line=(e,no,showDate)=>{
  const goods=e.type==='stock'||e.type==='count';
  const title=goods?`${e.qty} ${e.item}`:e.type==='payment'?e.customer:linesText(e.lines)||e.customer||typeName(e.type);
  const sub=[showDate?nice(e.date):'',typeName(e.type),!goods&&e.type==='sale'&&e.lines.length?e.customer:'',...MODES.filter(m=>e[m]).map(m=>`${modeName(m)} ${rs(e[m])}`),credit(e)?`${L('Udhaar','उधार')} ${rs(credit(e))}`:'',e.expiry?`${L('expiry','एक्सपायरी')} ${e.expiry}`:'',e.source==='scan'?'📷':e.source==='voice'?'🎤':''].filter(Boolean).join(' · ');
  return `<button class="line" data-entry="${esc(e.id)}"><span class="no">${no}</span><span class="f">${esc(title)}<small>${esc(sub)}${e.note?`<br>✎ ${esc(e.note)}`:''}</small></span><span class="amt" style="color:var(${e.type==='payment'?'--g':goods?'--mute':'--ink'})">${e.total?rs(e.total):''}</span></button>`;
};
const shopArt=`<svg class="art" viewBox="0 0 320 170" role="img" aria-label="A small kirana shop with jars on the shelves">
<rect x="24" y="44" width="272" height="118" rx="6" fill="#f6e7c8" stroke="#6b4226" stroke-width="3"/>
<rect x="44" y="70" width="150" height="72" fill="#8a5a36"/>
<g fill="#c9a66b"><rect x="44" y="102" width="150" height="5"/><rect x="44" y="137" width="150" height="5"/></g>
<g stroke="#4a2c17" stroke-width="2"><g fill="#e8b04b"><rect x="54" y="78" width="22" height="24" rx="5"/><rect x="128" y="113" width="22" height="24" rx="5"/></g><g fill="#c4584a"><rect x="84" y="81" width="20" height="21" rx="5"/><rect x="66" y="113" width="24" height="24" rx="5"/></g><g fill="#7f9b5a"><rect x="112" y="76" width="22" height="26" rx="5"/><rect x="158" y="116" width="26" height="21" rx="5"/></g><g fill="#fbf5e6"><rect x="144" y="82" width="36" height="20" rx="8"/><rect x="98" y="118" width="22" height="19" rx="4"/></g></g>
<rect x="212" y="70" width="64" height="92" rx="30" fill="#4a2c17"/><circle cx="262" cy="120" r="4" fill="#e8b04b"/>
<path d="M14 46 L42 14 H278 L306 46 Z" fill="#a3432f"/>
<g fill="#a3432f"><path d="M14 46h42a21 14 0 0 1-42 0"/><path d="M98 46h42a21 14 0 0 1-42 0"/><path d="M182 46h42a21 14 0 0 1-42 0"/><path d="M266 46h40a20 14 0 0 1-40 0"/></g>
<g fill="#fbf5e6"><path d="M56 46h42a21 14 0 0 1-42 0"/><path d="M140 46h42a21 14 0 0 1-42 0"/><path d="M224 46h42a21 14 0 0 1-42 0"/></g>
<rect x="8" y="160" width="304" height="7" rx="3" fill="#6b4226"/></svg>`;
const greeting=()=>{const h=new Date().getHours();return h<12?L('Good morning','सुप्रभात'):h<17?L('Namaste','नमस्ते'):L('Good evening','शुभ संध्या')};
function welcome(){
  const pp=people().filter(c=>c.due>0), owed=pp.reduce((a,c)=>a+c.due,0), low=stock().filter(x=>x.qty<=x.low).length;
  const t=totals(S.entries.filter(e=>e.date===today()));
  const door=(attr,icon,title,sub)=>`<button class="door" ${attr}><span class="ico">${icon}</span><span class="f"><b>${title}</b><small>${sub}</small></span><span aria-hidden="true">›</span></button>`;
  return `<div class="welcome"><div class="langrow"><button data-act="lang">${S.lang==='hi'?'English':'हिंदी'}</button></div>
  <h1>Hisab Kitab</h1><p class="tagline">${L('A helping hand for your dukaan','आपकी दुकान का मददगार')}</p>${shopArt}
  <p class="hello">${greeting()} 🙏<br><span>${L('What would you like to do?','आप क्या करना चाहेंगे?')}</span></p>
  ${S.drafts.length?door('data-act="review"','📝',L('Finish checking','जाँच पूरी करें'),`${S.drafts.length} ${L('entries are waiting','एंट्री बाकी हैं')}`):''}
  <h2>✏️ ${L('Write something down','कुछ लिखना है')}</h2>
  ${door('data-start="scan"','📷',L('Scan my notebook','मेरी कॉपी स्कैन करें'),L('Take a photo of the page','पन्ने की फ़ोटो लें'))}
  ${door('data-start="speak"','🎤',L('Tell me','बोलकर बताएँ'),L('Just say what you sold','बस बोलिए क्या बेचा'))}
  ${door('data-start="write"','✍️',L('Write it','खुद लिखें'),L('One sale or payment','एक बिक्री या भुगतान'))}
  <h2>👀 ${L('See my shop','मेरी दुकान देखें')}</h2>
  ${door('data-tab="money"','💰',L('Who has to pay me?','किससे पैसे लेने हैं?'),pp.length?`${pp.length} ${pp.length===1?L('person','व्यक्ति'):L('people','लोग')} · ${rs(owed)}`:L('Nobody owes you','किसी पर बाकी नहीं'))}
  ${door('data-tab="stock"','📦',L('What is finishing?','क्या ख़त्म हो रहा है?'),low?`${low} ${L('items running low','सामान कम है')}`:L('Stock is fine','सामान ठीक है'))}
  ${door('data-act="hisaab"','🌙',L("Today's hisaab",'आज का हिसाब'),`${L('Sales today','आज की बिक्री')} ${rs(t.sales)}`)}
  ${door('data-tab="book"','📖',L('Open my logbook','मेरी लॉगबुक खोलें'),L('Every day, page by page','हर दिन, पन्ना-दर-पन्ना'))}
  <button class="p wide enter" data-tab="home">🏪 ${L('Open my shop','मेरी दुकान खोलें')}</button>
  <p class="m">${L('Nothing is saved until you say it is correct.','आपके "सही है" कहने तक कुछ सेव नहीं होता।')}</p></div>`;
}
const views={
welcome,
home(){
  const t=totals(S.entries.filter(e=>e.date===today())), pp=people(), st=stock();
  const owed=pp.reduce((a,c)=>a+Math.max(0,c.due),0);
  const todo=[
    ...st.filter(x=>x.qty>0&&x.days!==null&&x.days<=7).map(x=>`<div class="card">🕒 <b>${esc(x.name)}</b> <span class="tag ${x.days<=1?'red':'amb'}">${x.days<0?L('Expired','एक्सपायर हो गया'):x.days===0?L('Expires today','आज एक्सपायर'):x.days===1?L('Expires tomorrow','कल एक्सपायर'):L(`Expires in ${x.days} days`,`${x.days} दिन में एक्सपायर`)}</span></div>`),
    ...st.filter(x=>x.qty<=x.low).map(x=>`<div class="card">📦 <b>${esc(x.name)}</b> <span class="tag ${x.qty<=0?'red':'amb'}">${x.qty<=0?L('Finished','ख़त्म'):L(`Only ${x.qty} left`,`सिर्फ़ ${x.qty} बचे`)}</span></div>`),
    ...pp.filter(c=>c.due>0&&c.age>=14).map(c=>`<button class="card wide" data-person="${esc(c.k)}" style="text-align:left">💰 <b>${esc(c.name)}</b> <span class="tag red">${rs(c.due)} · ${c.age} ${L('days','दिन')}</span></button>`)];
  return `${S.demo?`<div class="card amb">${L('This is sample data to try out.','यह नमूना डेटा है।')} <button data-act="fresh">${L('Start my logbook','मेरी लॉगबुक शुरू करें')}</button></div>`:''}
  <h2>${L('Add to logbook','लॉगबुक में जोड़ें')}</h2>
  <div class="three"><button class="p" data-act="scan"><span>📷</span>${L('Scan page','पन्ना स्कैन')}</button><button class="p" data-act="speak"><span>🎤</span>${L('Speak','बोलें')}</button><button class="p" data-act="write"><span>✍️</span>${L('Write','लिखें')}</button></div>
  ${S.drafts.length?`<button class="wide amb" data-act="review">📝 ${S.drafts.length} ${L('entries waiting to be checked','एंट्री जाँच के लिए बाकी')}</button>`:''}
  ${S.queue.map(p=>`<div class="card row"><img src="${esc(p.data)}" alt="" style="width:54px;height:54px;object-fit:cover;border-radius:8px"><div class="f">${L('Photo not read yet','फ़ोटो अभी पढ़ी नहीं गई')}<div class="m">${esc(p.date)}</div></div><button data-read="${esc(p.id)}">${L('Read','पढ़ें')}</button><button data-unphoto="${esc(p.id)}" aria-label="${L('Delete photo','फ़ोटो हटाएँ')}">🗑</button></div>`).join('')}
  <button class="wide night" data-act="hisaab">🌙 ${L("Today's hisaab",'आज का हिसाब')}</button>
  <h2>${L('Today','आज')}</h2>
  <div class="two"><div class="card"><div class="m">${L('Sales','बिक्री')}</div><div class="big">${rs(t.sales)}</div></div><div class="card"><div class="m">${L('People owe you','लोगों से लेना है')}</div><div class="big">${rs(owed)}</div></div></div>
  <div class="m">${L('Money received','पैसे मिले')}: ${MODES.map(m=>`${modeName(m)} ${rs(t[m])}`).join(' · ')}</div>
  <h2>${L('Needs attention','ध्यान दें')} (${todo.length})</h2>${todo.join('')||`<div class="card grn">✅ ${L('All good!','सब ठीक है!')}</div>`}`;
},
book(){
  const days=[...new Set(S.entries.map(e=>e.date))].sort();
  return `<input id="search" style="margin-bottom:10px" placeholder="🔍 ${L('Search name, item, note or date','नाम, सामान, नोट या तारीख खोजें')}" value="${esc(q)}">
  ${q?'':`<div class="pager"><button data-go="-1" ${days.some(d=>d<day)?'':'disabled'} aria-label="${L('Older page','पिछला पन्ना')}">◀</button><input id="day" type="date" value="${day}" aria-label="${L('Date','तारीख')}"><button data-go="1" ${days.some(d=>d>day)?'':'disabled'} aria-label="${L('Newer page','अगला पन्ना')}">▶</button></div>`}
  <div id="pg">${page()}</div>`;
},
money(){
  const pp=people().sort((a,b)=>b.due-a.due);
  return `<h2>${L('Udhaar accounts','उधार खाते')}</h2>${pp.map(c=>`<button class="card wide row" data-person="${esc(c.k)}" style="text-align:left"><span class="f">${esc(c.name)}</span>${c.due>0?`<span class="tag ${c.age>=14?'red':'amb'}">${rs(c.due)} · ${c.age} ${L('days','दिन')}</span>`:c.due<0?`<span class="tag grn">${L('Advance','एडवांस')} ${rs(-c.due)}</span>`:`<span class="tag grn">${L('Clear','चुकता')}</span>`}</button>`).join('')||`<div class="card">${L('No accounts yet','अभी कोई खाता नहीं')}</div>`}`;
},
stock(){
  const st=stock().sort((a,b)=>a.name.localeCompare(b.name));
  return `<h2>${L('Stock','सामान')}</h2><button class="p wide" data-act="addstock">＋ ${L('Add stock','माल जोड़ें')}</button><p></p>${st.map(x=>`<div class="card row"><div class="f"><b>${esc(x.name)}</b><div class="m">${Math.max(0,x.qty)} ${L('left','बचे')}${x.exp&&x.qty>0?` · ${L('expiry','एक्सपायरी')} ${x.exp}`:''}</div></div><label for="low-${esc(x.k)}">${L('Warn at','चेतावनी')}</label><input id="low-${esc(x.k)}" data-low="${esc(x.k)}" type="number" min="0" value="${x.low}" style="width:70px"></div>`).join('')||`<div class="card">${L('No stock logged yet','अभी कोई माल दर्ज नहीं')}</div>`}`;
}};
function page(){
  const found=q?sorted().reverse().filter(e=>[e.date,nice(e.date),typeName(e.type),e.customer,e.item,linesText(e.lines),e.note].join(' ').toLowerCase().includes(q.toLowerCase())):sorted().filter(e=>e.date===day);
  const t=totals(found);
  return `<div class="book"><div class="page"><div class="head"><span>${q?L('Search results','खोज के नतीजे'):esc(nice(day))}</span><span>${found.length}</span></div>
  ${found.map((e,i)=>line(e,i+1,!!q)).join('')||`<div class="line"><span class="no"></span><span class="f m">${L('Nothing written on this page','इस पन्ने पर कुछ नहीं लिखा')}</span></div>`}
  ${'<div class="blank"></div>'.repeat(Math.max(0,6-found.length))}
  <div class="foot">${L('Sales','बिक्री')} ${rs(t.sales)}<div class="m">${MODES.map(m=>`${modeName(m)} ${rs(t[m])}`).join(' · ')} · ${L('Udhaar','उधार')} ${rs(t.udhaar)}</div></div></div></div>`;
}
function render(){
  const front=tab==='welcome';
  $('#nav').style.display=front?'none':'';
  document.body.classList.toggle('front',front);
  $('#app').innerHTML=(front?'':`<header><button class="brand" data-tab="welcome" aria-label="${L('Welcome page','स्वागत पन्ना')}">📒 Hisab Kitab</button><div class="row"><button data-act="lang">${S.lang==='hi'?'English':'हिंदी'}</button><button data-act="settings" aria-label="${L('Settings','सेटिंग')}">⚙️</button></div></header>`)+views[tab]();
  $('#nav').innerHTML=[['home','🏠',L('Home','होम')],['book','📖',L('Logbook','लॉगबुक')],['money','💰',L('Udhaar','उधार')],['stock','📦',L('Stock','सामान')]].map(([k,i,t])=>`<button class="${tab===k?'on':''}" data-tab="${k}"><span>${i}</span>${t}</button>`).join('');
}

/* ---------- pop-ups ---------- */
function sheet(html){$('#sb').innerHTML=html+`<button class="wide" data-act="close">${L('Close','बंद करें')}</button>`;$('#sheet').style.display='flex'}
function close(){$('#sheet').style.display='none';$('#sb').innerHTML='';busy?.abort();busy=null;if(rec){rec==='d'?dict.stop():rec.stop();rec=null}}
function toast(msg,undo){
  const t=$('#toast'),b=t.querySelector('button');t.querySelector('span').textContent=msg;t.style.display='flex';
  b.hidden=!undo;b.textContent=L('Undo','वापस');b.onclick=()=>{undo();t.style.display='none';save();render()};
  clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',6000);
}
const snapshot=()=>{const b=JSON.stringify(S);return()=>{S=JSON.parse(b)}};
function personSheet(k){
  const c=people().find(p=>p.k===k); if(!c)return;
  const ph=(S.phones[k]||'').replace(/\D/g,'');
  const msg=L(`Namaste ${c.name} ji, a gentle reminder: ${rs(c.due)} is pending at ${S.shop}. Thank you!`,`नमस्ते ${c.name} जी, ${S.shop} पर आपके ${rs(c.due)} बाकी हैं। धन्यवाद!`);
  sheet(`<h2>${esc(c.name)}</h2><div class="big">${c.due>0?rs(c.due):L('Clear','चुकता')}</div>
  <button class="p wide" id="got">＋ ${L('Money received','पैसे मिले')}</button>
  <label for="ph">${L('Phone number','फ़ोन नंबर')}</label><input id="ph" type="tel" value="${esc(S.phones[k]||'')}">
  ${c.due>0?`<a class="btn" id="wa" target="_blank" rel="noopener" href="https://wa.me/${ph.length===10?'91'+ph:ph}?text=${encodeURIComponent(msg)}">💬 ${L('Send WhatsApp reminder','WhatsApp याद दिलाएँ')}</a>`:''}
  <h2>${L('History','हिसाब')}</h2><div class="book"><div class="page">${[...c.log].reverse().map((e,i)=>line(e,i+1,true)).join('')}</div></div>`);
  $('#ph').onchange=e=>{S.phones[k]=e.target.value.trim();save();personSheet(k)};
  $('#got').onclick=()=>editSheet({...draft({type:'payment',customer:c.name,date:today()}),created:0},true);
}
function csv(){
  const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  return '\ufeff'+[['Date','Kind','Customer','Items','Quantity','Total','Cash','UPI','Card','Udhaar','Expiry','Note','Added by'],...sorted().map(e=>[e.date,e.type,e.customer,e.item||linesText(e.lines),e.item?e.qty:'',e.total,e.cash,e.upi,e.card,credit(e),e.expiry,e.note,e.source])].map(r=>r.map(cell).join(',')).join('\n');
}
async function give(filename,data){
  try{
    if(dl)await dl.save({filename,data});
    else if(!window.claude){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
    else{await navigator.clipboard.writeText(data);toast(L('Copied. Paste it in WhatsApp to keep it.','कॉपी हुआ। WhatsApp में पेस्ट करें।'))}
  }catch(e){toast(L('Not saved','सेव नहीं हुआ'))}
}
function settings(){
  sheet(`<h2>⚙️ ${L('Settings','सेटिंग')}</h2><label for="shop">${L('Shop name (used in reminders)','दुकान का नाम')}</label><input id="shop" value="${esc(S.shop)}">
  <h2>${L('Keep a copy','कॉपी रखें')}</h2><button class="wide" id="bk">💾 ${L('Save backup','बैकअप सेव करें')}</button><button class="wide" id="xl">📊 ${L('Logbook as a spreadsheet (CSV)','लॉगबुक की शीट (CSV)')}</button>
  <label for="rf">${L('Restore from a backup file','बैकअप फ़ाइल से वापस लाएँ')}</label><input id="rf" type="file" accept=".json,application/json">`);
  if(serverAI){$('#sb h2').insertAdjacentHTML('afterend',`<label for="pin">${L('Shop PIN for scanning','स्कैन के लिए दुकान का PIN')}</label><input id="pin" type="password" autocomplete="off" value="${esc(getPin())}">`);$('#pin').onchange=e=>{try{localStorage.setItem(PIN,e.target.value.trim())}catch(_){}}}
  $('#shop').onchange=e=>{S.shop=e.target.value.trim()||'My Shop';save()};
  $('#bk').onclick=()=>give(`hisab-kitab-backup-${today()}.json`,JSON.stringify(S));
  $('#xl').onclick=()=>give(`logbook-${today()}.csv`,csv());
  $('#rf').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());if(!Array.isArray(d.entries)||!d.entries.every(x=>okDate(x.date)&&Array.isArray(x.lines)))throw 0;const undo=snapshot();S={...blank(),...d};if(!save()){undo();return}close();render();toast(L('Restored','वापस आ गया'),undo)}catch(_){toast(L('That is not a backup','यह बैकअप नहीं है'))}};
}

/* ---------- events ---------- */
document.addEventListener('click',ev=>{
  if(ev.target.id==='sheet'){close();return}
  const t=ev.target.closest('[data-tab],[data-start],[data-act],[data-entry],[data-person],[data-go],[data-all],[data-split],[data-ans],[data-ok],[data-change],[data-drop],[data-read],[data-unphoto]'); if(!t)return;
  const d=t.dataset;
  if(d.tab)go(d.tab);
  else if(d.start){go('home');if(d.start==='scan')$('#photo').click();else if(d.start==='speak')speak();else editSheet({...draft({date:today()}),created:0},true)}
  else if(d.entry)editSheet(S.entries.find(e=>e.id===d.entry),false);
  else if(d.person!==undefined)personSheet(d.person);
  else if(d.go){const days=[...new Set(S.entries.map(e=>e.date))].sort();day=(d.go>0?days.find(x=>x>day):days.reverse().find(x=>x<day))||day;render()}
  else if(d.all){const x=editing[d.i];const amt=num(x.total)||num(x.cash)+num(x.upi)+num(x.card);MODES.forEach(m=>x[m]=m===d.all?amt||'':'');x.total=amt||'';x.credit=d.all==='udhaar';x.split=false;if(!amt){toast(L('Enter the total first','पहले कुल रकम डालें'));return}save();const top=$('#sb').scrollTop;editDraw();$('#sb').scrollTop=top}
  else if(d.split!==undefined){const x=editing[d.split];x.split=true;if(editDraw===review){changeDraft(x)}else editDraw()}
  else if(d.ans){const x=editing[d.i],v=$('#ans'+d.i).value.trim();if(!v)return;x[d.ans]=d.ans==='qty'||d.ans==='total'?num(v)||(d.ans==='qty'&&x.type==='count'?0:''):v;save();review()}
  else if(d.ok!==undefined){const x=S.drafts[d.ok];if(x&&!problem(x))commit([x])}
  else if(d.change!==undefined)changeDraft(S.drafts[d.change]);
  else if(d.act==='hisaab')hisaab();
  else if(d.drop){const undo=snapshot();S.drafts.splice(+d.drop,1);save();render();review();toast(L('Removed','हटाया'),()=>{undo();save();review()})}
  else if(d.read)scanQueued(d.read);
  else if(d.unphoto){const undo=snapshot();S.queue=S.queue.filter(p=>p.id!==d.unphoto);save();render();toast(L('Photo deleted','फ़ोटो हटाई'),undo)}
  else if(d.act==='close')close();
  else if(d.act==='scan')$('#photo').click();
  else if(d.act==='speak')speak();
  else if(d.act==='write')editSheet({...draft({date:today()}),created:0},true);
  else if(d.act==='addstock')editSheet({...draft({type:'stock',date:today()}),created:0},true);
  else if(d.act==='review')review();
  else if(d.act==='lang'){S.lang=S.lang==='hi'?'en':'hi';save();render()}
  else if(d.act==='settings')settings();
  else if(d.act==='fresh'){sheet(`<h2>${L('Remove all sample data?','सारा नमूना डेटा हटाएँ?')}</h2><button class="p wide" id="ok">${L('Yes, start empty','हाँ, खाली शुरू करें')}</button>`);$('#ok').onclick=()=>{const undo=snapshot();const keep=S.entries.filter(e=>!S.sampleIds?.includes(e.id));S={...blank(),lang:S.lang,shop:S.shop,drafts:S.drafts,queue:S.queue,entries:keep};save();close();render();toast(L('Your logbook is ready','आपकी लॉगबुक तैयार है'),undo)}}
});
document.addEventListener('input',ev=>{
  const el=ev.target;
  if(el.id==='search'){q=el.value;const p=el.selectionStart;render();const s=$('#search');s.focus();s.setSelectionRange(p,p);return}
  if(el.dataset.k&&editing){
    const d=editing[el.dataset.i];d[el.dataset.k]=el.value;
    if(MODES.includes(el.dataset.k)&&d.type==='payment')d.total=num(d.cash)+num(d.upi)+num(d.card)||'',$('#total'+el.dataset.i).value=d.total;
    if(S.drafts.includes(d))save();
    refresh();
  }
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.dataset.k==='type'){const top=$('#sb').scrollTop;editDraw();$('#sb').scrollTop=top}
  else if(el.id==='day'&&okDate(el.value)){day=el.value;render()}
  else if(el.dataset.low!==undefined){S.lows[el.dataset.low]=num(el.value);save()}
});
if(S.demo&&!S.sampleIds)S.sampleIds=S.entries.map(e=>e.id);
render();
if('serviceWorker'in navigator&&!window.claude&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
