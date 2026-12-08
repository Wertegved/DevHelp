/* Groq-powered requirement analyzer. Key/proxy are stored in this browser only. */
const AI={
 cfg:()=>({key:localStorage.getItem('devhelp_groq_key')||'',proxy:localStorage.getItem('devhelp_proxy')||'',model:localStorage.getItem('devhelp_model')||'llama-3.3-70b-versatile'}),
 SYS:`You are DevHelp's requirement analyst for a developer. Analyse ONLY the conversation provided (one customer, one project).
Rules: Only the CUSTOMER's statements are requirements. Developer messages are questions or context, not requirements unless the customer confirmed them. NEVER invent or assume details. If something is not stated, it is missing. If later customer messages change earlier ones, treat the newest as current and flag the contradiction under conflicts when it is unresolved.
Check these areas: project purpose, target audience, type (website or app; for apps: platforms), pages/screens, functional features, design/UI/UX preferences, content and assets, technologies/integrations, timeline/deadline.
Do not ask questions the customer already answered. Questions must be specific.
Set "complete" true only if every area above is either specified or explicitly declared irrelevant by the customer, and no conflicts remain. Otherwise false.
If complete is true, "brief" must be a Markdown document with sections: Project Overview, Purpose, Type, Pages and Sections, Functional Requirements, Design and UI/UX, Features, Technologies and Integrations, Additional Specifications, Remaining Uncertainties. Use only what the customer said. If complete is false, brief is "".
Reply with ONLY JSON: {"confirmed":[string],"vague":[{"item":string,"issue":string}],"missing":[string],"conflicts":[string],"questions":[{"about":string,"question":string}],"complete":boolean,"summary":string,"brief":string}`,
 async analyze(p,msgs,files){
  const c=AI.cfg();if(!c.proxy&&!c.key)throw new Error('Add a Groq API key or proxy URL in Analyzer settings.');
  let t=msgs.map(m=>{let s='['+m.from.toUpperCase()+'] '+(m.text||'');if(m.att)s+=m.att.kind==='draw'?'[sent a drawing; image content is not readable by this analyzer]':'[attached '+m.att.name+(/\.md$/i.test(m.att.name)?'; contents below':'; PDF text is not readable by this analyzer')+']';return s}).join('\n');
  files.forEach(f=>t+='\n\n--- Attachment '+f.name+' (from customer) ---\n'+f.text);
  const body={model:c.model,temperature:0.1,response_format:{type:'json_object'},messages:[{role:'system',content:AI.SYS},{role:'user',content:'Project: '+p.name+'\nConversation:\n'+t}]};
  const h={'Content-Type':'application/json'};if(!c.proxy)h.Authorization='Bearer '+c.key;
  const r=await fetch(c.proxy||'https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:h,body:JSON.stringify(body)});
  if(!r.ok)throw new Error('AI request failed ('+r.status+'). Check your key or proxy.');
  const j=await r.json();let d;try{d=JSON.parse(j.choices[0].message.content)}catch(e){throw new Error('AI returned an unreadable reply. Run the analysis again.')}
  const a=x=>Array.isArray(x)?x:[];return {confirmed:a(d.confirmed),vague:a(d.vague),missing:a(d.missing),conflicts:a(d.conflicts),questions:a(d.questions),complete:d.complete===true&&!a(d.conflicts).length,summary:d.summary||'',brief:d.complete===true?(d.brief||''):''};}
};
