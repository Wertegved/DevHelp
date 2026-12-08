(function(){
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sess=DB.session();if(!sess){location.href='index.html';return}
const role=sess.role,isC=role==='customer',FS=DB.FS;
const NAV=['home','chat','contact','history','profile'],LB={home:'Home',chat:'Chat',contact:'Contact Us',history:'History',profile:'Profile'};
const ST={clarifying:'Awaiting clarification',ready:'Ready for development',ongoing:'Ongoing',delivered:'Delivered, awaiting payment',finished:'Finished',cancelled:'Cancelled'};
let page=NAV.includes(location.hash.slice(1))?location.hash.slice(1):'home',cat='',sort='rating',curPid=null,draft='',ctab='feedback',hf='all',anaOpen=false,busy=false;
const U=()=>DB.user(sess.id),money=n=>'$'+Number(n||0).toLocaleString(),fmt=t=>t?new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const mine=()=>DB.get().projects.filter(p=>(isC?p.customerId:p.devId)===sess.id),other=p=>DB.user(isC?p.devId:p.customerId)||{name:'Unknown'};
const proj=i=>DB.get().projects.find(p=>p.id===i),msgsOf=i=>DB.get().messages.filter(m=>m.pid===i);
const badge=s=>`<span class="chip ${s==='finished'?'ok':s==='cancelled'?'er':s==='ongoing'||s==='ready'?'ac':'wa'}">${ST[s]}</span>`;
const stars=r=>r?'★ '+Number(r).toFixed(1):'No ratings yet';
function toast(t,bad){const e=$('#toast');e.textContent=t;e.hidden=false;e.style.background=bad?'var(--er)':'';clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3200)}
const upd=(pid,fn)=>DB.update(S=>fn(S.projects.find(p=>p.id===pid),S));
const sys=(S,pid,t)=>S.messages.push({id:DB.id('m'),pid,from:'system',text:t,att:null,ts:Date.now()});
const cur=()=>{const l=mine();if(!l.find(p=>p.id===curPid))curPid=(l.find(p=>!['cancelled'].includes(p.status))||l[0]||{}).id||null;return proj(curPid)};
const live=p=>p&&!['finished','cancelled'].includes(p.status);

/* ---------- pages ---------- */
const PAGES={
home(){const S=DB.get();let h='';
 if(isC){h=`<h1>Find a developer</h1><p class="muted">What kind of developer do you need?</p><div class="cats"><button class="cat card ${cat==='web'?'on':''}" data-act="cat" data-v="web"><b>Web Developer</b><span class="muted">Websites, web apps, landing pages</span></button><button class="cat card ${cat==='app'?'on':''}" data-act="cat" data-v="app"><b>App Developer</b><span class="muted">Android, iOS and cross-platform apps</span></button></div>`;
 if(cat){const ds=S.users.filter(u=>u.role==='developer'&&u.category===cat).sort((a,b)=>sort==='price'?a.rate-b.rate:sort==='avail'?b.available-a.available:b.rating-a.rating);
  h+=`<div class="row"><h2 class="grow">${cat==='web'?'Web':'App'} developers</h2><select id="sort" style="width:auto" aria-label="Sort developers"><option value="rating" ${sort==='rating'?'selected':''}>Top rated</option><option value="price" ${sort==='price'?'selected':''}>Lowest price</option><option value="avail" ${sort==='avail'?'selected':''}>Available first</option></select></div><div class="grid">`+
  ds.map(d=>`<div class="card"><h3>${esc(d.name)}</h3><p class="muted">${esc(d.bio)}</p><p>${stars(d.rating)} ${d.ratingCount?`(${d.ratingCount})`:''}</p><p>Average project cost: <b>${money(d.rate)}</b></p><p><span class="chip ${d.available?'ok':'er'}">${d.available?'Available':'Unavailable'}</span></p><button class="pri" data-act="start" data-v="${d.id}" ${d.available?'':'disabled'}>Chat with ${esc(d.name.split(' ')[0])}</button></div>`).join('')+'</div>'}
 else h+='<div class="empty">Pick a category to see available developers.</div>';
 const m=mine().filter(live);h+=`<h2 style="margin-top:1.5rem">Your active projects</h2>`+(m.length?`<div class="grid">${m.map(projCard).join('')}</div>`:'<div class="empty">No active projects yet.</div>')}
 else{const m=mine().filter(live),g=k=>m.filter(p=>p.status===k).length;
  h=`<h1>Your projects</h1><div class="steps"><div><b>${g('clarifying')}</b><br>Awaiting clarification</div><div><b>${g('ready')}</b><br>Ready for development</div><div><b>${g('ongoing')+g('delivered')}</b><br>Ongoing</div><div><b>${mine().filter(p=>p.status==='finished').length}</b><br>Completed</div></div>`+(m.length?`<div class="grid">${m.map(projCard).join('')}</div>`:'<div class="empty">No customers have started a project with you yet.</div>')}
 return h},
chat(){const l=mine();if(!l.length)return `<div class="empty"><h2>No conversations yet</h2><p>${isC?'Choose a developer on Home to start a chat.':'Conversations appear when a customer contacts you.'}</p></div>`;
 const p=cur(),ms=msgsOf(p.id),o=other(p),open=!isC&&anaOpen,can=!['cancelled','finished'].includes(p.status);
 return `<div class="chatwrap ${!isC&&anaOpen?'wp':''}"><aside class="convs" aria-label="Conversations">${l.map(x=>`<button class="conv ${x.id===p.id?'on':''}" data-act="conv" data-v="${x.id}"><b>${esc(other(x).name)}</b><br><small class="muted">${esc(x.name)}</small></button>`).join('')}</aside>
 <section class="thread"><div class="thead"><div class="row"><b class="grow">${esc(o.name)}</b>${badge(p.status)}${isC?'':`<button data-act="ana">${anaOpen?'Hide':'AI analyzer'}</button>`}</div>
 <details><summary>Project details and payment</summary>${details(p)}${pay(p)}</details></div>
 <div class="msgs" id="msgs">${ms.length?ms.map(msgHtml).join(''):'<div class="empty">No messages yet. Say hello and describe your project.</div>'}</div>
 ${can?`<div class="comp">${isC?`<input type="file" id="file" accept=".md,.pdf" hidden><button data-act="attach" aria-label="Attach .md or .pdf file" title="Attach .md or .pdf">Attach</button><button data-act="draw" title="Draw">Draw</button>`:''}<textarea id="msgIn" rows="1" placeholder="Type a message" aria-label="Message">${esc(draft)}</textarea><button class="pri" data-act="send">Send</button></div>`:'<p class="muted" style="padding:.6rem">This conversation is closed.</p>'}</section>
 ${!isC?`<aside class="panel ${anaOpen?'open':''}" ${anaOpen?'':'hidden'}>${analyzer(p)}</aside>`:''}</div>`},
contact(){const S=DB.get(),mineR=S.reports.filter(r=>r.userId===sess.id).reverse(),ps=mine();
 const issues=isC?['Developer received payment but did not deliver','Developer is not responding','Delivered project does not match requirements','Payment problem','Other platform issue']:['Payment dispute','Customer not responding','Incomplete or misleading project information','Disagreement about requirements','Problem with delivery','Other platform issue'];
 return `<h1>Contact Us</h1><div class="tabs"><button class="${ctab==='feedback'?'on':''}" data-act="ctab" data-v="feedback">Share feedback</button><button class="${ctab==='issue'?'on':''}" data-act="ctab" data-v="issue">Report an issue</button></div>
 <form class="card" data-form="${ctab}" novalidate style="max-width:640px">${ctab==='feedback'?`<h2>Share feedback</h2><label for="f1">Topic</label><select id="f1"><option>My experience</option><option>Suggested improvement</option><option>General feedback</option>${isC?'':'<option>Difficulty I ran into</option>'}</select><label for="f2">Your message</label><textarea id="f2" rows="5"></textarea><input type="hidden" id="f3">`
 :`<h2>Report an issue</h2><label for="f1">Issue type</label><select id="f1">${issues.map(i=>`<option>${esc(i)}</option>`).join('')}</select><label for="f3">Related project</label><select id="f3"><option value="">None</option>${ps.map(p=>`<option value="${p.id}">${esc(p.name)} (${esc(other(p).name)})</option>`).join('')}</select><label for="f2">What happened?</label><textarea id="f2" rows="5"></textarea>`}
 <p class="err" id="ferr" role="alert"></p><button class="pri">${ctab==='feedback'?'Send feedback':'Submit report'}</button></form>
 <h2 style="margin-top:1.5rem">Your submissions</h2>${mineR.length?mineR.map(r=>`<div class="card" style="margin:.5rem 0"><span class="chip ${r.kind==='issue'?'wa':'ac'}">${r.kind==='issue'?'Issue':'Feedback'}</span> <b>${esc(r.topic)}</b> <small class="muted">${fmt(r.ts)}</small><p>${esc(r.text)}</p>${r.extra?`<small class="muted">Project: ${esc(r.extra)}</small>`:''}</div>`).join(''):'<div class="empty">Nothing submitted yet.</div>'}`},
history(){let l=mine().filter(p=>!p.hidden[role]);const f=hf;if(f==='ongoing')l=l.filter(p=>['clarifying','ready','ongoing','delivered'].includes(p.status));else if(f!=='all')l=l.filter(p=>p.status===(f==='completed'?'finished':'cancelled'));
 return `<div class="row"><h1 class="grow">History</h1><button class="dng" data-act="clearhist">Clear history</button></div><div class="tabs">${['all','ongoing','completed','cancelled'].map(k=>`<button class="${hf===k?'on':''}" data-act="hf" data-v="${k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}</div>`+
 (l.length?`<div class="grid">${l.map(p=>{const o=other(p);return `<div class="card"><div class="row"><h3 class="grow">${esc(p.name)}</h3>${badge(p.status)}</div><p class="muted">${esc(p.desc||'No description')}</p><p>${isC?'Developer':'Customer'}: <b>${esc(o.name)}</b>${isC?'':` <small class="muted">${esc(o.email||'')}</small>`}</p><p>Agreed amount: <b>${money(p.amount)}</b></p><p>Advance: ${p.advancePaid?'<span class="ok">Paid</span>':'Pending'} · Remaining: ${p.remainingPaid?'<span class="ok">Paid</span>':'Pending'}</p>${p.completedAt?`<p>Completed: ${fmt(p.completedAt)}</p>`:''}
 <div class="row"><button data-act="open" data-v="${p.id}">Open conversation</button>${isC&&p.status==='finished'?(p.rated?`<span class="chip ok">You rated ${p.rated}/5</span>`:`<span>Rate:</span>${[1,2,3,4,5].map(n=>`<button data-act="rate" data-v="${p.id}" data-n="${n}" aria-label="${n} stars">${n}★</button>`).join('')}`):''}</div></div>`}).join('')}</div>`:'<div class="empty">No projects to show here.</div>')},
profile(){const u=U();return `<h1>Profile</h1><form class="card" data-form="profile" novalidate style="max-width:560px"><label for="p1">Name</label><input id="p1" value="${esc(u.name)}"><label for="p2">Email</label><input id="p2" type="email" value="${esc(u.email)}"><label for="p3">Phone</label><input id="p3" value="${esc(u.phone)}">
 ${isC?`<label for="p4">Company</label><input id="p4" value="${esc(u.company)}">`:`<label>Developer type</label><input value="${u.category==='web'?'Web Developer':'App Developer'}" disabled><label for="p4">About you</label><textarea id="p4" rows="3">${esc(u.bio)}</textarea><label for="p5">Average project-building charge ($)</label><input id="p5" type="number" min="1" value="${u.rate}"><label><input type="checkbox" id="p6" style="width:auto;min-height:0" ${u.available?'checked':''}> Available for new projects</label><p class="muted">Rating: ${stars(u.rating)} (${u.ratingCount})</p>`}
 <p class="err" id="ferr" role="alert"></p><button class="pri">Save changes</button></form><div class="card" style="margin-top:1rem;max-width:560px"><h3>Demo data</h3><p class="muted">Restore the original demo accounts and conversations. This erases everything saved in this browser.</p><button class="dng" data-act="reset">Reset demo data</button></div>`}};

function projCard(p){const o=other(p);return `<div class="card"><div class="row"><h3 class="grow">${esc(p.name)}</h3>${badge(p.status)}</div><p>${isC?'Developer':'Customer'}: <b>${esc(o.name)}</b></p><p>Amount ${money(p.amount)} · Advance ${p.advancePaid?'paid':'pending'} · Remaining ${p.remainingPaid?'paid':'pending'}</p><button data-act="open" data-v="${p.id}">Open chat</button></div>`}
function details(p){return isC?`<label for="pn">Project name</label><input id="pn" value="${esc(p.name)}" data-chg="name"><label for="pd">Short description</label><textarea id="pd" rows="2" data-chg="desc">${esc(p.desc)}</textarea>`:`<p><b>${esc(p.name)}</b></p><p class="muted">${esc(p.desc||'No description')}</p><p>Customer: ${esc(other(p).name)} (${esc(other(p).email||'')})</p>`}
function pay(p){const h=p.amount/2,a=[];const b=(act,t,c)=>`<button class="${c||'pri'}" data-act="${act}" data-v="${p.id}">${t}</button>`;
 if(isC){if(p.status==='ready'&&!p.advancePaid)a.push(b('advance',`Pay 50% advance (${money(h)})`));if(p.status==='delivered'&&!p.remainingPaid)a.push(b('payrest',`Pay remaining 50% (${money(h)})`));if(p.remainingPaid&&!p.confirmC)a.push(b('confirmC','Confirm payment completed'))}
 else{if(p.status==='clarifying')a.push(b('ready','Mark requirements ready'));
  if(['clarifying','ready'].includes(p.status))a.push(`<input id="amt" type="number" min="1" value="${p.amount}" style="width:120px" aria-label="Agreed amount">`+b('amount','Set amount','')); 
  if(p.status==='ongoing')a.push(`<textarea id="deliv" rows="2" placeholder="Deliverable notes or link"></textarea>`+b('deliver','Submit deliverable'));
  if(p.remainingPaid&&!p.confirmD)a.push(b('confirmD','Confirm payment received'))}
 if(live(p))a.push(b('cancel','Cancel project','dng'));
 return `<h3 style="margin-top:.8rem">Payment (simulated, no real money moves)</h3><div class="steps"><div>Agreed amount<br><b>${money(p.amount)}</b></div><div>Advance 50%<br><b class="${p.advancePaid?'ok':''}">${p.advancePaid?'Paid':'Pending'}</b></div><div>Deliverable<br><b class="${p.deliverable?'ok':''}">${p.deliverable?'Submitted':'Not yet'}</b></div><div>Remaining 50%<br><b class="${p.remainingPaid?'ok':''}">${p.remainingPaid?'Paid':'Pending'}</b></div><div>Confirmed<br>Customer ${p.confirmC?'✓':'✗'} · Developer ${p.confirmD?'✓':'✗'}</div></div>${p.deliverable?`<p><b>Deliverable:</b> ${esc(p.deliverable)}</p>`:''}<div class="row">${a.join('')}</div>`}
function msgHtml(m){if(m.from==='system')return `<div class="m sys">${esc(m.text)}</div>`;const me=m.from===role;let a='';
 if(m.att)a=m.att.kind==='draw'?`<img data-fid="${m.att.fid}" alt="Customer drawing">`:`<button data-act="file" data-fid="${m.att.fid}" data-name="${esc(m.att.name)}">📎 ${esc(m.att.name)}</button>`;
 return `<div class="m ${me?'me':''}">${esc(m.text)}${a}<small>${fmt(m.ts)}</small></div>`}
function analyzer(p){const c=AI.cfg(),A=p.analysis,d=A&&A.data,n=msgsOf(p.id).filter(m=>m.from!=='system').length;
 const L=(t,cls,arr,f)=>arr.length?`<h3 class="${cls}">${t} (${arr.length})</h3><ul class="cl ${cls}">${arr.map(x=>`<li>${f(x)}</li>`).join('')}</ul>`:'';
 return `<div class="row"><h2 class="grow">AI requirement analyzer</h2><button data-act="ana">Close</button></div><p class="muted">Reads only this customer's conversation. It flags gaps instead of guessing. PDF and drawing contents are not read.</p>
 <button class="pri" data-act="runana" ${busy?'disabled':''}>${busy?'Analysing…':d?'Run analysis again':'Analyse conversation'}</button>${A&&n>A.n?`<p class="wa">${n-A.n} new message(s) since the last analysis.</p>`:''}
 <details style="margin:.6rem 0"><summary>Analyzer settings</summary><label for="gk">Groq API key</label><input id="gk" type="password" value="${esc(c.key)}" autocomplete="off"><label for="gp">Proxy URL (optional, keeps the key on a server)</label><input id="gp" value="${esc(c.proxy)}" placeholder="http://localhost:8787/api/chat"><p class="muted">A key saved here is readable by anyone using this browser. Use the proxy for any public deployment.</p><button data-act="savecfg">Save settings</button></details>
 ${d?`${d.summary?`<p>${esc(d.summary)}</p>`:''}${d.complete?`<div class="card ok" style="border-color:var(--ok)"><b>Requirements appear sufficiently complete.</b><p style="color:var(--tx)">Development can begin once the advance is paid. Some details may still change.</p>${p.status==='clarifying'?`<button class="pri" data-act="ready" data-v="${p.id}">Mark requirements ready</button>`:''}</div>`:''}
 ${L('Confirmed','ok',d.confirmed,esc)}${L('Vague','wa',d.vague,x=>`<b>${esc(x.item)}</b>: ${esc(x.issue)}`)}${L('Missing','er',d.missing,esc)}${L('Potential conflicts','er',d.conflicts,esc)}
 ${d.questions.length?`<h3>Questions to ask</h3><ul class="cl ac">${d.questions.map((q,i)=>`<li>${esc(q.question)}<br><small class="muted">${esc(q.about)}</small> <button data-act="useq" data-v="${i}">Use in message</button></li>`).join('')}</ul>`:''}
 ${p.brief?`<h3>Consolidated requirements</h3><pre class="brief" id="brief">${esc(p.brief)}</pre><button data-act="copybrief">Copy</button>`:''}`:'<div class="empty">Run the analysis to see confirmed, vague and missing requirements.</div>'}`}

/* ---------- render ---------- */
function render(){const u=U(),ks=NAV.map(k=>`data-act="nav" data-v="${k}"`);
 $('#app').innerHTML=`<div class="shell"><aside class="side"><span class="logo">DevHelp</span>${NAV.map(k=>`<button class="nb ${k===page?'on':''}" ${ks[NAV.indexOf(k)]}>${LB[k]}</button>`).join('')}<span class="grow"></span><p class="muted"><b>${esc(u.name)}</b><br>${isC?'Customer':'Developer'}</p></aside>
 <div class="content"><header class="top"><b>${LB[page]}</b><span class="row"><button data-act="theme">Theme</button><button data-act="logout">Sign out</button></span></header><main>${PAGES[page]()}</main></div>
 <nav class="bnav" aria-label="Main">${NAV.map(k=>`<button class="${k===page?'on':''}" ${ks[NAV.indexOf(k)]}>${LB[k]}</button>`).join('')}</nav></div>`;
 document.title='DevHelp · '+LB[page];hydrate();const m=$('#msgs');if(m)m.scrollTop=m.scrollHeight}
async function hydrate(){for(const i of document.querySelectorAll('img[data-fid]')){try{const b=await FS.get(i.dataset.fid);if(b)i.src=URL.createObjectURL(b)}catch(e){}}}
const go=(pg,pid)=>{page=pg;if(pid)curPid=pid;location.hash=pg;render()};

/* ---------- actions ---------- */
const A={
nav:v=>go(v.v),theme:()=>{DB.theme(document.documentElement.dataset.theme==='dark'?'light':'dark')},logout:()=>{DB.logout();location.href='index.html'},
cat:v=>{cat=v.v;render()},conv:v=>{curPid=v.v;render()},open:v=>go('chat',v.v),ctab:v=>{ctab=v.v;render()},hf:v=>{hf=v.v;render()},ana:()=>{anaOpen=!anaOpen;render()},
start:v=>{const S=DB.get();let p=S.projects.find(x=>x.customerId===sess.id&&x.devId===v.v&&live(x));const d=DB.user(v.v);
 if(!p){p={id:DB.id('p'),customerId:sess.id,devId:v.v,name:'New project',desc:'',amount:d.rate,status:'clarifying',advancePaid:false,remainingPaid:false,confirmC:false,confirmD:false,deliverable:'',brief:'',analysis:null,rated:null,completedAt:null,created:Date.now(),hidden:{}};DB.update(s=>s.projects.push(p))}go('chat',p.id)},
send:()=>{const t=($('#msgIn').value||'').trim();if(!t)return toast('Type a message first.',1);DB.update(S=>S.messages.push({id:DB.id('m'),pid:curPid,from:role,text:t,att:null,ts:Date.now()}));draft='';render()},
attach:()=>$('#file').click(),draw:()=>{initCanvas();$('#draw').showModal()},
file:async v=>{const b=await FS.get(v.fid);if(!b)return toast('File not found in browser storage.',1);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.target='_blank';if(!/\.pdf$/i.test(v.name))a.download=v.name;a.click()},
advance:v=>{upd(v.v,(p,S)=>{p.advancePaid=true;p.status='ongoing';sys(S,p.id,'Advance payment (50%) marked as paid. Development can begin.')});render()},
payrest:v=>{upd(v.v,(p,S)=>{p.remainingPaid=true;sys(S,p.id,'Customer marked the remaining 50% as paid. Both parties must confirm payment.')});render()},
confirmC:v=>{upd(v.v,(p,S)=>{p.confirmC=true;fin(p,S)});render()},confirmD:v=>{upd(v.v,(p,S)=>{p.confirmD=true;fin(p,S)});render()},
ready:v=>{const p=proj(v.v);if(!(p.amount>0))return toast('Set an agreed amount first.',1);upd(v.v,(p,S)=>{p.status='ready';sys(S,p.id,'Requirements are ready. Waiting for the 50% advance payment.')});render()},
amount:v=>{const n=Number($('#amt').value);if(!(n>0))return toast('Enter an amount above 0.',1);upd(v.v,p=>p.amount=n);toast('Amount saved.');render()},
deliver:v=>{const t=$('#deliv').value.trim();if(t.length<3)return toast('Describe or link the deliverable.',1);upd(v.v,(p,S)=>{p.deliverable=t;p.status='delivered';sys(S,p.id,'Developer submitted the deliverable. Customer can now pay the remaining 50%.')});render()},
cancel:v=>{if(!confirm('Cancel this project?'))return;upd(v.v,(p,S)=>{p.status='cancelled';sys(S,p.id,'Project cancelled by the '+role+'.')});render()},
rate:v=>{const n=+v.n;upd(v.v,(p,S)=>{if(p.status!=='finished'||p.rated)return;p.rated=n;const d=S.users.find(u=>u.id===p.devId);d.rating=(d.rating*d.ratingCount+n)/(d.ratingCount+1);d.ratingCount++});toast('Thanks for rating.');render()},
clearhist:()=>{if(!confirm('Clear completed and cancelled projects from your history? Ongoing projects stay. Other users are not affected.'))return;DB.update(S=>S.projects.forEach(p=>{if((isC?p.customerId:p.devId)===sess.id&&!live(p))p.hidden[role]=true}));toast('History cleared.');render()},
reset:async()=>{if(!confirm('Reset ALL demo data? Every account, chat and file saved in this browser will be erased.'))return;await DB.reset();location.href='index.html'},
savecfg:()=>{localStorage.setItem('devhelp_groq_key',$('#gk').value.trim());localStorage.setItem('devhelp_proxy',$('#gp').value.trim());toast('Settings saved.')},
useq:v=>{const q=proj(curPid).analysis.data.questions[v.v];draft=(draft?draft+'\n':'')+q.question;anaOpen=window.innerWidth>1100;render()},
copybrief:()=>{navigator.clipboard.writeText(proj(curPid).brief).then(()=>toast('Copied.'),()=>toast('Copy failed. Select the text manually.',1))},
runana:async()=>{const p=proj(curPid);busy=true;render();try{const ms=msgsOf(p.id).filter(m=>m.from!=='system'),fl=[];
 for(const m of ms)if(m.att&&m.att.kind==='file'&&/\.md$/i.test(m.att.name)){const b=await FS.get(m.att.fid);if(b)fl.push({name:m.att.name,text:(await b.text()).slice(0,6000)})}
 const data=await AI.analyze(p,ms,fl);upd(p.id,q=>{q.analysis={ts:Date.now(),n:ms.length,data};q.brief=data.complete?data.brief:''})}catch(e){toast(e.message,1)}busy=false;render()}};
function fin(p,S){if(p.remainingPaid&&p.confirmC&&p.confirmD){p.status='finished';p.completedAt=Date.now();sys(S,p.id,'Both parties confirmed payment. Project finished.')}}

document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&A[b.dataset.act]){const d=Object.assign({},b.dataset);if(b.dataset.act!=='send')draft=($('#msgIn')||{value:draft}).value;A[b.dataset.act](d)}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='sort'){sort=t.value;render()}
 if(t.dataset.chg){upd(curPid,p=>p[t.dataset.chg]=t.value.trim()||p[t.dataset.chg]);toast('Saved.')}
 if(t.id==='file'&&t.files[0])upload(t.files[0],t)});
