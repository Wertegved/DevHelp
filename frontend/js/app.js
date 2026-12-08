(async function(){
const $=s=>document.querySelector(s);
let me;try{me=await api('GET','/me')}catch(e){return}
const role=me.role,isC=role==='customer';
const NAV=['home','chat','contact','history','profile'],LB={home:'Home',chat:'Chat',contact:'Contact Us',history:'History',profile:'Profile'},NI={home:'home',chat:'chat',contact:'mail',history:'clock',profile:'user'};
const ST={clarifying:'Awaiting clarification',ready:'Ready for development',ongoing:'Ongoing',delivered:'Delivered, awaiting payment',finished:'Finished',cancelled:'Cancelled'};
const TG={clarifying:'t-warn',ready:'t-pri',ongoing:'t-pri',delivered:'t-warn',finished:'t-ok',cancelled:'t-bad'};
let page=NAV.includes(location.hash.slice(1))?location.hash.slice(1):'home',cat='',sort='rating',devs=null,projs=[],hist=[],msgs={},reports=null,curPid=null,draft='',ctab='feedback',hf='all',anaOpen=false,busy=false,loading=false,polling=false;
const money=n=>'$'+Number(n||0).toLocaleString(),fmt=t=>t?new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const live=p=>p&&!['finished','cancelled'].includes(p.status),other=p=>p.other||{name:'Unknown'},rate=r=>r?Number(r).toFixed(1):'New';
const P=id=>projs.find(p=>p.id===id)||hist.find(p=>p.id===id);
const setP=p=>{[projs,hist].forEach(l=>{const i=l.findIndex(x=>x.id===p.id);if(i>-1)l[i]=p});if(!projs.some(x=>x.id===p.id))projs.push(p)};
const cur=()=>{if(!projs.find(p=>p.id===curPid))curPid=(projs.find(live)||projs[0]||{}).id||null;return P(curPid)};
const badge=s=>`<span class="tag ${TG[s]}">${ST[s]}</span>`,empty=t=>`<div class="empty">${t}</div>`;
function toast(t,bad){const e=$('#toast');e.textContent=t;e.hidden=false;e.style.background=bad?'var(--bad)':'';e.style.color=bad?'#fff':'';clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3400)}

/* ---------- data ---------- */
async function loadMsgs(pid,full){const have=msgs[pid]||[];const q=!full&&have.length?'?since='+encodeURIComponent(have[have.length-1].ts)+'&limit=500':'?limit=500';const n=await api('GET','/projects/'+pid+'/messages'+q);
 if(full||!have.length)msgs[pid]=n;else{const ids=new Set(have.map(m=>m.id));msgs[pid]=have.concat(n.filter(m=>!ids.has(m.id)))}}
async function load(){loading=true;render();try{
 if(page==='home'){projs=await api('GET','/projects');if(isC&&cat)devs=await api('GET','/developers?category='+cat+'&sort='+sort)}
 if(page==='chat'){projs=await api('GET','/projects');const p=cur();if(p)await loadMsgs(p.id,true)}
 if(page==='history')hist=await api('GET','/projects?history=true&group='+hf);
 if(page==='contact'){[reports,projs]=await Promise.all([api('GET','/reports'),api('GET','/projects')])}
 }catch(e){toast(e.message,1)}loading=false;render()}
async function run(fn,ok){try{await fn();if(ok)toast(ok)}catch(e){toast(e.message,1);if(curPid)try{setP(await api('GET','/projects/'+curPid))}catch(_){}}render()}
const mut=async(pid,path,body,method)=>{const p=await api(method||'POST','/projects/'+pid+path,body);setP(p);await loadMsgs(pid);return p};

/* ---------- pages ---------- */
const PAGES={
home(){let h='';
 if(isC){h=`<div class="ph"><h1>Who do you want to build with?</h1><p class="muted">Pick a type, compare developers by rating, price and availability, then start a chat.</p></div>
 <div class="cats">${[['web','Web Developer','Websites, web apps and landing pages','browser'],['app','App Developer','Android, iOS and cross-platform apps','phone']].map(a=>`<button class="cat ${cat===a[0]?'on':''}" data-act="cat" data-v="${a[0]}"><span class="ci">${I(a[3])}</span><b>${a[1]}</b><span class="muted">${a[2]}</span></button>`).join('')}</div>`;
  if(cat){h+=`<div class="row sp"><h2 style="margin:0">${cat==='web'?'Web':'App'} developers</h2><label class="sel">Sort by<select id="sort"><option value="rating" ${sort==='rating'?'selected':''}>Top rated</option><option value="price" ${sort==='price'?'selected':''}>Lowest price</option><option value="avail" ${sort==='avail'?'selected':''}>Available first</option></select></label></div><div style="height:.8rem"></div>`+(devs===null?empty('Loading developers…'):devs.length?`<div class="grid">${devs.map(devCard).join('')}</div>`:empty('No developers in this category yet.'))}
  else h+=empty('Choose a developer type to see who is available.');
  const m=projs.filter(live);h+=`<h2>Your active projects</h2>`+(m.length?`<div class="grid">${m.map(projCard).join('')}</div>`:empty('No active projects yet. Start a chat with a developer above.'))}
 else{const m=projs.filter(live),g=k=>m.filter(p=>p.status===k).length;
  h=`<div class="ph"><h1>Your projects</h1><p class="muted">See what is waiting for clarification, ready, in progress or done.</p></div><div class="stat"><div><b>${g('clarifying')}</b><span class="muted">Awaiting clarification</span></div><div><b>${g('ready')}</b><span class="muted">Ready for development</span></div><div><b>${g('ongoing')+g('delivered')}</b><span class="muted">Ongoing</span></div><div><b>${projs.filter(p=>p.status==='finished').length}</b><span class="muted">Completed</span></div></div>`+(m.length?`<div class="grid">${m.map(projCard).join('')}</div>`:empty('No customers have started a project with you yet.'))}
 return h},
chat(){if(!projs.length)return empty(`<h2>No conversations yet</h2><p>${isC?'Choose a developer on Home to start a chat.':'Conversations appear when a customer contacts you.'}</p>`);
 const p=cur(),ms=msgs[p.id]||[],o=other(p),can=live(p);
 return `<div class="chatwrap ${!isC&&anaOpen?'wp':''}"><aside class="convs" aria-label="Conversations">${projs.map(x=>`<button class="conv ${x.id===p.id?'on':''}" data-act="conv" data-v="${x.id}">${av(other(x).name,38)}<div><b>${esc(other(x).name)}</b><small class="muted">${esc(x.name)}</small></div></button>`).join('')}</aside>
 <section class="thread"><div class="thead"><div class="row">${av(o.name,38,o.picture)}<b class="grow">${esc(o.name)}</b>${badge(p.status)}${isC?'':`<button data-act="ana" class="${anaOpen?'':'pri'}">${I('spark')}${anaOpen?'Hide analyzer':'AI analyzer'}</button>`}</div>
 <details><summary>Project details and payment</summary>${details(p)}${pay(p)}</details></div>
 <div class="msgs" id="msgs">${ms.length?ms.map(msgHtml).join(''):empty('No messages yet. Say hello and describe your project.')}</div>
 ${can?`<div class="comp">${isC?`<input type="file" id="file" accept=".md,.pdf" hidden><button class="ib" data-act="attach" aria-label="Attach a .md or .pdf file" title="Attach .md or .pdf">${I('clip')}</button><button class="ib" data-act="draw" aria-label="Draw a sketch" title="Draw">${I('pen')}</button>`:''}<textarea id="msgIn" rows="1" placeholder="Write a message" aria-label="Message">${esc(draft)}</textarea><button class="ib pri" data-act="send" aria-label="Send">${I('send')}</button></div>`:'<p class="muted" style="padding:.8rem 1rem">This conversation is closed.</p>'}</section>
 ${!isC?`<aside class="panel ${anaOpen?'open':''}" ${anaOpen?'':'hidden'}>${analyzer(p)}</aside>`:''}</div>`},
contact(){const mineR=reports||[];
 const issues=isC?['Developer received payment but did not deliver','Developer is not responding','Delivered project does not match requirements','Payment problem','Other platform issue']:['Payment dispute','Customer not responding','Incomplete or misleading project information','Disagreement about requirements','Problem with delivery','Other platform issue'];
 return `<div class="ph"><h1>Contact us</h1><p class="muted">Tell us how DevHelp is working for you, or report something that went wrong.</p></div><div class="tabs"><button class="${ctab==='feedback'?'on':''}" data-act="ctab" data-v="feedback">Share feedback</button><button class="${ctab==='issue'?'on':''}" data-act="ctab" data-v="issue">Report an issue</button></div>
 <form class="card" data-form="${ctab}" novalidate style="max-width:660px">${ctab==='feedback'?`<h2>Share feedback</h2><label for="f1">Topic</label><select id="f1"><option>My experience</option><option>Suggested improvement</option><option>General feedback</option>${isC?'':'<option>Difficulty I ran into</option>'}</select><label for="f2">Your message</label><textarea id="f2" rows="5"></textarea><input type="hidden" id="f3">`
 :`<h2>Report an issue</h2><label for="f1">Issue type</label><select id="f1">${issues.map(i=>`<option>${esc(i)}</option>`).join('')}</select><label for="f3">Related project</label><select id="f3"><option value="">None</option>${projs.map(p=>`<option value="${p.id}">${esc(p.name)} (${esc(other(p).name)})</option>`).join('')}</select><label for="f2">What happened?</label><textarea id="f2" rows="5"></textarea>`}
 <p class="err" id="ferr" role="alert"></p><button class="pri">${ctab==='feedback'?'Send feedback':'Submit report'}</button></form>
 <h2>Your submissions</h2>${mineR.length?mineR.map(r=>`<div class="card rep"><div class="row"><span class="tag ${r.kind==='issue'?'t-warn':'t-pri'}">${r.kind==='issue'?'Issue':'Feedback'}</span><b>${esc(r.topic)}</b><small class="muted">${fmt(r.ts)}</small></div><p>${esc(r.text)}</p>${r.extra?`<small class="muted">Project: ${esc(r.extra)}</small>`:''}</div>`).join(''):empty('Nothing submitted yet.')}`},
history(){const l=hist;
 return `<div class="row sp ph"><h1>History</h1><button class="dng" data-act="clearhist">${I('trash')}Clear history</button></div><div class="tabs">${['all','ongoing','completed','cancelled'].map(k=>`<button class="${hf===k?'on':''}" data-act="hf" data-v="${k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div>`+
 (l.length?`<div class="grid">${l.map(p=>{const o=other(p);return `<article class="card"><div class="row sp"><h3>${esc(p.name)}</h3>${badge(p.status)}</div><p class="muted">${esc(p.desc||'No description')}</p><p style="margin-top:.7rem">${isC?'Developer':'Customer'}: <b>${esc(o.name)}</b>${isC||!o.email?'':` <small class="muted">${esc(o.email)}</small>`}</p><p>Agreed amount: <b>${money(p.amount)}</b></p><p>Advance: ${p.advancePaid?'<b class="ok">Paid</b>':'Pending'} · Remaining: ${p.remainingPaid?'<b class="ok">Paid</b>':'Pending'}</p>${p.completedAt?`<p>Completed: ${fmt(p.completedAt)}</p>`:''}
 <div class="row rate" style="margin-top:.8rem"><button data-act="open" data-v="${p.id}">Open conversation</button>${isC&&p.status==='finished'?(p.rated?`<span class="tag t-ok">You rated ${p.rated}/5</span>`:`<span class="muted">Rate:</span>${[1,2,3,4,5].map(n=>`<button data-act="rate" data-v="${p.id}" data-n="${n}" aria-label="${n} stars">${n}${I('star')}</button>`).join('')}`):''}</div></article>`}).join('')}</div>`:empty('No projects to show here.'))},
profile(){const u=me;return `<div class="ph row">${av(u.name,64,u.picture)}<div><h1>${esc(u.name)}</h1><p class="muted">${isC?'Customer':(u.category==='web'?'Web Developer':'App Developer')}</p></div></div>
 <form class="card" data-form="profile" novalidate style="max-width:580px"><label for="p1">Name</label><input id="p1" value="${esc(u.name)}"><label for="p2">Email</label><input id="p2" type="email" value="${esc(u.email)}" readonly><p class="muted" style="font-size:.85rem">Your email comes from your Google account and can't be changed here.</p><label for="p3">Phone</label><input id="p3" value="${esc(u.phone)}">
 ${isC?`<label for="p4">Company</label><input id="p4" value="${esc(u.company)}">`:`<label for="p4">About you</label><textarea id="p4" rows="3">${esc(u.bio)}</textarea><label for="p5">Average project-building charge ($)</label><input id="p5" type="number" min="1" value="${u.rate}"><label class="chk" style="margin-top:1rem"><input type="checkbox" id="p6" ${u.available?'checked':''}> Available for new projects</label><p class="muted" style="margin-top:.8rem">Rating: <b>${rate(u.rating)}</b> (${u.ratingCount} reviews). Customers see your charge on their Home page.</p>`}
 <p class="err" id="ferr" role="alert"></p><button class="pri">Save changes</button></form>`}};

function devCard(d){return `<article class="card dev"><div class="dh">${av(d.name,52)}<div><h3>${esc(d.name)}</h3><div class="rt">${I('star')}${rate(d.rating)}<span class="muted" style="font-weight:400">${d.ratingCount?`(${d.ratingCount} reviews)`:''}</span></div></div></div><p class="muted">${esc(d.bio)}</p><div class="price"><b>${money(d.rate)}</b><span class="muted">average project cost</span></div><div class="row sp"><span class="tag ${d.available?'t-ok':'t-bad'}">${d.available?'Available':'Unavailable'}</span><button class="pri" data-act="start" data-v="${d.id}" ${d.available?'':'disabled'}>Chat with ${esc(d.name.split(' ')[0])}</button></div></article>`}
function projCard(p){const o=other(p);return `<article class="card dev"><div class="dh">${av(o.name,44,o.picture)}<div class="grow"><h3>${esc(p.name)}</h3><span class="muted">${isC?'with':'for'} ${esc(o.name)}</span></div></div>${badge(p.status)}<p class="muted">Amount ${money(p.amount)} · Advance ${p.advancePaid?'paid':'pending'} · Remaining ${p.remainingPaid?'paid':'pending'}</p><button data-act="open" data-v="${p.id}">Open chat</button></article>`}
function details(p){return isC?`<label for="pn">Project name</label><input id="pn" value="${esc(p.name)}" data-chg="name"><label for="pd">Short description</label><textarea id="pd" rows="2" data-chg="desc">${esc(p.desc)}</textarea>`:`<p style="margin-top:.6rem"><b>${esc(p.name)}</b></p><p class="muted">${esc(p.desc||'No description')}</p><p>Customer: ${esc(other(p).name)}${other(p).email?` (${esc(other(p).email)})`:''}</p>`}
function stepper(p){const S=[['Advance 50%',p.advancePaid,money(p.amount/2)],['Deliverable',!!p.deliverable,p.deliverable?'Submitted':'Not yet'],['Remaining 50%',p.remainingPaid,money(p.amount/2)],['Confirmed',p.status==='finished',`Customer ${p.confirmC?'✓':'–'} · Developer ${p.confirmD?'✓':'–'}`]];const c=p.status==='cancelled'?-2:S.findIndex(s=>!s[1]);
 return `<ol class="stp">${S.map((s,i)=>`<li class="${s[1]?'done':i===c?'cur':''}"><span class="nd">${s[1]?I('check'):''}</span><b>${s[0]}</b><small>${esc(s[2])}</small></li>`).join('')}</ol>`}
function pay(p){const h=p.amount/2,a=[],b=(act,t,c)=>`<button class="${c===undefined?'pri':c}" data-act="${act}" data-v="${p.id}">${t}</button>`;
 if(isC){if(p.status==='ready'&&!p.advancePaid)a.push(b('advance',`Pay 50% advance (${money(h)})`));if(p.status==='delivered'&&!p.remainingPaid)a.push(b('payrest',`Pay remaining 50% (${money(h)})`));if(p.remainingPaid&&!p.confirmC)a.push(b('confirm','Confirm payment completed'))}
 else{if(p.status==='clarifying')a.push(b('ready','Mark requirements ready'));
  if(['clarifying','ready'].includes(p.status))a.push(`<input id="amt" type="number" min="1" value="${p.amount}" style="width:130px" aria-label="Agreed amount">`+b('amount','Set amount',''));
  if(p.status==='ongoing')a.push(`<textarea id="deliv" rows="2" placeholder="Deliverable notes or link"></textarea>`+b('deliver','Submit deliverable'));
  if(p.remainingPaid&&!p.confirmD)a.push(b('confirm','Confirm payment received'))}
 if(live(p))a.push(b('cancel','Cancel project','dng'));
 return `<h3 style="margin-top:1rem">Payment <span class="muted" style="font:400 .85rem var(--body)">simulated, no real money moves</span></h3>${stepper(p)}${p.deliverable?`<p><b>Deliverable:</b> ${esc(p.deliverable)}</p>`:''}<div class="row" style="margin-top:.6rem">${a.join('')}</div>`}
function msgHtml(m){if(m.from==='system')return `<div class="m sys">${esc(m.text)}</div>`;const me2=m.from===role,t=m.att;let a='';
 if(t)a=t.kind==='draw'?`<a href="${esc(t.url)}" target="_blank" rel="noopener"><img src="${esc(t.url)}" alt="Customer drawing" loading="lazy"></a>${t.blank?'<small>This drawing was blank.</small>':''}`:`<a class="fc" href="${esc(t.url)}" target="_blank" rel="noopener">${I('file')}${esc(t.name)}</a>`;
 return `<div class="m ${me2?'me':''}">${esc(m.text)}${a}<small>${fmt(m.ts)}</small></div>`}
function analyzer(p){const A=p.analysis,d=A&&A.data,n=(msgs[p.id]||[]).filter(m=>m.from!=='system').length;
 const L=(t,cls,arr,f)=>arr.length?`<h3>${t} (${arr.length})</h3><ul class="cl ${cls}">${arr.map(x=>`<li>${f(x)}</li>`).join('')}</ul>`:'';
 return `<div class="row sp"><h2 style="margin:0">AI requirement analyzer</h2><button class="ib ghost" data-act="ana" aria-label="Close analyzer">${I('x')}</button></div><p class="muted" style="margin:.5rem 0 1rem">Reads only this customer's conversation, including attachments and drawings. A scanned PDF without a text layer cannot be read. Missing details are flagged, never guessed.</p>
 <button class="pri" data-act="runana" ${busy?'disabled':''}>${I('spark')}${busy?'Analysing…':d?'Run analysis again':'Analyse conversation'}</button>${A&&n>A.n?`<p class="warn" style="margin-top:.6rem">${n-A.n} new message(s) since the last analysis.</p>`:''}
 ${d?`${d.summary?`<p style="margin-top:1rem">${esc(d.summary)}</p>`:''}${d.complete?`<div class="done-box"><b class="ok">Requirements appear sufficiently complete.</b><p>Development can begin once the advance is paid. Some details may still change.</p>${p.status==='clarifying'?`<button class="pri" style="margin-top:.5rem" data-act="ready" data-v="${p.id}">Mark requirements ready</button>`:''}</div>`:''}
 ${L('Confirmed','ok',d.confirmed,esc)}${L('Vague','warn',d.vague,x=>`<b>${esc(x.item)}</b>: ${esc(x.issue)}`)}${L('Missing','bad',d.missing,esc)}${L('Potential conflicts','conf',d.conflicts,esc)}
 ${d.questions.length?`<h3>Questions to ask</h3><ul class="cl q">${d.questions.map((q,i)=>`<li>${esc(q.question)}<br><small class="muted">${esc(q.about)}</small><br><button data-act="useq" data-v="${i}">Use in message</button></li>`).join('')}</ul>`:''}
 ${p.brief?`<h3>Consolidated requirements</h3><pre class="brief">${esc(p.brief)}</pre><button data-act="copybrief">${I('copy')}Copy</button>`:''}`:`<div style="margin-top:1rem">${empty('Run the analysis to see what is decided, vague or missing.')}</div>`}`}

/* ---------- render ---------- */
function render(){const a=document.activeElement,keep=a&&a.id==='msgIn'?[a.selectionStart,a.selectionEnd]:null,old=$('#msgs'),stick=!old||old.scrollHeight-old.scrollTop-old.clientHeight<80,top=old?old.scrollTop:0,dark=document.documentElement.dataset.theme==='dark';
 const nav=(k,c)=>`<button class="${c} ${k===page?'on':''}" data-act="nav" data-v="${k}">${I(NI[k])}${LB[k]}</button>`;
 $('#app').innerHTML=`<div class="shell"><aside class="side">${LOGO}${NAV.map(k=>nav(k,'nb')).join('')}<span class="grow"></span><div class="me">${av(me.name,38,me.picture)}<div><b>${esc(me.name)}</b><br><small>${isC?'Customer':'Developer'}</small></div></div></aside>
 <div class="content"><header class="top"><b>${LB[page]}</b><span class="row"><button class="ib" data-act="theme" aria-label="Toggle theme">${I(dark?'sun':'moon')}</button><button class="ib" data-act="logout" aria-label="Sign out" title="Sign out">${I('out')}</button></span></header><main class="${loading?'busy':''}">${PAGES[page]()}</main></div>
 <nav class="bnav" aria-label="Main">${NAV.map(k=>nav(k,'')).join('')}</nav></div>`;
 document.title='DevHelp · '+LB[page];const m=$('#msgs');if(m)m.scrollTop=stick?m.scrollHeight:top;
 if(keep){const t=$('#msgIn');if(t){t.focus();t.setSelectionRange(keep[0],keep[1])}}}
const go=(pg,pid)=>{page=pg;if(pid)curPid=pid;location.hash=pg;load()};

/* ---------- actions ---------- */
const A={
nav:v=>go(v.v),theme:()=>{DB.theme(document.documentElement.dataset.theme==='dark'?'light':'dark');render()},
logout:async()=>{try{await api('POST','/auth/logout')}catch(e){}location.href='/'},
cat:v=>{cat=v.v;devs=null;load()},conv:v=>{curPid=v.v;load()},open:v=>go('chat',v.v),ctab:v=>{ctab=v.v;render()},hf:v=>{hf=v.v;load()},ana:()=>{anaOpen=!anaOpen;render()},
start:v=>run(async()=>{const p=await api('POST','/projects',{devId:v.v});curPid=p.id;page='chat';location.hash='chat';projs=await api('GET','/projects');await loadMsgs(p.id,true)}),
send:()=>{const t=($('#msgIn').value||'').trim();if(!t)return toast('Type a message first.',1);run(async()=>{const m=await api('POST','/projects/'+curPid+'/messages',{text:t});draft='';msgs[curPid]=(msgs[curPid]||[]).concat(m)})},
attach:()=>$('#file').click(),draw:()=>{initCanvas();$('#draw').showModal()},
advance:v=>run(()=>mut(v.v,'/advance'),'Advance marked as paid.'),payrest:v=>run(()=>mut(v.v,'/pay-remaining'),'Remaining payment marked as paid.'),confirm:v=>run(()=>mut(v.v,'/confirm'),'Payment confirmed.'),
ready:v=>run(()=>mut(v.v,'/ready'),'Requirements marked ready.'),
amount:v=>{const n=Number($('#amt').value);if(!(n>0))return toast('Enter an amount above 0.',1);run(()=>mut(v.v,'/amount',{amount:n},'PUT'),'Amount saved.')},
deliver:v=>{const t=$('#deliv').value.trim();if(t.length<3)return toast('Describe or link the deliverable.',1);run(()=>mut(v.v,'/deliver',{text:t}),'Deliverable submitted.')},
cancel:v=>{if(!confirm('Cancel this project?'))return;run(()=>mut(v.v,'/cancel'),'Project cancelled.')},
rate:v=>run(async()=>{const p=await api('POST','/projects/'+v.v+'/rating',{rating:+v.n});setP(p)},'Thanks for rating.'),
clearhist:()=>{if(!confirm('Clear completed and cancelled projects from your history? Ongoing projects stay. Other users are not affected.'))return;run(async()=>{await api('POST','/history/clear');hist=await api('GET','/projects?history=true&group='+hf)},'History cleared.')},
useq:v=>{const q=P(curPid).analysis.data.questions[v.v];draft=(draft?draft+'\n':'')+q.question;anaOpen=window.innerWidth>1100;render()},
copybrief:()=>navigator.clipboard.writeText(P(curPid).brief).then(()=>toast('Copied.'),()=>toast('Copy failed. Select the text manually.',1)),
runana:()=>{const id=curPid;busy=true;render();run(async()=>{try{const r=await api('POST','/projects/'+id+'/analysis');const p=P(id);p.analysis=r;p.brief=r.data.complete?r.data.brief:''}finally{busy=false}})}};

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&A[b.dataset.act]){const t=$('#msgIn');if(t&&b.dataset.act!=='send')draft=t.value;A[b.dataset.act](Object.assign({},b.dataset))}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='sort'){sort=t.value;devs=null;load()}
 if(t.dataset.chg){const k=t.dataset.chg,v=t.value.trim();if(k==='name'&&!v)return toast('Project name cannot be empty.',1);run(async()=>{setP(await api('PATCH','/projects/'+curPid,{[k]:v}))},'Saved.')}
 if(t.id==='file'&&t.files[0])upload(t.files[0],t)});
