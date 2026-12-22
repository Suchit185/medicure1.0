
var db={hospitals:[],doctors:[],patients:[],appts:[],users:[]},pub=[],pubHosp=[],tok=null,me=null,view="home",tab="",msg="",reveal={},qHosp="",authTab="login",authRole="patient",srch="";
function today(){var d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function pad(n){return String(n).padStart(2,"0")}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}




function hosp(id){return db.hospitals.find(function(h){return h.id==id})}
function pat(id){return db.patients.find(function(p){return p.id==id})}
function go(v,t){view=v;tab=t||"";msg="";srch="";render();window.scrollTo(0,0)}
function setTab(t){tab=t;msg="";render()}
function val(id){var e=document.getElementById(id);return e?e.value.trim():""}
function showHow(){go("home");setTimeout(function(){document.getElementById("how").scrollIntoView({behavior:"smooth"})},0)}
function start(r,t){authRole=r;authTab=t;go("auth")}

/* auth */
function setRole(r){authRole=r;if(r=="admin"||r=="doctor")authTab="login";msg="";render()}
function setAuth(t){authTab=t;msg="";render()}





/* patient */
function myPatient(){return db.patients.find(function(x){return x.userId==me.id})}

function docOptions(hid){var d=db.doctors.filter(function(x){return x.hospitalId==hid});return'<option value="">Any available doctor</option>'+d.map(function(x){return'<option value="'+x.id+'">'+esc(x.name)+' · '+esc(x.spec)+'</option>'}).join("")}
function fillDocs(){document.getElementById("bdoc").innerHTML=docOptions(val("bh"))}
function docName(a){var d=db.doctors.find(function(x){return x.id==a.doctorId});return d?d.name:"Any doctor"}
function statBox(a){return'<div class="stats">'+a.map(function(s){return'<div class="stat"><b>'+s[1]+'</b><span>'+s[0]+'</span></div>'}).join("")+'</div>'}


