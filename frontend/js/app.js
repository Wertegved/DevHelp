(async function(){
const $=s=>document.querySelector(s);
let me;try{me=await api('GET','/me')}catch(e){return}
const role=me.role,isC=role==='customer';
const NAV=['home','chat','contact','history','profile'],LB={home:'Home',chat:'Chat',contact:'Contact Us',history:'History',profile:'Profile'},NI={home:'home',chat:'chat',contact:'mail',history:'clock',profile:'user'};
const ST={clarifying:'Awaiting clarification',ready:'Ready for development',ongoing:'Ongoing',delivered:'Delivered, awaiting payment',finished:'Finished',cancelled:'Cancelled'};
const TG={clarifying:'t-warn',ready:'t-pri',ongoing:'t-pri',delivered:'t-warn',finished:'t-ok',cancelled:'t-bad'};
let page=NAV.includes(location.hash.slice(1))?location.hash.slice(1):'home',cat='',sort='rating',devs=null,projs=[],hist=[],msgs={},reports=null,curPid=null,draft='',ctab='feedback',hf='all',anaOpen=false,busy=false,loading=false,polling=false,payMethod='card',detOpen=false;
const money=n=>'$'+Number(n||0).toLocaleString(),fmt=t=>t?new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const live=p=>p&&!['finished','cancelled'].includes(p.status),other=p=>p.other||{name:'Unknown'},rate=r=>r?Number(r).toFixed(1):'New';
const P=id=>projs.find(p=>p.id===id)||hist.find(p=>p.id===id);
const setP=p=>{[projs,hist].forEach(l=>{const i=l.findIndex(x=>x.id===p.id);if(i>-1)l[i]=p});if(!projs.some(x=>x.id===p.id))projs.push(p)};
const cur=()=>{if(!projs.find(p=>p.id===curPid))curPid=(projs.find(live)||projs[0]||{}).id||null;return P(curPid)};
const badge=s=>`<span class="tag ${TG[s]}">${ST[s]}</span>`,stLabel=p=>p.status==='ready'&&p.advancePaid?'Advance paid, ready to start':p.status==='clarifying'&&p.advancePaid?'Clarifying (advance paid)':ST[p.status],badgeP=p=>`<span class="tag ${TG[p.status]}">${stLabel(p)}</span>`,linkify=t=>esc(t).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`),empty=t=>`<div class="empty">${t}</div>`;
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
 <section class="thread"><div class="thead"><div class="row">${av(o.name,38,o.picture)}<b class="grow">${esc(o.name)}</b>${badgeP(p)}${isC?'':`<button data-act="ana" class="${anaOpen?'':'pri'}">${I('spark')}${anaOpen?'Hide analyzer':'AI analyzer'}</button>`}</div>
 ${banner(p)}<details id="pdet" ${detOpen?'open':''}><summary>Project details and payment</summary>${details(p)}${pay(p)}</details></div>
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
 (l.length?`<div class="grid">${l.map(p=>{const o=other(p);return `<article class="card"><div class="row sp"><h3>${esc(p.name)}</h3>${badgeP(p)}</div><p class="muted">${esc(p.desc||'No description')}</p><p style="margin-top:.7rem">${isC?'Developer':'Customer'}: <b>${esc(o.name)}</b>${isC||!o.email?'':` <small class="muted">${esc(o.email)}</small>`}</p><p>Agreed amount: <b>${money(p.amount)}</b></p><p>Advance: ${p.advancePaid?'<b class="ok">Paid</b>':'Pending'} · Remaining: ${p.remainingPaid?'<b class="ok">Paid</b>':'Pending'}</p>${p.advanceTxn?`<p class="muted" style="font-size:.85rem">Refs: ${esc(p.advanceTxn)}${p.remainingTxn?' · '+esc(p.remainingTxn):''}</p>`:''}${p.deliveredAt?`<p>Delivered: ${fmt(p.deliveredAt)}</p>`:''}${p.completedAt?`<p>Completed: ${fmt(p.completedAt)}</p>`:''}
 <div class="row rate" style="margin-top:.8rem"><button data-act="open" data-v="${p.id}">Open conversation</button>${isC&&p.status==='finished'?(p.rated?`<span class="tag t-ok">You rated ${p.rated}/5</span>`:`<span class="muted">Rate:</span>${[1,2,3,4,5].map(n=>`<button data-act="rate" data-v="${p.id}" data-n="${n}" aria-label="${n} stars">${n}${I('star')}</button>`).join('')}`):''}</div></article>`}).join('')}</div>`:empty('No projects to show here.'))},
profile(){const u=me;return `<div class="ph row">${av(u.name,64,u.picture)}<div><h1>${esc(u.name)}</h1><p class="muted">${isC?'Customer':(u.category==='web'?'Web Developer':'App Developer')}</p></div></div>
 <form class="card" data-form="profile" novalidate style="max-width:580px"><label for="p1">Name</label><input id="p1" value="${esc(u.name)}"><label for="p2">Email</label><input id="p2" type="email" value="${esc(u.email)}" readonly><p class="muted" style="font-size:.85rem">Your email comes from your Google account and can't be changed here.</p><label for="p3">Phone</label><input id="p3" value="${esc(u.phone)}">
 ${isC?`<label for="p4">Company</label><input id="p4" value="${esc(u.company)}">`:`<label for="p4">About you</label><textarea id="p4" rows="3">${esc(u.bio)}</textarea><label for="p5">Average project-building charge ($)</label><input id="p5" type="number" min="1" value="${u.rate}"><label class="chk" style="margin-top:1rem"><input type="checkbox" id="p6" ${u.available?'checked':''}> Available for new projects</label><p class="muted" style="margin-top:.8rem">Rating: <b>${rate(u.rating)}</b> (${u.ratingCount} reviews). Customers see your charge on their Home page.</p>`}
 <p class="err" id="ferr" role="alert"></p><button class="pri">Save changes</button></form>`}};

function devCard(d){return `<article class="card dev"><div class="dh">${av(d.name,52)}<div><h3>${esc(d.name)}</h3><div class="rt">${I('star')}${rate(d.rating)}<span class="muted" style="font-weight:400">${d.ratingCount?`(${d.ratingCount} reviews)`:''}</span></div></div></div><p class="muted">${esc(d.bio)}</p><div class="price"><b>${money(d.rate)}</b><span class="muted">average project cost</span></div><div class="row sp"><span class="tag ${d.available?'t-ok':'t-bad'}">${d.available?'Available':'Unavailable'}</span><button class="pri" data-act="start" data-v="${d.id}" ${d.available?'':'disabled'}>Chat with ${esc(d.name.split(' ')[0])}</button></div></article>`}
function projCard(p){const o=other(p);return `<article class="card dev"><div class="dh">${av(o.name,44,o.picture)}<div class="grow"><h3>${esc(p.name)}</h3><span class="muted">${isC?'with':'for'} ${esc(o.name)}</span></div></div>${badgeP(p)}<p class="nxt">${esc(nextStep(p).tx)}</p><p class="muted">Amount ${money(p.amount)} · Advance ${p.advancePaid?'paid':'pending'} · Remaining ${p.remainingPaid?'paid':'pending'}</p><button data-act="open" data-v="${p.id}">Open chat</button></article>`}
function details(p){return isC?`<label for="pn">Project name</label><input id="pn" value="${esc(p.name)}" data-chg="name"><label for="pd">Short description</label><textarea id="pd" rows="2" data-chg="desc">${esc(p.desc)}</textarea>`:`<p style="margin-top:.6rem"><b>${esc(p.name)}</b></p><p class="muted">${esc(p.desc||'No description')}</p><p>Customer: ${esc(other(p).name)}${other(p).email?` (${esc(other(p).email)})`:''}</p>`}
function nextStep(p){const h=money(p.amount/2),o=other(p).name,b=[];let t='wait',ti='',tx='';const B=(a,l,c,k)=>b.push([a,l,c||'pri',k]);
 if(p.status==='cancelled'){t='bad';ti='Project cancelled';tx='No further action is needed.'}
 else if(p.status==='finished'){t='ok';ti='Project finished';tx=isC?(p.rated?`You rated this project ${p.rated}/5.`:'Both payments are confirmed. How was the work?'):'Both payments are confirmed. Well done.'}
 else if(isC){
  if(p.status==='clarifying'){ti=p.advancePaid?'Advance sent':'Pay the 50% advance';tx=p.advancePaid?`${o} is still clarifying your requirements.`:`${o} is clarifying your requirements. You can send the 50% advance (${h}) now or once they are ready.`;if(!p.advancePaid){t='pri';B('payopen',`Pay advance ${h}`,'pri','advance')}}
  else if(p.status==='ready'){if(p.advancePaid){ti='Advance sent';tx=`Waiting for ${o} to confirm receipt and start development.`}else{t='pri';ti='Requirements are ready';tx=`Send the 50% advance (${h}) so ${o} can start development.`;B('payopen',`Pay advance ${h}`,'pri','advance')}}
  else if(p.status==='ongoing'){ti='Development in progress';tx=`${o} will declare the work finished and send it here.`}
  else if(p.status==='delivered'){if(!p.remainingPaid){t='pri';ti='Work delivered';tx=`${o} declared the work finished. Review the deliverable, then send the remaining 50% (${h}).`;B('payopen',`Pay remaining ${h}`,'pri','remaining')}else if(!p.confirmC){t='pri';ti='Confirm your payment';tx='You sent the remaining 50%. Confirm it to complete your side.';B('confirm','Confirm payment completed')}else{ti='Waiting for the developer';tx=`${o} still needs to confirm they received the payment.`}}}
 else{
  if(p.status==='clarifying'){t='pri';if(p.advancePaid){ti='Advance received';tx=`${o} sent ${h} (ref ${p.advanceTxn}). Finish clarifying, then mark requirements ready.`}else{ti='Clarify the requirements';tx='Run the analyzer, ask the open questions, then mark requirements ready.'}B('ready','Mark requirements ready')}
  else if(p.status==='ready'){if(p.advancePaid){t='pri';ti='Advance received';tx=`${o} sent ${h} (ref ${p.advanceTxn}). Confirm it to start development.`;B('begin','Confirm advance and start')}else{ti='Waiting for the advance';tx=`Requirements are ready. Waiting for ${o} to send the 50% advance (${h}).`}}
  else if(p.status==='ongoing'){t='pri';ti='Development in progress';tx='When the work is complete, declare it finished to send it to the customer.';B('deliveropen','Declare work finished')}
  else if(p.status==='delivered'){if(!p.remainingPaid){ti='Work sent to the customer';tx=`Waiting for ${o} to review it and send the remaining 50% (${h}).`}else if(!p.confirmD){t='pri';ti='Remaining payment received';tx=`${o} sent ${h} (ref ${p.remainingTxn}). Confirm you received it.`;B('confirm','Confirm payment received')}else{ti='Waiting for the customer';tx=`${o} still needs to confirm their payment.`}}}
 return {t,ti,tx,b}}
function banner(p){const n=nextStep(p),rt=isC&&p.status==='finished'&&!p.rated;
 return `<div class="next ${n.t}"><div class="grow"><b>${esc(n.ti)}</b><p>${esc(n.tx)}</p>${p.status==='delivered'&&p.deliverable?`<div class="dv"><b>Deliverable</b><p>${linkify(p.deliverable)}</p></div>`:''}</div><div class="row">${n.b.map(x=>`<button class="${x[2]}" data-act="${x[0]}" data-v="${p.id}" ${x[3]?`data-k="${x[3]}"`:''}>${x[1]}</button>`).join('')}${rt?[1,2,3,4,5].map(i=>`<button class="rate-b" data-act="rate" data-v="${p.id}" data-n="${i}" aria-label="${i} stars">${i}${I('star')}</button>`).join(''):''}</div></div>`}
function stepper(p){const run=['ongoing','delivered','finished'].includes(p.status),S=[['Advance sent',p.advancePaid,money(p.amount/2)],['Work started',p.advanceConfirmed||run,run?'In progress':'Not yet'],['Work delivered',!!p.deliveredAt||!!p.deliverable,p.deliverable?'Sent':'Not yet'],['Remaining paid',p.remainingPaid,money(p.amount/2)],['Finished',p.status==='finished',`Customer ${p.confirmC?'✓':'–'} · Developer ${p.confirmD?'✓':'–'}`]];const c=p.status==='cancelled'?-2:S.findIndex(s=>!s[1]);
 return `<ol class="stp">${S.map((s,i)=>`<li class="${s[1]?'done':i===c?'cur':''}"><span class="nd">${s[1]?I('check'):''}</span><b>${s[0]}</b><small>${esc(s[2])}</small></li>`).join('')}</ol>`}
function ledger(p){const rows=[];if(p.advancePaid)rows.push(['Advance (50%)',p.advancePaidAt,p.advanceTxn,p.advanceConfirmed||['ongoing','delivered','finished'].includes(p.status)?'Confirmed by the developer':'Waiting for the developer to confirm']);
 if(p.remainingPaid)rows.push(['Remaining (50%)',p.remainingPaidAt,p.remainingTxn,p.confirmC&&p.confirmD?'Confirmed by both':`Customer ${p.confirmC?'✓':'–'} · Developer ${p.confirmD?'✓':'–'}`]);
 return `<h3 style="margin:1rem 0 .4rem">${isC?'Payments sent':'Payments received'}</h3>`+(rows.length?`<div class="led">${rows.map(r=>`<div><b>${r[0]}</b> <span class="ok">${money(p.amount/2)}</span><br><small class="muted">${esc(r[2]||'')} · ${fmt(r[1])}</small><br><small>${r[3]}</small></div>`).join('')}</div>`:'<p class="muted">No payments yet.</p>')}
function pay(p){const a=[],locked=p.advancePaid;
 if(!isC&&['clarifying','ready'].includes(p.status)&&!locked)a.push(`<input id="amt" type="number" min="1" value="${p.amount}" style="width:130px" aria-label="Agreed amount"><button data-act="amount" data-v="${p.id}">Set amount</button>`);
 if(live(p))a.push(`<button class="dng" data-act="cancel" data-v="${p.id}">Cancel project</button>`);
 return `<h3 style="margin-top:1rem">Payment <span class="muted" style="font:400 .85rem var(--body)">simulated, no real money moves</span></h3><p class="muted" style="font-size:.9rem">Agreed amount <b>${money(p.amount)}</b>${locked?' (locked after the advance)':''}</p>${stepper(p)}${ledger(p)}${p.deliverable?`<div class="dv"><b>Deliverable</b><p>${linkify(p.deliverable)}</p>${p.deliveredAt?`<small class="muted">Sent ${fmt(p.deliveredAt)}</small>`:''}</div>`:''}<div class="row" style="margin-top:.8rem">${a.join('')}</div>`}
const METH={card:'Card',upi:'UPI',netbanking:'Net banking'};
function openDlg(h){$('#dlgBody').innerHTML=h;const d=$('#dlg2');if(!d.open)d.showModal()}
function payDlg(p,k){const adv=k==='advance',amt=p.amount/2;return `<h2>${adv?'Send the 50% advance':'Pay the remaining 50%'}</h2><p class="muted">Simulated payment. No real money moves.</p><div class="sum"><span>${esc(other(p).name)} · ${esc(p.name)}</span><b>${money(amt)}</b></div><label>Payment method</label><div class="meths">${Object.keys(METH).map(m=>`<button class="${payMethod===m?'on':''}" data-act="method" data-v="${m}" data-pid="${p.id}" data-k="${k}">${METH[m]}</button>`).join('')}</div>${!adv&&p.deliverable?`<div class="dv"><b>Deliverable to review</b><p>${linkify(p.deliverable)}</p></div>`:''}<div class="row" style="margin-top:1.2rem"><button class="pri grow" data-act="paynow" data-v="${p.id}" data-k="${k}">Pay ${money(amt)}</button><button data-act="dclose">Cancel</button></div>`}
function receiptDlg(p,k,m){const adv=k==='advance';return `<div class="rc"><span class="rcok">${I('check')}</span><h2>Payment sent</h2><p class="muted">${esc(other(p).name)} can now see this payment${adv?' and confirm it to start work':' and confirm receipt'}.</p><div class="sum"><span>${adv?'Advance (50%)':'Remaining (50%)'}</span><b>${money(p.amount/2)}</b></div><dl><dt>Reference</dt><dd>${esc(adv?p.advanceTxn:p.remainingTxn)}</dd><dt>Method</dt><dd>${METH[m]}</dd><dt>Date</dt><dd>${fmt(adv?p.advancePaidAt:p.remainingPaidAt)}</dd></dl><p class="muted" style="font-size:.85rem">Simulated receipt for the demo.</p><button class="pri" style="width:100%;margin-top:.6rem" data-act="dclose">Done</button></div>`}
function deliverDlg(p){return `<h2>Declare work finished</h2><p class="muted">This sends the deliverable to ${esc(other(p).name)} and lets them pay the remaining ${money(p.amount/2)}.</p><label for="dlv">Deliverable notes or link</label><textarea id="dlv" rows="4" placeholder="Hosted link, repository, download link, how to run it"></textarea><label class="chk" style="margin-top:.8rem"><input type="checkbox" id="dlvOk"> I confirm the work is complete and matches the agreed requirements</label><p class="err" id="dlvErr" role="alert"></p><div class="row"><button class="pri grow" data-act="deliver" data-v="${p.id}">Send to customer</button><button data-act="dclose">Cancel</button></div>`}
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
payopen:v=>{payMethod='card';openDlg(payDlg(P(v.v),v.k))},method:v=>{payMethod=v.v;openDlg(payDlg(P(v.pid),v.k))},dclose:()=>$('#dlg2').close(),
paynow:async v=>{const m=payMethod;try{const p=await mut(v.v,v.k==='advance'?'/advance':'/pay-remaining',{method:m});openDlg(receiptDlg(p,v.k,m))}catch(e){toast(e.message,1);try{setP(await api('GET','/projects/'+v.v))}catch(_){}$('#dlg2').close()}render()},
begin:v=>run(()=>mut(v.v,'/start'),'Development started.'),deliveropen:v=>openDlg(deliverDlg(P(v.v))),confirm:v=>run(()=>mut(v.v,'/confirm'),'Payment confirmed.'),
ready:v=>run(()=>mut(v.v,'/ready'),'Requirements marked ready.'),
amount:v=>{const n=Number($('#amt').value);if(!(n>0))return toast('Enter an amount above 0.',1);run(()=>mut(v.v,'/amount',{amount:n},'PUT'),'Amount saved.')},
deliver:async v=>{const t=($('#dlv').value||'').trim(),er=$('#dlvErr');er.textContent='';if(t.length<3)return er.textContent='Describe or link the deliverable.';if(!$('#dlvOk').checked)return er.textContent='Tick the box to confirm the work is complete.';
 try{await mut(v.v,'/deliver',{text:t});$('#dlg2').close();toast('Deliverable sent to the customer.')}catch(e){er.textContent=e.message;return}render()},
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
document.addEventListener('toggle',e=>{if(e.target.id==='pdet')detOpen=e.target.open},true);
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
  const ch=JSON.stringify(np)!==old||(msgs[id]||[]).length!==n0;const was=P(id);if(!isC&&was&&np.advancePaid&&!was.advancePaid)toast('The customer sent the advance payment.');if(isC&&was&&np.status==='delivered'&&was.status!=='delivered')toast('The developer delivered the work.');setP(np);const a=document.activeElement;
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