document.addEventListener('input',e=>{if(e.target.id==='msgIn')draft=e.target.value});
document.addEventListener('keydown',e=>{if(e.target.id==='msgIn'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();A.send()}});
document.addEventListener('submit',e=>{const f=e.target.dataset.form;if(!f)return;e.preventDefault();const er=$('#ferr');er.textContent='';
 if(f==='profile'){const n=$('#p1').value.trim();if(n.length<2)return er.textContent='Enter your name.';const b={name:n,phone:$('#p3').value.trim()};
  if(isC)b.company=$('#p4').value.trim();else{const r=Number($('#p5').value);if(!(r>0))return er.textContent='Enter an average charge above 0.';Object.assign(b,{bio:$('#p4').value.trim(),rate:r,available:$('#p6').checked})}
  run(async()=>{me=await api('PATCH','/me',b)},'Profile saved.')}
 else{const t=$('#f2').value.trim();if(t.length<10)return er.textContent='Please write at least 10 characters.';const pr=$('#f3').value;
  run(async()=>{const r=await api('POST','/reports',{kind:f,topic:$('#f1').value,text:t,projectId:pr||null});reports=[r].concat(reports||[])},f==='issue'?'Report submitted. Thank you.':'Feedback sent. Thank you.')}});
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(NAV.includes(h)&&h!==page){page=h;load()}});
/* polling: new messages and status changes from the other party */
setInterval(async()=>{if(page!=='chat'||document.visibilityState!=='visible'||!curPid||polling||busy)return;polling=true;
 try{const id=curPid,old=JSON.stringify(P(id)),n0=(msgs[id]||[]).length,np=await api('GET','/projects/'+id);await loadMsgs(id);
  const ch=JSON.stringify(np)!==old||(msgs[id]||[]).length!==n0;setP(np);const a=document.activeElement;
  if(ch&&id===curPid&&!(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.id!=='msgIn'))render()}catch(e){}polling=false},4000);