document.addEventListener('input',e=>{if(e.target.id==='msgIn')draft=e.target.value});
document.addEventListener('keydown',e=>{if(e.target.id==='msgIn'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();A.send()}});
document.addEventListener('submit',e=>{const f=e.target.dataset.form;if(!f)return;e.preventDefault();const er=$('#ferr');er.textContent='';
 if(f==='profile'){const n=$('#p1').value.trim(),em=$('#p2').value.trim().toLowerCase();if(n.length<2)return er.textContent='Enter your name.';if(!/^\S+@\S+\.\S+$/.test(em))return er.textContent='Enter a valid email.';
  if(DB.get().users.some(u=>u.email===em&&u.id!==sess.id))return er.textContent='That email is used by another account.';
  if(!isC){const r=Number($('#p5').value);if(!(r>0))return er.textContent='Enter an average charge above 0.'}
  DB.update(S=>{const u=S.users.find(x=>x.id===sess.id);u.name=n;u.email=em;u.phone=$('#p3').value.trim();if(isC)u.company=$('#p4').value.trim();else{u.bio=$('#p4').value.trim();u.rate=Number($('#p5').value);u.available=$('#p6').checked}});toast('Profile saved.');render()}
 else{const t=$('#f2').value.trim();if(t.length<10)return er.textContent='Please write at least 10 characters.';const pr=$('#f3').value,pn=pr?proj(pr).name:'';
  DB.update(S=>S.reports.push({id:DB.id('r'),userId:sess.id,role,kind:f,topic:$('#f1').value,text:t,extra:pn,ts:Date.now()}));toast(f==='issue'?'Report submitted. Thank you.':'Feedback sent. Thank you.');render()}});
