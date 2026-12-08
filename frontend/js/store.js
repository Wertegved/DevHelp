/* DevHelp central store: localStorage for app data, IndexedDB for binary attachments. */
const DB=(()=>{
const K='devhelp_state_v1',SK='devhelp_session',TK='devhelp_theme';let S=null;
const id=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const H=3600e3,D=24*H,now=Date.now();
function seed(){
 const u=(i,role,name,email,x)=>Object.assign({id:i,role,name,email,password:'demo123',phone:'',bio:'',company:'',created:now},x);
 const users=[u('c1','customer','Demo Customer','customer@demo.dev',{company:'Sunrise Bakery',phone:'+1 555 0101'}),u('c2','customer','Meera Rao','meera@demo.dev',{company:'Rao Studio'}),
 u('d1','developer','Demo Developer','developer@demo.dev',{category:'web',rate:1200,available:true,rating:4.7,ratingCount:23,bio:'Full-stack web developer, 6 years of experience.'}),
 u('d2','developer','Sana Iqbal','sana@demo.dev',{category:'web',rate:1800,available:true,rating:4.9,ratingCount:41,bio:'Design-led front-end specialist.'}),
 u('d3','developer','Rohan Das','rohan@demo.dev',{category:'web',rate:800,available:false,rating:4.3,ratingCount:12,bio:'Fast, affordable landing pages.'}),
 u('d4','developer','Kavya Nair','kavya@demo.dev',{category:'app',rate:2500,available:true,rating:4.8,ratingCount:30,bio:'Cross-platform mobile apps.'}),
 u('d5','developer','Dev Patel','devp@demo.dev',{category:'app',rate:2000,available:true,rating:4.5,ratingCount:18,bio:'Android and iOS developer.'}),
 u('d6','developer','Isha Roy','isha@demo.dev',{category:'app',rate:1500,available:false,rating:4.2,ratingCount:9,bio:'Mobile apps for small businesses.'})];
 const P=(i,c,d,name,desc,st,x)=>Object.assign({id:i,customerId:c,devId:d,name,desc,amount:0,status:st,advancePaid:false,remainingPaid:false,confirmC:false,confirmD:false,deliverable:'',brief:'',analysis:null,rated:null,completedAt:null,created:now-5*D,hidden:{}},x);
 const projects=[P('p1','c1','d1','Bakery website','Website for my bakery.','clarifying',{amount:1200}),
 P('p2','c1','d4','Recipe app','Mobile app to save and share recipes.','finished',{amount:2500,advancePaid:true,remainingPaid:true,confirmC:true,confirmD:true,deliverable:'APK + source: https://example.com/recipe-app',completedAt:now-2*D}),
 P('p3','c2','d1','Portfolio site','Photography portfolio with gallery.','ongoing',{amount:900,advancePaid:true,brief:'# Portfolio site\n(Demo brief)'}),
 P('p4','c1','d3','Landing page','Event landing page.','cancelled',{amount:800})];
 const M=(pid,from,text,ago)=>({id:id('m'),pid,from,text,att:null,ts:now-ago*H});
 const messages=[M('p1','customer','Hi, I need a modern website built quickly.',30),M('p1','developer','Happy to help! What is the website for?',29),
 M('p1','customer','It is for my bakery. I want it to look nice and have online ordering. Maybe dark colours?',28),M('p1','customer','Actually I would prefer bright and cheerful colours. Budget is flexible.',27),
 M('p3','customer','I need a gallery site for my photos, 5 pages, minimal style.',60),M('p3','developer','Great, advance received. Starting now.',50),
 M('p2','system','Project finished. Both parties confirmed payment.',48)];
 const reports=[{id:id('r'),userId:'c1',role:'customer',kind:'feedback',topic:'General',text:'Clear and easy to use.',extra:'',ts:now-3*D}];
 return {v:1,users,projects,messages,reports};}
function load(){let r=null;try{r=localStorage.getItem(K);if(r){const o=JSON.parse(r);if(o&&['users','projects','messages','reports'].every(k=>Array.isArray(o[k])))return o}}catch(e){console.warn('Corrupt data',e)}
 if(r)try{localStorage.setItem(K+'_corrupt_backup',r)}catch(e){}return null}
function get(){if(!S){S=load();if(!S){S=seed();save()}}return S}
function save(){try{localStorage.setItem(K,JSON.stringify(S))}catch(e){alert('Storage is full. Remove some data.')}}
function sync(){S=load()||S}
const q=s=>indexedDB.open('devhelp_files',1);let dbp;
const FS={open(){return dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open('devhelp_files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))},
 async put(k,b){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('f','readwrite');t.objectStore('f').put(b,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})},
 async get(k){const d=await this.open();return new Promise((res,rej)=>{const r=d.transaction('f').objectStore('f').get(k);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}};
return {get,save,sync,id,FS,
 update(fn){fn(get());save()},user:i=>get().users.find(u=>u.id===i),
 session(){try{const s=JSON.parse(localStorage.getItem(SK));const u=s&&get().users.find(x=>x.id===s.id);return u?{id:u.id,role:u.role}:null}catch(e){return null}},
 login(i){localStorage.setItem(SK,JSON.stringify({id:i}))},logout(){localStorage.removeItem(SK)},
 theme(t){if(t){localStorage.setItem(TK,t);document.documentElement.dataset.theme=t}return localStorage.getItem(TK)||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')},
 async reset(){localStorage.removeItem(K);localStorage.removeItem(SK);await new Promise(r=>{const x=indexedDB.deleteDatabase('devhelp_files');x.onsuccess=x.onerror=x.onblocked=r});dbp=null;S=null}};
})();
document.documentElement.dataset.theme=DB.theme();