function toggleTheme(){var r=document.documentElement,t=r.getAttribute("data-theme"),dark=t?t=="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;r.setAttribute("data-theme",dark?"light":"dark")}


function note(){return msg?'<p class="'+(msg.indexOf("ok:")==0?"okm":"err")+'">'+esc(msg.replace(/^ok:/,""))+'</p>':""}
function patientView(){
 var p=myPatient(),hs=db.hospitals.filter(function(h){return h.status=="approved"});
 var mine=db.appts.filter(function(a){return a.patientId==p.id}).reverse();
 var cl=mine.find(function(a){return a.status=="called"&&a.date==today()}),nx=mine.find(function(a){return a.status=="booked"&&a.date==today()&&position(a)==0});var h='<h2>Hello, '+esc(p.name)+'</h2>'+(cl?'<div class="alert now">🔔 It’s your turn! Token '+cl.token+' – please go to the doctor.</div>':nx?'<div class="alert">You’re next in line. Token '+nx.token+'.</div>':"")+'<div class="grid"><div class="card"><h3>Your patient ID</h3><div class="tok" style="font-size:2.6rem">'+p.code+'</div><p class="note">Show this ID at the hospital. It is the only thing shown on the public queue board.</p></div>';
 h+='<div class="card"><h3>Book an appointment</h3><label for="bh">Hospital</label><select id="bh" onchange="fillDocs();loadSlots()">'+hs.map(function(x){return'<option value="'+x.id+'">'+esc(x.name)+'</option>'}).join("")+'</select><label for="bdoc">Doctor</label><select id="bdoc">'+docOptions(hs.length?hs[0].id:0)+'</select><label for="bd">Date</label><input id="bd" type="date" min="'+today()+'" value="'+today()+'" onchange="loadSlots()"><label for="bslot">Time slot</label><select id="bslot"></select><label for="br">Reason (optional)</label><input id="br" maxlength="80">'+note()+'<button class="btn full" onclick="book()">Book appointment</button></div></div>';
 h+='<div class="card"><div class="row" style="justify-content:space-between"><h3>My appointments</h3><button class="btn sm ghost" onclick="render()">Refresh</button></div>'+(mine.length?'<div class="tbl"><table><tr><th>Token</th><th>Hospital</th><th>Doctor</th><th>Date</th><th>Status</th><th>People ahead</th><th></th></tr>'+mine.map(function(a){
  return'<tr><td class="tok">'+a.token+'</td><td>'+esc(hosp(a.hospitalId).name)+'</td><td>'+esc(docName(a))+'</td><td>'+a.date+(a.slot?' '+a.slot:"")+'</td><td><span class="tag s-'+a.status+'">'+a.status+'</span></td><td>'+(a.status=="booked"?position(a):"–")+'</td><td>'+(a.status=="booked"?'<button class="btn sm ghost" onclick="cancel('+a.id+')">Cancel</button>':"")+'</td></tr>'}).join("")+'</table></div>':'<p class="note">No appointments yet. Book one above.</p>')+'</div>';
 return h}

/* hospital */

function hQueue(){return db.appts.filter(function(a){return a.hospitalId==me.hid&&a.date==today()&&a.status!="cancelled"}).sort(byTime)}

function toggle(id){reveal[id]=!reveal[id];render()}
function hospitalView(){
 tab=tab||"queue";
 var h='<h2>'+esc(hosp(me.hid).name)+'</h2><div class="tabs">'+[["queue","Today’s queue"],["appts","Appointments"],["pts","Patients"],["docs","Doctors"]].map(function(t){return'<button class="'+(tab==t[0]?"on":"")+'" onclick="setTab(\''+t[0]+'\')">'+t[1]+'</button>'}).join("")+'</div>';
 if(tab=="queue"){var q=hQueue(),c=function(s){return q.filter(function(a){return a.status==s}).length};h+=statBox([["Today",q.length],["Waiting",c("booked")],["Completed",c("completed")],["No-show",c("noshow")]]);
  h+='<div class="card"><div class="row"><button class="btn" onclick="callNext()">Call next patient</button><span class="note">Calling the next patient completes the one currently called.</span></div>'+note()+(q.length?'<div class="tbl"><table><tr><th>Token</th><th>Patient ID</th><th>Doctor</th><th>Status</th><th></th></tr>'+q.map(function(a){var p=pat(a.patientId);
   return'<tr><td class="tok">'+a.token+'<div class="note">'+(a.slot||"")+'</div></td><td><b>'+p.code+'</b>'+(reveal[a.id]?'<div class="note">'+esc(p.name)+' · '+esc(p.phone)+(a.reason?' · '+esc(a.reason):"")+'</div>':"")+'</td><td>'+esc(docName(a))+'</td><td><span class="tag s-'+a.status+'">'+a.status+'</span></td><td><div class="row"><button class="btn sm ghost" onclick="toggle('+a.id+')">'+(reveal[a.id]?"Hide details":"Show details")+'</button>'+(a.status=="called"?'<button class="btn sm" onclick="setStatus('+a.id+',\'completed\')">Mark completed</button><button class="btn sm bad" onclick="setStatus('+a.id+',\'noshow\')">No-show</button>':"")+'</div></td></tr>'}).join("")+'</table></div>':'<p class="note">The queue is empty. Patients appear here when they book for today.</p>')+'</div>'}
 if(tab=="appts"){var all=db.appts.filter(function(a){return a.hospitalId==me.hid}).reverse();
  h+='<div class="card">'+(all.length?'<div class="tbl"><table><tr><th>Date</th><th>Token</th><th>Patient ID</th><th>Status</th><th></th></tr>'+all.map(function(a){return'<tr><td>'+a.date+(a.slot?' '+a.slot:"")+'</td><td class="tok">'+a.token+'</td><td>'+pat(a.patientId).code+'</td><td><span class="tag s-'+a.status+'">'+a.status+'</span></td><td>'+(a.status=="booked"?'<button class="btn sm ghost" onclick="cancel('+a.id+')">Cancel</button>':"")+'</td></tr>'}).join("")+'</table></div>':'<p class="note">No appointments yet.</p>')+'</div>'}
 if(tab=="docs"){var ds=db.doctors.filter(function(d){return d.hospitalId==me.hid});h+='<div class="grid"><div class="card"><h3>Add a doctor</h3><label for="dn">Name</label><input id="dn" placeholder="Dr. Name"><label for="ds">Specialty</label><input id="ds" placeholder="e.g. Cardiology"><label for="de">Doctor login email (optional)</label><input id="de" type="email"><label for="dp">Doctor login password</label><input id="dp" type="password">'+note()+'<button class="btn full" onclick="addDoc()">Add doctor</button></div><div class="card"><h3>Doctors</h3>'+(ds.length?'<div class="tbl"><table><tr><th>Name</th><th>Specialty</th><th></th></tr>'+ds.map(function(d){return'<tr><td>'+esc(d.name)+'</td><td>'+esc(d.spec)+'</td><td><button class="btn sm bad" onclick="delDoc('+d.id+')">Remove</button></td></tr>'}).join("")+'</table></div>':'<p class="note">No doctors yet.</p>')+'</div></div>'}
 if(tab=="pts"){var ids={};db.appts.forEach(function(a){if(a.hospitalId==me.hid)ids[a.patientId]=1});
  var ps=db.patients.filter(function(p){return ids[p.id]&&(!srch||p.code.toLowerCase().indexOf(srch.toLowerCase())>=0)});
  h+='<div class="card"><h3>Patients who booked here</h3><input id="sid" placeholder="Search by patient ID, e.g. P01" style="max-width:280px" oninput="srch=this.value;render(true)" value="'+esc(srch)+'">'+(ps.length?'<div class="tbl"><table><tr><th>ID</th><th>Name</th><th>Phone</th></tr>'+ps.map(function(p){return'<tr><td><b>'+p.code+'</b></td><td>'+esc(p.name)+'</td><td>'+esc(p.phone)+'</td></tr>'}).join("")+'</table></div>':'<p class="note">No matching patients.</p>')+'</div>'}
 return h}

/* admin */


function adminView(){
 tab=tab||"hosp";
 var h='<h2>Admin dashboard</h2>'+statBox([["Hospitals",db.hospitals.length],["Pending approval",db.hospitals.filter(function(x){return x.status=="pending"}).length],["Patients",db.patients.length],["Appointments",db.appts.length]])+'<div class="tabs"><button class="'+(tab=="hosp"?"on":"")+'" onclick="setTab(\'hosp\')">Hospitals</button><button class="'+(tab=="users"?"on":"")+'" onclick="setTab(\'users\')">Users</button><button class="'+(tab=="reports"?"on":"")+'" onclick="setTab(\'reports\')">Reports</button></div>';
 if(tab=="hosp")h+='<div class="card"><div class="tbl"><table><tr><th>Hospital</th><th>Status</th><th>Appointments</th><th></th></tr>'+db.hospitals.map(function(x){return'<tr><td>'+esc(x.name)+'</td><td><span class="tag s-'+x.status+'">'+x.status+'</span></td><td>'+db.appts.filter(function(a){return a.hospitalId==x.id}).length+'</td><td><div class="row">'+(x.status!="approved"?'<button class="btn sm" onclick="hStatus('+x.id+',\'approved\')">Approve</button>':"")+(x.status!="blocked"?'<button class="btn sm bad" onclick="hStatus('+x.id+',\'blocked\')">Block</button>':"")+'</div></td></tr>'}).join("")+'</table></div></div>';
 else if(tab=="reports")h+=reportsView();
 else h+='<div class="card"><div class="tbl"><table><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr>'+db.users.map(function(u){return'<tr><td>'+esc(u.name)+'</td><td>'+esc(u.email)+'</td><td>'+u.role+'</td><td>'+(u.role!="admin"?'<button class="btn sm bad" onclick="delUser('+u.id+')">Remove</button>':"")+'</td></tr>'}).join("")+'</table></div></div>';
 return h}

/* public queue */


/* landing */
function homeView(){
 var td=pub.filter(function(a){return a.status!="cancelled"});
 var w=td.filter(function(a){return a.status=="booked"}).length,dn=td.filter(function(a){return a.status=="completed"}).length;
 var pct=td.length?Math.round(dn/td.length*100):0;
 var nowT=td.find(function(a){return a.status=="called"});
 var next=me&&me.role=="patient"?db.appts.filter(function(a){return a.patientId==myPatient().id&&a.status=="booked"}).sort(function(a,b){return a.date<b.date?-1:1})[0]:null;
 var steps=[["Register","Create your account and get a patient ID like P01."],["Book","Pick a hospital and a date. You receive a token like T01."],["Wait with your token","Your ID joins the queue. Watch your place on the public board."],["See the doctor","The doctor calls your ID, and the visit is marked completed."]];
 return'<div class="wrap"><section class="hero-grid"><div><span class="eyebrow">Care, without the waiting room chaos</span><h1 class="hero">Healthcare that<span>moves with you.</span></h1><p class="lead">One calm place to register, book appointments, and know exactly when it’s your turn.</p><div class="row" style="margin-top:1.6rem;gap:1.2rem"><button class="btn" onclick="start(\'patient\',\'register\')" style="padding:.85rem 1.3rem">Get started →</button><button class="btn text" onclick="go(\'queue\')">View public queue ›</button></div><p class="note" style="margin-top:2rem">For patients, hospitals and admins.</p></div>'+
 '<div class="stage"><svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"><circle cx="190" cy="210" r="150"/><circle cx="190" cy="210" r="105"/><circle cx="190" cy="210" r="60"/><path d="M0 330h120l25-60 40 110 35-80 25 30h155" stroke-opacity=".6" stroke-width="3"/></svg>'+
 '<div class="float a"><div class="row" style="justify-content:space-between"><span class="mini">● Live queue</span><span class="mini">Updated now</span></div><div class="n">'+w+' patient'+(w==1?"":"s")+'</div><div class="bar"><b style="width:'+pct+'%"></b></div><div class="row" style="justify-content:space-between"><span class="mini">Now serving</span><b>'+(nowT?nowT.token:"—")+'</b></div></div>'+
 '<div class="float b"><span class="ico">✓</span><div><div class="mini">YOUR NEXT VISIT</div><b>'+(next?next.date+" · "+next.token:"Book your first visit")+'</b></div></div></div></section>'+
 '<section id="how"><span class="eyebrow">How it works</span><h2>From registration to consultation</h2><div class="steps">'+steps.map(function(s,i){return'<div class="card"><b class="num">'+(i+1)+'</b><h3>'+s[0]+'</h3><p class="note" style="margin:0">'+s[1]+'</p></div>'}).join("")+'</div><div class="card" style="margin-bottom:3rem"><h3>Your privacy on the public board</h3><p class="note" style="margin:0">The public queue shows only patient IDs and token numbers. Names and phone numbers stay with the hospital, and doctors see details only when needed.</p></div></section></div>'}

/* sign in / register */
function authView(){
 var reg=authTab=="register"&&(authRole=="patient"||authRole=="hospital"),R={patient:"Patient",hospital:"Hospital",doctor:"Doctor",admin:"Admin"};
 var f='<div class="authwrap"><div class="auth"><div class="brand" style="cursor:default"><i><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg></i><span>medicure<em>.</em></span></div>';
 f+='<div style="margin-top:1.6rem"><span class="eyebrow" style="text-transform:uppercase;letter-spacing:.06em">'+R[authRole]+' access</span></div><h1>'+(reg?"Create your account.":"Welcome back.")+'</h1><p class="note" style="font-size:1rem;margin:0">'+(reg?"Register to book visits and track your turn.":"Sign in to continue where you left off.")+'</p>';
 f+='<div class="seg" role="tablist">'+["patient","hospital","doctor","admin"].map(function(r){return'<button class="'+(authRole==r?"on":"")+'" onclick="setRole(\''+r+'\')">'+R[r]+'</button>'}).join("")+'</div>';
 if(reg)f+='<label for="rn">'+(authRole=="patient"?"Full name":"Hospital name")+'</label><input id="rn" autocomplete="name">'+(authRole=="patient"?'<label for="rp">Phone (10 digits)</label><input id="rp" inputmode="numeric" maxlength="10">':'');
 f+='<label for="em">Email address</label><input id="em" type="email" autocomplete="email"><label for="pw">Password</label><input id="pw" type="password" onkeydown="if(event.key==\'Enter\')'+(reg?'register()':'login()')+'">'+note();
 f+='<button class="btn full" onclick="'+(reg?'register()':'login()')+'">'+(reg?"Create "+R[authRole]+" account":"Sign in to "+R[authRole])+'</button>';
 if(authRole=="patient"||authRole=="hospital")f+='<p class="note center" style="margin:1.2rem 0 0">'+(reg?'Already have an account? <button class="link" onclick="setAuth(\'login\')">Sign in</button>':'New to Medicure? <button class="link" onclick="setAuth(\'register\')">Create an account</button>')+'</p>';
 f+='</div></div>';
 return f}

/* render */
function render(keep){
 var nav=document.getElementById("nav"),ac=document.getElementById("acct"),a=document.getElementById("app");
 var fid=keep&&document.activeElement?document.activeElement.id:null;
 nav.innerHTML='<button class="'+(view=="home"?"on":"")+'" onclick="go(\'home\')">Overview</button><button class="'+(view=="queue"?"on":"")+'" onclick="go(\'queue\')">Public queue</button><button onclick="showHow()">How it works</button>';
 ac.innerHTML='<button class="btn text sm" onclick="toggleTheme()" aria-label="Toggle dark mode">◐</button>'+(me?'<span>'+esc(me.name)+'</span>'+(view!="dash"?'<button class="btn line sm" onclick="go(\'dash\')">Dashboard</button>':"")+'<button class="btn line sm" onclick="logout()">Log out</button>':'<button class="btn line" onclick="start(\'patient\',\'login\')">Sign in →</button>');
 if(view=="queue")a.innerHTML=queueView();
 else if(view=="dash"&&me)a.innerHTML='<main>'+(me.role=="admin"?adminView():me.role=="hospital"?hospitalView():me.role=="doctor"?doctorView():patientView())+'</main>';
 else if(view=="auth")a.innerHTML=authView();
 else{view="home";a.innerHTML=homeView()}
 if(fid){var e=document.getElementById(fid);if(e){e.focus();try{e.setSelectionRange(e.value.length,e.value.length)}catch(x){}}}
}

/* ===== API layer (talks to the Express + MongoDB backend) ===== */
try{tok=sessionStorage.getItem("medicure_token")}catch(e){}
var M={},R={},C=0;
function N(s){if(!s)return null;if(!M[s]){M[s]=++C;R[C]=s}return M[s]}
function setTok(t){tok=t;try{t?sessionStorage.setItem("medicure_token",t):sessionStorage.removeItem("medicure_token")}catch(e){}}
async function api(path,method,body){
 var headers={"Content-Type":"application/json"};if(tok)headers.Authorization="Bearer "+tok;
 var r=await fetch("/api"+path,{method:method||"GET",headers:headers,body:body?JSON.stringify(body):undefined});
 var j={};try{j=await r.json()}catch(e){}
 if(r.status==401&&tok){setTok(null);me=null}
 if(!r.ok)throw new Error(j.error||"Request failed.");
 return j}
function position(a){return a.ahead||0}
async function loadPublic(){
 try{var r=await api("/public?date="+today());
  pubHosp=r.hospitals.map(function(h){return{id:N(h._id),name:h.name}});
  pub=r.queue.map(function(q){return{hospitalId:N(q.hospitalId),token:q.token,slot:q.slot,patientCode:q.code,status:q.status}})}catch(e){}}
async function loadMine(){
 if(!tok)return;
 try{var b=await api("/bootstrap");
  me={id:N(b.me.id),name:b.me.name,email:b.me.email,role:b.me.role,hid:N(b.me.hid)};
  db={hospitals:b.hospitals.map(function(h){return{id:N(h._id),name:h.name,status:h.status}}),
   doctors:b.doctors.map(function(d){return{id:N(d._id),hospitalId:N(d.hospital),name:d.name,spec:d.spec}}),
   patients:b.patients.map(function(p){return{id:N(p._id),userId:N(p.user),code:p.code,name:p.name,phone:p.phone}}),
   appts:b.appts.map(function(a){return{id:N(a._id),patientId:N(a.patient),hospitalId:N(a.hospital),doctorId:N(a.doctor),date:a.date,slot:a.slot,reason:a.reason,token:a.token,status:a.status,ahead:a.ahead}}),
   users:b.users.map(function(u){return{id:N(u._id),name:u.name,email:u.email,role:u.role}})}}
 catch(e){me=null}}
async function refresh(){await loadPublic();await loadMine();render()}
async function act(fn){try{await fn()}catch(e){msg=e.message}await refresh()}

async function login(){
 try{var r=await api("/auth/login","POST",{role:authRole,email:val("em"),password:val("pw")});setTok(r.token);msg="";await refresh();go("dash")}
 catch(e){msg=e.message;render()}}
async function register(){
 var body={role:authRole,name:val("rn"),email:val("em"),password:val("pw"),phone:val("rp")};
 try{var r=await api("/auth/register","POST",body);
  if(r.token){setTok(r.token);await refresh();go("dash")}
  else{authTab="login";msg="ok:Account created. An admin must approve your hospital before you can sign in.";render()}}
 catch(e){msg=e.message;render()}}
function logout(){setTok(null);me=null;db={hospitals:[],doctors:[],patients:[],appts:[],users:[]};go("home")}
function book(){var hid=val("bh"),dc=val("bdoc");
 act(async function(){var r=await api("/appointments","POST",{hospitalId:R[hid],doctorId:dc?R[dc]:null,date:val("bd"),slot:val("bslot"),reason:val("br")});msg="ok:Booked. Your token is "+r.token+"."})}
function cancel(id){act(function(){return api("/appointments/"+R[id]+"/cancel","POST")})}
function setStatus(id,s){act(function(){return api("/appointments/"+R[id]+"/status","POST",{status:s})})}
function callNext(){msg="";act(function(){return api("/queue/call-next","POST",{date:today()})})}
function addDoc(){act(async function(){await api("/doctors","POST",{name:val("dn"),spec:val("ds"),email:val("de"),password:val("dp")});msg="ok:Doctor added."})}
function delDoc(id){act(function(){return api("/doctors/"+R[id],"DELETE")})}
function hStatus(id,s){act(function(){return api("/hospitals/"+R[id]+"/status","POST",{status:s})})}
function delUser(id){act(function(){return api("/users/"+R[id],"DELETE")})}

function queueView(){
 var hs=pubHosp;if(!qHosp&&hs.length)qHosp=hs[0].id;
 var q=pub.filter(function(a){return a.hospitalId==qHosp&&(a.status=="booked"||a.status=="called")}).sort(byTime);
 var now=q.find(function(a){return a.status=="called"}),wait=q.filter(function(a){return a.status=="booked"});
 return'<main><span class="eyebrow">Live, updated every few seconds</span><h1 style="font-size:2.6rem">Public queue</h1><div class="card"><label for="qh" style="margin-top:0">Hospital</label><select id="qh" onchange="qHosp=+this.value;render()">'+hs.map(function(h){return'<option value="'+h.id+'"'+(h.id==qHosp?" selected":"")+'>'+esc(h.name)+'</option>'}).join("")+'</select></div>'+
 '<div class="board"><small>Now serving</small><div class="now">'+(now?now.token:"—")+'</div><div>'+(now?"Patient "+now.patientCode:"Waiting for the doctor")+'</div><div class="chips">'+wait.map(function(a){return'<div class="chip"><b>'+a.token+'</b>'+a.patientCode+'</div>'}).join("")+'</div>'+(wait.length?"":'<p><small>No one else is waiting.</small></p>')+'</div><p class="note">This board shows only tokens and patient IDs. Names and phone numbers are never displayed.</p></main>'}

refresh();
setInterval(function(){if(view=="queue"||view=="home")loadPublic().then(function(){render()})},5000);

/* ===== slots, doctor view, reports ===== */
function byTime(a,b){var x=(a.slot||"")+a.token,y=(b.slot||"")+b.token;return x<y?-1:1}
async function loadSlots(){
 var el=document.getElementById("bslot");if(!el)return;
 var hid=val("bh"),d=val("bd");if(!hid||!d){el.innerHTML="";return}
 try{var r=await api("/slots?hospitalId="+R[hid]+"&date="+d);
  el.innerHTML=r.slots.map(function(x){return'<option value="'+x.time+'"'+(x.left<1?" disabled":"")+'>'+x.time+(x.left<1?" (full)":" · "+x.left+" left")+'</option>'}).join("")}
 catch(e){el.innerHTML='<option value="">Unavailable</option>'}}
var _render=render;
render=function(k){_render(k);if(view=="dash"&&me&&me.role=="patient")loadSlots()};

function doctorView(){
 var q=hQueue(),c=function(s){return q.filter(function(a){return a.status==s}).length};
 var h='<h2>'+esc(me.name)+'</h2><p class="note" style="margin-top:-.4rem">'+esc(hosp(me.hid).name)+' · your queue for today</p>'+statBox([["Today",q.length],["Waiting",c("booked")],["Completed",c("completed")],["No-show",c("noshow")]]);
 h+='<div class="card"><div class="row"><button class="btn" onclick="callNext()">Call next patient</button></div>'+note()+(q.length?'<div class="tbl"><table><tr><th>Token</th><th>Patient ID</th><th>Status</th><th></th></tr>'+q.map(function(a){var p=pat(a.patientId);
  return'<tr><td class="tok">'+a.token+'<div class="note">'+(a.slot||"")+'</div></td><td><b>'+p.code+'</b>'+(reveal[a.id]?'<div class="note">'+esc(p.name)+' · '+esc(p.phone)+(a.reason?' · '+esc(a.reason):"")+'</div>':"")+'</td><td><span class="tag s-'+a.status+'">'+a.status+'</span></td><td><div class="row"><button class="btn sm ghost" onclick="toggle('+a.id+')">'+(reveal[a.id]?"Hide details":"Show details")+'</button>'+(a.status=="called"?'<button class="btn sm" onclick="setStatus('+a.id+',\'completed\')">Mark completed</button><button class="btn sm bad" onclick="setStatus('+a.id+',\'noshow\')">No-show</button>':"")+'</div></td></tr>'}).join("")+'</table></div>':'<p class="note">No patients are assigned to you today.</p>')+'</div>';
 return h}

function reportsView(){
 var ap=db.appts,days=[];
 for(var i=6;i>=0;i--){var d=new Date();d.setDate(d.getDate()-i);days.push(d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()))}
 var cnt=days.map(function(d){return ap.filter(function(a){return a.date==d}).length}),mx=Math.max.apply(null,cnt.concat([1]));
 var st=function(s){return ap.filter(function(a){return a.status==s}).length};
 var h=statBox([["Total bookings",ap.length],["Completed",st("completed")],["No-show",st("noshow")],["Cancelled",st("cancelled")]]);
 h+='<div class="card"><div class="row" style="justify-content:space-between"><h3>Bookings, last 7 days</h3><button class="btn sm ghost" onclick="exportCsv()">Export CSV</button></div><div style="display:flex;gap:.6rem;align-items:flex-end;height:150px">'+days.map(function(d,i){return'<div style="flex:1;text-align:center"><div class="note">'+cnt[i]+'</div><div style="background:var(--brand);height:'+Math.round(cnt[i]/mx*100)+'px;border-radius:4px 4px 0 0;min-height:2px"></div><div class="mini">'+d.slice(5)+'</div></div>'}).join("")+'</div></div>';
 h+='<div class="card"><h3>By hospital</h3><div class="tbl"><table><tr><th>Hospital</th><th>Total</th><th>Completed</th><th>No-show</th><th>Cancelled</th><th>Completion</th></tr>'+db.hospitals.map(function(x){var l=ap.filter(function(a){return a.hospitalId==x.id}),t=function(s){return l.filter(function(a){return a.status==s}).length},done=t("completed");return'<tr><td>'+esc(x.name)+'</td><td>'+l.length+'</td><td>'+done+'</td><td>'+t("noshow")+'</td><td>'+t("cancelled")+'</td><td>'+(l.length?Math.round(done/l.length*100)+"%":"–")+'</td></tr>'}).join("")+'</table></div></div>';
 return h}
function exportCsv(){
 var rows=[["Date","Slot","Token","Hospital","Patient ID","Status"]].concat(db.appts.map(function(a){return[a.date,a.slot||"",a.token,hosp(a.hospitalId).name,pat(a.patientId).code,a.status]}));
 var csv=rows.map(function(r){return r.map(function(v){return'"'+String(v).replace(/"/g,'""')+'"'}).join(",")}).join("\n");
 var l=document.createElement("a");l.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));l.download="medicure-report.csv";l.click()}