async function upload(f,inp){inp.value='';if(!/\.(md|pdf)$/i.test(f.name))return toast('Only .md and .pdf files are allowed.',1);if(f.size>8e6)return toast('File is larger than 8 MB.',1);
 const fd=new FormData();fd.append('kind','file');fd.append('file',f);run(async()=>{const m=await api('POST','/projects/'+curPid+'/attachments',undefined,{form:fd});msgs[curPid]=(msgs[curPid]||[]).concat(m)},'File sent.')}
/* drawing canvas */
let cv,cx,dr=false,erase=false,inited=false,dirty=false;
function initCanvas(){cv=$('#cv');cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);dirty=false;if(inited)return;inited=true;
 const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
 cv.onpointerdown=e=>{dr=dirty=true;cv.setPointerCapture(e.pointerId);const[x,y]=pt(e);cx.beginPath();cx.moveTo(x,y);cx.lineCap=cx.lineJoin='round';cx.strokeStyle=erase?'#fff':$('#col').value;cx.lineWidth=+$('#sz').value*(erase?3:1);cx.lineTo(x+.1,y);cx.stroke()};
 cv.onpointermove=e=>{if(!dr)return;const[x,y]=pt(e);cx.lineTo(x,y);cx.stroke()};cv.onpointerup=cv.onpointercancel=()=>dr=false;
 $('#era').onclick=e=>{erase=!erase;e.target.textContent=erase?'Pen':'Eraser'};$('#clr').onclick=()=>{cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);dirty=false};$('#dc').onclick=()=>$('#draw').close();
 $('#ds').onclick=()=>{if(!dirty&&!confirm('The canvas is blank. Send it anyway?'))return;cv.toBlob(b=>{const fd=new FormData();fd.append('kind','draw');fd.append('file',b,'drawing.png');$('#draw').close();run(async()=>{const m=await api('POST','/projects/'+curPid+'/attachments',undefined,{form:fd});msgs[curPid]=(msgs[curPid]||[]).concat(m)},'Drawing sent.')},'image/png')}}
load();
})();
