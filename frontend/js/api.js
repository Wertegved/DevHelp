/* Thin fetch client for same-origin or separately hosted frontends. */
const API_BASE = (window.DEVHELP_API_URL || '').replace(/\/+$/, '');
function apiUrl(path){return API_BASE+path}
async function api(method,path,body,opts){opts=opts||{};
 const o={method,credentials:'include',headers:{}};
 if(opts.form)o.body=opts.form;else if(body!==undefined){o.headers['Content-Type']='application/json';o.body=JSON.stringify(body)}
 const r=await fetch(apiUrl(path.startsWith('/auth')?path:'/api/v1'+path),o);
 if(r.status===401){if(opts.quiet)return null;location.href='/';throw new Error('Signed out')}
 if(r.status===204)return null;
 let j=null;try{j=await r.json()}catch(e){}
 if(!r.ok){const d=j&&j.detail;throw new Error(typeof d==='string'?d:Array.isArray(d)&&d[0]?d[0].msg:'Request failed ('+r.status+')')}
 return j}