window.addEventListener('storage',e=>{if(e.key&&e.key.startsWith('devhelp_state')){DB.sync();const a=document.activeElement;if(!(a&&/INPUT|TEXTAREA/.test(a.tagName)))render()}});
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(NAV.includes(h)&&h!==page){page=h;render()}});

async function upload(f,inp){inp.value='';if(!/\.(md|pdf)$/i.test(f.name))return toast('Only .md and .pdf files are allowed.',1);if(f.size>8e6)return toast('File is larger than 8 MB.',1);
 const fid=DB.id('f');try{await FS.put(fid,f);DB.update(S=>S.messages.push({id:DB.id('m'),pid:curPid,from:'customer',text:'',att:{kind:'file',name:f.name,fid},ts:Date.now()}));render()}catch(e){toast('Could not save the file in browser storage.',1)}}
/* drawing canvas */
let cv,cx,dr=false,erase=false,inited=false;
function initCanvas(){cv=$('#cv');cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);if(inited)return;inited=true;
 const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
 cv.onpointerdown=e=>{dr=true;cv.setPointerCapture(e.pointerId);const[x,y]=pt(e);cx.beginPath();cx.moveTo(x,y);cx.lineCap=cx.lineJoin='round';cx.strokeStyle=erase?'#fff':$('#col').value;cx.lineWidth=+$('#sz').value*(erase?3:1);cx.lineTo(x+.1,y);cx.stroke()};
 cv.onpointermove=e=>{if(!dr)return;const[x,y]=pt(e);cx.lineTo(x,y);cx.stroke()};cv.onpointerup=cv.onpointercancel=()=>dr=false;
 $('#era').onclick=e=>{erase=!erase;e.target.textContent=erase?'Pen':'Eraser'};$('#clr').onclick=()=>{cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height)};$('#dc').onclick=()=>$('#draw').close();
 $('#ds').onclick=()=>cv.toBlob(async b=>{const fid=DB.id('f');try{await FS.put(fid,b);DB.update(S=>S.messages.push({id:DB.id('m'),pid:curPid,from:'customer',text:'',att:{kind:'draw',name:'drawing.png',fid},ts:Date.now()}));$('#draw').close();render()}catch(e){toast('Could not save the drawing.',1)}},'image/png')}
render();
})();
