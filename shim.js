/* Kitchen Board — family sync layer.
   Shared data (events, birthdays, list, recipes, orders, photos) lives in the family's own
   Firebase project and updates live on every signed-in device. Weather is fetched locally. */
(function(){
  var CFG=window.KB_FIREBASE||null, LAT=32.67, LON=-97.65;
  var LOCAL={weather:1,feed:1,photoCopies:1};
  var urls={}; window.__kbUrls=urls;
  var fs=null, auth=null, fbReady=false;

  function clone(o){return o==null?o:JSON.parse(JSON.stringify(o))}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}
  function onBody(fn){if(document.body)fn();else document.addEventListener("DOMContentLoaded",fn)}
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}

  /* ---------- Look for the overlays this file adds ---------- */
  var css=
  ".kbo{position:fixed;top:0;right:0;bottom:0;left:0;z-index:100;display:flex;align-items:center;justify-content:center;overflow:auto;"+
    "padding:max(24px,env(safe-area-inset-top,0px)) max(20px,env(safe-area-inset-right,0px)) max(24px,env(safe-area-inset-bottom,0px)) max(20px,env(safe-area-inset-left,0px));"+
    "background:radial-gradient(900px 600px at 15% 0%,rgba(90,169,255,.18),transparent 60%),radial-gradient(800px 600px at 100% 100%,rgba(155,120,255,.14),transparent 60%),#07090D;color:#EEF2F7;"+
    "font:17px/1.45 -apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',sans-serif}"+
  ".kbo.dim{background:rgba(4,6,9,.72)}"+
  ".kbcard{width:100%;max-width:460px;border-radius:26px;padding:30px 28px;border:1px solid rgba(255,255,255,.10);"+
    "background:linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.03)) ,#0E1218;box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 30px 80px rgba(0,0,0,.45)}"+
  ".kbcard.wide{max-width:560px}"+
  ".kbmark{width:52px;height:52px;border-radius:16px;margin-bottom:18px;background:linear-gradient(135deg,#5AA9FF,#5EE6D0);display:grid;place-items:center;color:#06111C;font-weight:800;font-size:22px;letter-spacing:-.04em}"+
  ".kbh{font-size:28px;font-weight:700;letter-spacing:-.025em;margin:0 0 6px}"+
  ".kbh2{font-size:20px;font-weight:700;letter-spacing:-.015em;margin:0 0 6px}"+
  ".kbp{color:#93A0B0;margin:0 0 20px}"+
  ".kbf{display:flex;flex-direction:column;gap:12px}"+
  ".kbf label{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#93A0B0}"+
  ".kbin{font:inherit;font-size:17px;padding:14px 16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#EEF2F7;width:100%;box-sizing:border-box}"+
  ".kbin:focus{outline:none;border-color:#5AA9FF;box-shadow:0 0 0 3px rgba(90,169,255,.25)}"+
  ".kbrow{display:flex;gap:10px;flex-wrap:wrap;align-items:center}"+
  ".kbbtn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;font:inherit;font-weight:650;font-size:16px;padding:14px 20px;border-radius:14px;border:0;cursor:pointer;"+
    "background:linear-gradient(135deg,#5AA9FF,#5EE6D0);color:#06111C}"+
  ".kbbtn.full{width:100%}"+
  ".kbbtn.ghost{background:rgba(255,255,255,.06);color:#EEF2F7;border:1px solid rgba(255,255,255,.12)}"+
  ".kbbtn.quiet{background:transparent;color:#93A0B0;padding:10px 4px}"+
  ".kbbtn:disabled{opacity:.55}"+
  ".kbbtn input[type=file]{position:absolute;top:0;left:0;width:100%;height:100%;opacity:0;cursor:pointer}"+
  ".kbmsg{margin:14px 0 0;min-height:1.45em;font-size:15px;color:#F6B957}"+
  ".kbmsg.ok{color:#5EE6D0}.kbmsg.err{color:#FF9F7A}"+
  ".kbsec{padding-top:20px;margin-top:20px;border-top:1px solid rgba(255,255,255,.08)}"+
  ".kbwho{display:flex;align-items:center;gap:12px;margin-bottom:4px}"+
  ".kbav{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:700;background:rgba(90,169,255,.18);color:#9CCBFF}"+
  ".kbsync{display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:#93A0B0}"+
  ".kbsync i{width:8px;height:8px;border-radius:50%;background:#5EE6D0;box-shadow:0 0 0 3px rgba(94,230,208,.18)}"+
  ".kbsync.off i{background:#F6B957;box-shadow:0 0 0 3px rgba(246,185,87,.18)}";
  onBody(function(){var s=el("style");s.textContent=css;document.head.appendChild(s)});

  /* ---------- Local-only store (weather etc.) ---------- */
  var mem={}, subs=[], META={fromCache:false,hasPendingWrites:false};
  function snapDoc(c,id){var d=mem[c]&&mem[c][id];return {id:id,exists:!!d,data:function(){return d?clone(d):undefined},metadata:META}}
  function snapCol(c){var m=mem[c]||{},docs=Object.keys(m).sort().map(function(i){return snapDoc(c,i)});return {docs:docs,size:docs.length,empty:!docs.length,metadata:META,docChanges:function(){return []}}}
  function notify(c){setTimeout(function(){subs.slice().forEach(function(s){if(s.c!==c)return;try{s.fn(s.id==null?snapCol(c):snapDoc(c,s.id))}catch(e){console.error(e)}})},0)}
  function lcol(c){if(!mem[c])mem[c]={};return mem[c]}
  function ldoc(c,id){return {id:id,
    get:function(){return Promise.resolve(snapDoc(c,id))},
    set:function(d){lcol(c)[id]=clone(d);notify(c);return Promise.resolve()},
    update:function(d){var m=lcol(c);m[id]=m[id]||{};Object.keys(d).forEach(function(k){m[id][k]=clone(d[k])});notify(c);return Promise.resolve()},
    "delete":function(){delete lcol(c)[id];notify(c);return Promise.resolve()},
    onSnapshot:function(fn){var s={c:c,id:id,fn:fn};subs.push(s);setTimeout(function(){fn(snapDoc(c,id))},0);return function(){subs.splice(subs.indexOf(s),1)}}}}
  function lcolRef(c){var q={doc:function(id){return ldoc(c,id||String(Math.random()).slice(2))},add:function(d){var r=ldoc(c,String(Math.random()).slice(2));return r.set(d).then(function(){return r})},
    get:function(){return Promise.resolve(snapCol(c))},onSnapshot:function(fn){var s={c:c,id:null,fn:fn};subs.push(s);setTimeout(function(){fn(snapCol(c))},0);return function(){subs.splice(subs.indexOf(s),1)}},
    where:function(){return q},orderBy:function(){return q},limit:function(){return q}};return q}

  /* ---------- Photos: stored in the family database, shown as local picture links ---------- */
  var photoWatchers=[], photosLoaded=false, photosLoadedP, resolvePhotos;
  photosLoadedP=new Promise(function(r){resolvePhotos=r});
  function b64ToBlob(b64,type){var bin=atob(b64),n=bin.length,a=new Uint8Array(n);for(var i=0;i<n;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:type||"image/jpeg"})}
  function blobToB64(b){return new Promise(function(res){var r=new FileReader();r.onload=function(){var s=String(r.result),i=s.indexOf(",");res(i>=0?s.slice(i+1):"")};r.onerror=function(){res("")};r.readAsDataURL(b)})}
  function watchPhotos(){
    fs.collection("photoData").onSnapshot(function(s){var changed=false;
      s.docChanges().forEach(function(ch){var id=ch.doc.id;
        if(ch.type==="removed"){if(urls[id]){try{URL.revokeObjectURL(urls[id])}catch(e){}delete urls[id];changed=true}return}
        var d=ch.doc.data();if(!d||!d.d)return;if(urls[id])try{URL.revokeObjectURL(urls[id])}catch(e){}
        try{urls[id]=URL.createObjectURL(b64ToBlob(d.d,d.type));changed=true}catch(e){}});
      if(!photosLoaded){photosLoaded=true;resolvePhotos()}
      if(changed)photoWatchers.forEach(function(w){w()})},function(e){console.warn("photos",e);if(!photosLoaded){photosLoaded=true;resolvePhotos()}})}
  /* shrink a picture until it fits comfortably in one database record */
  function fitPhoto(blob){return new Promise(function(res){
    var u=URL.createObjectURL(blob),img=new Image();
    img.onload=function(){var max=1600,q=.82;
      function attempt(){var s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement("canvas");
        c.width=Math.round(img.naturalWidth*s);c.height=Math.round(img.naturalHeight*s);c.getContext("2d").drawImage(img,0,0,c.width,c.height);
        c.toBlob(function(b){if(!b){URL.revokeObjectURL(u);res(blob);return}
          if(b.size>650000&&max>700){max=Math.round(max*.8);q=Math.max(.6,q-.06);attempt()}else{URL.revokeObjectURL(u);res(b)}},"image/jpeg",q)}
      attempt()};
    img.onerror=function(){URL.revokeObjectURL(u);res(blob)};img.src=u})}
  function newHex(){var s="";for(var i=0;i<32;i++)s+=Math.floor(Math.random()*16).toString(16);return s}
  var assets={
    upload:function(blob){var id=newHex();return fitPhoto(blob).then(function(b){return blobToB64(b).then(function(d){
      if(d.length>1000000)throw {code:"too_large"};
      return fs.collection("photoData").doc(id).set({d:d,type:"image/jpeg",createdAt:new Date().toISOString()}).then(function(){
        if(!urls[id])urls[id]=URL.createObjectURL(b);return {id:id,url:urls[id],sizeBytes:b.size,contentType:"image/jpeg"}})})})},
    list:function(){return photosLoadedP.then(function(){return {assets:Object.keys(urls).map(function(id){return {id:id,url:urls[id]}}),usage:{}}})},
    "delete":function(id){return fs.collection("photoData").doc(id)["delete"]()}
  };

  /* ---------- The database the board talks to ---------- */
  var PHOTO_COLLS={recipes:1,photos:1};
  /* A saved copy that the server confirms unchanged never gets a second callback, so don't make the board wait for one. */
  function live(s){return {docs:s.docs,size:s.size,empty:s.empty,forEach:function(f){return s.forEach(f)},
    docChanges:function(){return s.docChanges()},metadata:{fromCache:false,hasPendingWrites:!!(s.metadata&&s.metadata.hasPendingWrites)}}}
  var STAMP={events:1,list:1,orders:1,recipes:1,birthdays:1,photos:1};
  function stamp(d){var u=auth&&auth.currentUser;if(!u||!d||typeof d!=="object")return d;var o={};Object.keys(d).forEach(function(k){o[k]=d[k]});
    if(!o.by)o.by=(u.email||"").toLowerCase();if(!o.byAt)o.byAt=new Date().toISOString();return o}
  function wrapCol(path){var ref=fs.collection(path);
    if(!PHOTO_COLLS[path]&&!STAMP[path])return ref;
    var w=Object.create(ref);
    ["doc","get","where","orderBy","limit"].forEach(function(k){w[k]=function(){return ref[k].apply(ref,arguments)}});
    w.onSnapshot=function(fn,err){return ref.onSnapshot(function(s){fn(live(s))},err)};
    w.add=function(d){return ref.add(STAMP[path]?stamp(d):d)};
    if(!PHOTO_COLLS[path])return w;
    w.onSnapshot=function(fn,err){var last=null,unsub,stopped=false;
      function deliver(){if(last&&!stopped)try{fn(last)}catch(e){console.error(e)}}
      photoWatchers.push(deliver);
      photosLoadedP.then(function(){if(stopped)return;unsub=ref.onSnapshot(function(s){last=live(s);deliver()},err)});
      return function(){stopped=true;var i=photoWatchers.indexOf(deliver);if(i>=0)photoWatchers.splice(i,1);if(unsub)unsub()}};
    return w}
  var db={
    doc:function(p){var c=p.split("/")[0];if(LOCAL[c]){var a=p.split("/");return ldoc(a[0],a[1])}return fs.doc(p)},
    collection:function(p){if(LOCAL[p])return lcolRef(p);return wrapCol(p)}
  };

  /* ---------- Sign in ---------- */
  var signedIn, resolveSignedIn; signedIn=new Promise(function(r){resolveSignedIn=r});
  var loginBox=null;
  function friendly(e){var c=(e&&e.code)||"";
    if(/wrong-password|invalid-credential|invalid-login|user-not-found|invalid-email/.test(c))return "That email and password don't match. Try again, or tap Forgot password.";
    if(/too-many-requests/.test(c))return "Too many tries. Wait a few minutes, or reset the password.";
    if(/network/.test(c))return "No internet connection. Check the Wi-Fi and try again.";
    if(/permission/.test(c))return "This account isn't on the family list yet. Ask Brad to add it.";
    return "Couldn't sign in. Try again.";}
  function showLogin(){
    if(loginBox)return;
    loginBox=el("div","kbo");
    loginBox.innerHTML='<form class="kbcard" id="kbLogin" autocomplete="on">'+
      '<div class="kbmark">KB</div><h1 class="kbh">Kitchen Board</h1><p class="kbp">Sign in to see the family calendar, lists and recipes. Changes show up on every device right away.</p>'+
      '<div class="kbf"><label>Email<input class="kbin" id="kbEmail" type="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>'+
      '<label>Password<input class="kbin" id="kbPass" type="password" autocomplete="current-password" required></label>'+
      '<button class="kbbtn full" id="kbGo" type="submit">Sign in</button>'+
      '<button class="kbbtn quiet" id="kbForgot" type="button">Forgot password?</button></div>'+
      '<p class="kbmsg" id="kbLMsg" role="status"></p></form>';
    document.body.appendChild(loginBox);
    var m=loginBox.querySelector("#kbLMsg");function msg(t,cls){m.className="kbmsg"+(cls?" "+cls:"");m.textContent=t}
    loginBox.querySelector("#kbLogin").addEventListener("submit",function(e){e.preventDefault();
      var em=loginBox.querySelector("#kbEmail").value.trim(),pw=loginBox.querySelector("#kbPass").value,b=loginBox.querySelector("#kbGo");
      b.disabled=true;msg("Signing in…");
      auth.signInWithEmailAndPassword(em,pw).then(function(){msg("")},function(err){b.disabled=false;msg(friendly(err),"err")})});
    loginBox.querySelector("#kbForgot").addEventListener("click",function(){var em=loginBox.querySelector("#kbEmail").value.trim();
      if(!em){msg("Type your email first, then tap Forgot password.","err");return}
      auth.sendPasswordResetEmail(em).then(function(){msg("Check your email for a link to set a new password.","ok")},function(err){msg(friendly(err),"err")})})}
  function hideLogin(){if(loginBox){loginBox.parentNode.removeChild(loginBox);loginBox=null}}
  function notConfigured(){onBody(function(){var o=el("div","kbo");o.innerHTML='<div class="kbcard"><div class="kbmark">KB</div><h1 class="kbh">Almost ready</h1>'+
    '<p class="kbp" style="margin:0">This board isn\'t connected to your family\'s Firebase yet. Upload the firebase-config.js file Claude made for you, then reopen the app.</p></div>';document.body.appendChild(o)})}

  /* ---------- Start up ---------- */
  if(!CFG||!window.firebase||!CFG.apiKey||/PASTE/.test(CFG.apiKey)){notConfigured()}
  else{
    try{
      firebase.initializeApp(CFG);auth=firebase.auth();fs=firebase.firestore();
      try{fs.settings({ignoreUndefinedProperties:true,merge:true})}catch(e){}
      try{fs.enablePersistence({synchronizeTabs:true})["catch"](function(){})}catch(e){}
      fbReady=true;
    }catch(e){console.error(e);notConfigured()}
  }
  if(fbReady){
    var started=false;
    auth.onAuthStateChanged(function(u){
      if(!u){onBody(showLogin);return}
      hideLogin();
      if(!started){started=true;watchPhotos();resolveSignedIn(u);
        fs.doc("meta/setup").get().then(function(s){if(!s.exists)onBody(showSetup)},function(e){if(e&&/permission/.test(e.code||""))onBody(function(){showLogin();var m=document.getElementById("kbLMsg");if(m){m.className="kbmsg err";m.textContent=friendly(e)}auth.signOut()})});
        onBody(addSettingsButton)}
      else if(window.__kbUser&&window.__kbUser.uid!==u.uid){location.reload()}
      window.__kbUser=u});
  }

  /* ---------- Live weather (Open-Meteo) + alerts (National Weather Service) ---------- */
  var DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  function wxText(c){c=+c;
    if(c===0)return "Sunny";if(c===1)return "Mostly sunny";if(c===2)return "Partly cloudy";if(c===3)return "Overcast";
    if(c===45||c===48)return "Fog";if(c>=51&&c<=57)return "Drizzle";if(c>=61&&c<=67)return "Rain";
    if(c>=71&&c<=77)return "Snow, cloudy";if(c>=80&&c<=82)return "Rain showers";if(c===85||c===86)return "Snow showers, cloudy";
    if(c>=95)return "Thunderstorms";return "Cloudy"}
  function getAlert(){return fetch("https://api.weather.gov/alerts/active?point="+LAT+","+LON,{headers:{Accept:"application/geo+json"}})
    .then(function(r){return r.ok?r.json():null}).then(function(j){var f=j&&j.features&&j.features[0];
      if(!f||!f.properties)return "";var p=f.properties,t=p.event||"Weather alert";
      if(p.ends||p.expires){var e=new Date(p.ends||p.expires),h=e.getHours();t+=" until "+((h%12)||12)+":"+(e.getMinutes()<10?"0":"")+e.getMinutes()+(h<12?" am":" pm")}
      return t})["catch"](function(){return ""})}
  function fetchWx(){
    var u="https://api.open-meteo.com/v1/forecast?latitude="+LAT+"&longitude="+LON+"&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timezone=America%2FChicago&forecast_days=6";
    Promise.all([fetch(u).then(function(r){if(!r.ok)throw new Error("weather "+r.status);return r.json()}),getAlert()]).then(function(res){
      var j=res[0],d=j.daily||{},days=[];
      for(var i=0;i<(d.time||[]).length&&days.length<5;i++){var p=d.time[i].split("-"),dt=new Date(+p[0],p[1]-1,+p[2]);
        days.push({label:i===0?"Today":DAYS[dt.getDay()],high:Math.round(d.temperature_2m_max[i]),low:Math.round(d.temperature_2m_min[i]),cond:wxText(d.weather_code[i])})}
      return ldoc("weather","now").set({updatedAt:new Date().toISOString(),place:"Annetta, TX",
        tempF:j.current?Math.round(j.current.temperature_2m):null,condition:j.current?wxText(j.current.weather_code):"",alert:res[1]||"",days:days})
    })["catch"](function(e){console.warn("Weather update failed",e)})}
  fetchWx();setInterval(fetchWx,30*60*1000);
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"){var w=mem.weather&&mem.weather.now;
    if(!w||!w.updatedAt||Date.now()-new Date(w.updatedAt)>30*60*1000)fetchWx()}});

  /* ---------- First sign-in: bring over the data file ---------- */
  var COLLS=["events","birthdays","list","recipes","orders","photos"];
  function writeAll(coll,docs,msg){var ids=Object.keys(docs||{}),i=0;
    function chunk(){if(i>=ids.length)return Promise.resolve();var b=fs.batch(),n=0;
      while(i<ids.length&&n<400){b.set(fs.collection(coll).doc(ids[i]),docs[ids[i]]);i++;n++}
      return b.commit().then(chunk)}
    msg("Saving "+coll+"…");return chunk()}
  function importData(text,msg){
    var data;try{data=JSON.parse(text)}catch(e){msg("That isn't a Kitchen Board data file. Pick kitchen-board-data.json.","err");return Promise.resolve(false)}
    if(!data||!data.collections){msg("That isn't a Kitchen Board data file. Pick kitchen-board-data.json.","err");return Promise.resolve(false)}
    var ids=Object.keys(data.photos||{}),i=0;
    function nextPhoto(){if(i>=ids.length)return Promise.resolve();var id=ids[i++];msg("Uploading photo "+i+" of "+ids.length+"…");
      var d=data.photos[id];if(!d||d.length>1000000)return nextPhoto();
      return fs.collection("photoData").doc(id).set({d:d,type:"image/jpeg",createdAt:new Date().toISOString()}).then(nextPhoto)}
    var c=data.collections,chain=Promise.resolve();
    COLLS.forEach(function(k){if(c[k])chain=chain.then(function(){return writeAll(k,c[k],msg)})});
    return chain.then(nextPhoto).then(function(){return fs.doc("meta/setup").set({done:true,at:new Date().toISOString(),by:(auth.currentUser&&auth.currentUser.email)||""})})
      .then(function(){msg("All set. Opening the board…","ok");setTimeout(function(){location.reload()},700);return true},
        function(e){msg("Upload stopped: "+((e&&e.message)||e)+". Check the Wi-Fi and pick the file again. Nothing is lost.","err");return false})}
  function readFile(input,msg){var f=input.files&&input.files[0];if(!f)return;msg("Reading the file…");
    var r=new FileReader();r.onload=function(){importData(String(r.result),msg)};r.onerror=function(){msg("Couldn't read that file. Try picking it again.","err")};r.readAsText(f)}
  function showSetup(){
    var o=el("div","kbo");
    o.innerHTML='<div class="kbcard"><div class="kbmark">KB</div><h1 class="kbh">Welcome to the family board</h1>'+
      '<p class="kbp">Load your data file to bring over the recipes, birthdays, grocery list and photos. Do this once, on one device. After that everyone sees the same board.</p>'+
      '<div class="kbrow"><span class="kbbtn">Load data file<input id="kbImport" type="file" accept=".json,application/json"></span>'+
      '<button class="kbbtn ghost" id="kbEmpty" type="button">Start empty</button></div><p class="kbmsg" id="kbMsg" role="status"></p></div>';
    document.body.appendChild(o);
    var m=o.querySelector("#kbMsg");function msg(t,cls){m.className="kbmsg"+(cls?" "+cls:"");m.textContent=t}
    o.querySelector("#kbImport").addEventListener("change",function(){readFile(this,msg)});
    o.querySelector("#kbEmpty").addEventListener("click",function(){fs.doc("meta/setup").set({done:true,at:new Date().toISOString()}).then(function(){o.parentNode.removeChild(o)})})}

  /* ---------- Family calendar sync (Apple public calendar through the family's relay link) ---------- */
  function p2(n){return (n<10?"0":"")+n}
  function isoD(d){return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())}
  function unfold(t){return t.replace(/\r\n/g,"\n").replace(/\n[ \t]/g,"").split("\n")}
  function unesc(s){return (s||"").replace(/\\n/gi," ").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\").trim()}
  function parseDT(v,params){ /* returns {d:Date (local), allDay:bool} */
    if(!v)return null;var m=v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);if(!m)return null;
    if(!m[4]||/VALUE=DATE(?!-)/.test(params||""))return {d:new Date(+m[1],m[2]-1,+m[3]),allDay:true};
    if(m[7])return {d:new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))),allDay:false};
    return {d:new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0)),allDay:false}}
  function parseICS(text){
    var lines=unfold(text),evs=[],cur=null;
    lines.forEach(function(l){
      if(l==="BEGIN:VEVENT"){cur={exdates:{}};return}
      if(l==="END:VEVENT"){if(cur)evs.push(cur);cur=null;return}
      if(!cur)return;var i=l.indexOf(":");if(i<0)return;
      var left=l.slice(0,i),val=l.slice(i+1),semi=left.indexOf(";"),name=(semi<0?left:left.slice(0,semi)).toUpperCase(),params=semi<0?"":left.slice(semi+1);
      if(name==="SUMMARY")cur.title=unesc(val);
      else if(name==="UID")cur.uid=val;
      else if(name==="STATUS")cur.status=val.toUpperCase();
      else if(name==="DTSTART")cur.start=parseDT(val,params);
      else if(name==="DTEND")cur.end=parseDT(val,params);
      else if(name==="RRULE")cur.rrule=val;
      else if(name==="RECURRENCE-ID")cur.recur=parseDT(val,params);
      else if(name==="EXDATE")val.split(",").forEach(function(x){var p=parseDT(x,params);if(p)cur.exdates[isoD(p.d)]=1})});
    return evs}
  var BYDAY={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
  function occurrences(ev,from,to){ /* start Dates of each occurrence within [from,to] */
    var s=ev.start.d,out=[];
    if(!ev.rrule){if(s<=to&&s>=from)out.push(s);else if(ev.start.allDay&&ev.end&&ev.end.d>from&&s<from)out.push(s);return out}
    var r={};ev.rrule.split(";").forEach(function(kv){var a=kv.split("=");r[a[0].toUpperCase()]=a[1]});
    var freq=r.FREQ,iv=Math.max(1,+(r.INTERVAL||1)),count=r.COUNT?+r.COUNT:Infinity,until=r.UNTIL?parseDT(r.UNTIL,"").d:null;
    if(until&&until.getHours()===0&&until.getMinutes()===0&&!/T/.test(r.UNTIL))until=new Date(until.getFullYear(),until.getMonth(),until.getDate(),23,59,59);
    var days=r.BYDAY?r.BYDAY.split(",").map(function(x){return BYDAY[x.slice(-2)]}).filter(function(x){return x!=null}):null;
    var n=0,guard=0,base=new Date(s);
    function emit(d){if(until&&d>until)return false;n++;if(n>count)return false;if(d>=from&&d<=to&&!ev.exdates[isoD(d)])out.push(new Date(d));return d<=to}
    if(freq==="WEEKLY"){
      if(!days)days=[s.getDay()];
      var wk=new Date(s);wk.setDate(wk.getDate()-wk.getDay());
      if(count===Infinity){var gap=Math.floor((from-wk)/(864e5*7*iv))-1;if(gap>0)wk.setDate(wk.getDate()+gap*7*iv)}
      while(guard++<2000){var go=true;
        for(var k=0;k<7&&go;k++){if(days.indexOf(k)<0)continue;var d=new Date(wk.getFullYear(),wk.getMonth(),wk.getDate()+k,s.getHours(),s.getMinutes());
          if(d<s)continue;go=emit(d)}
        if(!go)break;wk.setDate(wk.getDate()+7*iv)}
    }else if(freq==="DAILY"||freq==="MONTHLY"||freq==="YEARLY"){
      var d=new Date(base);
      if(freq==="DAILY"&&count===Infinity){var g2=Math.floor((from-d)/(864e5*iv))-1;if(g2>0)d.setDate(d.getDate()+g2*iv)}
      if(freq==="YEARLY"&&count===Infinity){var g3=from.getFullYear()-s.getFullYear()-1;if(g3>0){guard=Math.floor(g3/iv);d=new Date(s.getFullYear()+iv*guard,s.getMonth(),s.getDate(),s.getHours(),s.getMinutes())}}
      if(freq==="MONTHLY"&&count===Infinity){var g4=(from.getFullYear()-s.getFullYear())*12+from.getMonth()-s.getMonth()-1;if(g4>0){guard=Math.floor(g4/iv);d=new Date(s.getFullYear(),s.getMonth()+iv*guard,s.getDate(),s.getHours(),s.getMinutes())}}
      while(guard++<3000){if(!emit(d))break;
        if(freq==="DAILY")d.setDate(d.getDate()+iv);
        else if(freq==="MONTHLY")d=new Date(s.getFullYear(),s.getMonth()+iv*(guard),s.getDate(),s.getHours(),s.getMinutes());
        else d=new Date(s.getFullYear()+iv*guard,s.getMonth(),s.getDate(),s.getHours(),s.getMinutes())}
    }else if(s>=from&&s<=to)out.push(s);
    return out}
  function icsToEvents(text){
    var evs=parseICS(text),now=new Date(),from=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1),to=new Date(now.getFullYear(),now.getMonth(),now.getDate()+90,23,59);
    var overridden={},out={};
    evs.forEach(function(e){if(e.recur&&e.uid)overridden[e.uid+"|"+isoD(e.recur.d)]=1});
    evs.forEach(function(e){
      if(!e.start||!e.title)return;
      var occ=e.recur?((e.start.d>=from&&e.start.d<=to)?[e.start.d]:[]):occurrences(e,from,to);
      occ.forEach(function(d){
        if(!e.recur&&e.uid&&overridden[e.uid+"|"+isoD(d)])return;
        if(e.status==="CANCELLED")return;
        var span=1,title=e.title,MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        if(e.start.allDay&&e.end){span=Math.round((e.end.d-e.start.d)/864e5);if(span>1){var last=new Date(d.getFullYear(),d.getMonth(),d.getDate()+span-1);title+=" · through "+MON[last.getMonth()]+" "+last.getDate()}}
        for(var j=0;j<1;j++){var day=new Date(d.getFullYear(),d.getMonth(),d.getDate());
          if(day<from||day>to)continue;
          var key="ical-"+((e.uid||e.title).replace(/[^A-Za-z0-9]/g,"").slice(0,40))+"-"+isoD(day).replace(/-/g,"")+(e.start.allDay?"":p2(d.getHours())+p2(d.getMinutes()));
          out[key]={title:title,date:isoD(day),time:e.start.allDay?"":p2(d.getHours())+":"+p2(d.getMinutes()),who:"",source:"apple"}}})});
    return out}
  var calCfg={}, syncing=false;
  function syncCalendar(){
    var url=calCfg.url;if(!url||syncing)return Promise.resolve({skipped:true});syncing=true;
    return fetch(url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("status "+r.status);return r.text()}).then(function(t){
      if(t.indexOf("BEGIN:VCALENDAR")<0)throw new Error("not a calendar");
      var fresh=icsToEvents(t);
      return fs.collection("events").get().then(function(s){
        var have={};s.docs.forEach(function(d){if(d.id.indexOf("ical-")===0)have[d.id]=d.data()});
        var b=fs.batch(),n=0;
        Object.keys(have).forEach(function(k){if(!fresh[k]){b["delete"](fs.collection("events").doc(k));n++}});
        Object.keys(fresh).forEach(function(k){if(JSON.stringify(have[k])!==JSON.stringify(fresh[k])){b.set(fs.collection("events").doc(k),fresh[k]);n++}});
        return (n?b.commit():Promise.resolve()).then(function(){
          return fs.doc("settings/cal").set({lastSync:new Date().toISOString(),count:Object.keys(fresh).length,error:""},{merge:true})}).then(function(){syncing=false;return {count:Object.keys(fresh).length}})})
    })["catch"](function(e){syncing=false;var m=String(e&&e.message||e);fs.doc("settings/cal").set({error:m,lastTry:new Date().toISOString()},{merge:true})["catch"](function(){});return {error:m}})}
  signedIn.then(function(){
    fs.doc("settings/cal").onSnapshot(function(s){var first=!calCfg.loaded;calCfg=s.exists?s.data():{};calCfg.loaded=true;calReadyRes();
      if(first&&calCfg.url&&(!calCfg.lastSync||Date.now()-new Date(calCfg.lastSync)>15*60*1000))syncCalendar();
      if(window.__kbCalStatus)window.__kbCalStatus()},function(){});
    setInterval(function(){if(calCfg.url&&(!calCfg.lastSync||Date.now()-new Date(calCfg.lastSync)>25*60*1000))syncCalendar()},5*60*1000)});

  /* ---------- Back up ---------- */
  function buildBackup(msg){
    var cols={},chain=Promise.resolve();
    COLLS.forEach(function(k){chain=chain.then(function(){msg("Packing "+k+"…");return fs.collection(k).get().then(function(s){var o={};s.docs.forEach(function(d){o[d.id]=d.data()});cols[k]=o})})});
    var photos={};
    return chain.then(function(){msg("Packing photos…");return fs.collection("photoData").get()}).then(function(s){s.docs.forEach(function(d){var x=d.data();if(x&&x.d)photos[d.id]=x.d})})
      .then(function(){var d=new Date(),p=function(n){return (n<10?"0":"")+n},name="kitchen-board-data-"+d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+".json";
        return {name:name,blob:new Blob([JSON.stringify({version:2,savedAt:d.toISOString(),collections:cols,photos:photos})],{type:"application/json"})}})}
  function saveFile(f,msg){
    var file=null;try{file=new File([f.blob],f.name,{type:"application/json"})}catch(e){}
    if(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]})){
      return navigator.share({files:[file],title:f.name}).then(function(){msg("Saved. Keep it in Files somewhere safe.","ok")},function(e){
        msg(e&&e.name==="AbortError"?"Not saved. Tap Save backup file to try again.":"Couldn't open the share sheet. Try again.","err")})}
    var a=document.createElement("a");a.href=URL.createObjectURL(f.blob);a.download=f.name;document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.parentNode.removeChild(a)},60000);msg("Downloaded "+f.name+". Check Files → Downloads.","ok");return Promise.resolve()}

  /* ---------- Settings panel ---------- */
  function showSettings(){
    var u=auth.currentUser||{},name=(u.email||"").split("@")[0],o=el("div","kbo dim"),pending=null;
    o.innerHTML='<div class="kbcard wide" role="dialog" aria-modal="true" aria-label="Settings">'+
      '<div class="kbrow" style="justify-content:space-between;margin-bottom:6px"><h1 class="kbh" style="margin:0">Settings</h1><button class="kbbtn ghost" id="kbX" type="button">Done</button></div>'+
      '<div class="kbwho"><div class="kbav">'+esc((name[0]||"?").toUpperCase())+'</div><div><div style="font-weight:650">'+esc(u.email||"")+'</div><span class="kbsync" id="kbNet"><i></i>Live sync on</span></div></div>'+
      '<div class="kbsec"><h2 class="kbh2">Family calendar</h2><p class="kbp">Paste the calendar link Claude gave you. Events from your phones show up every 30 minutes, for everyone.</p>'+
      '<div class="kbrow"><input class="kbin" id="kbCal" type="url" placeholder="https://…workers.dev/?k=…" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:1;min-width:200px">'+
      '<button class="kbbtn" id="kbCalSave" type="button">Save &amp; sync</button></div><p class="kbmsg" id="kbCalMsg"></p></div>'+
      '<div class="kbsec"><h2 class="kbh2">Back up</h2><p class="kbp">Saves everything, photos included, to one file you can keep in Files.</p>'+
      '<div class="kbrow"><button class="kbbtn" id="kbBk" type="button">Make backup</button>'+
      '<span class="kbbtn ghost">Restore from file<input id="kbRs" type="file" accept=".json,application/json"></span></div><p class="kbmsg" id="kbBm"></p></div>'+
      '<div class="kbsec"><button class="kbbtn ghost" id="kbOut" type="button">Sign out</button></div></div>';
    document.body.appendChild(o);
    function q(id){return o.querySelector(id)}
    var m=q("#kbBm"),cm=q("#kbCalMsg"),bk=q("#kbBk"),ci=q("#kbCal");
    function msg(t,cls){m.className="kbmsg"+(cls?" "+cls:"");m.textContent=t}
    function cmsg(t,cls){cm.className="kbmsg"+(cls?" "+cls:"");cm.textContent=t}
    var net=q("#kbNet");function netState(){var on=navigator.onLine!==false;net.className="kbsync"+(on?"":" off");net.lastChild.nodeValue=on?"Live sync on":"Offline. Changes will sync when the Wi-Fi is back"}netState();
    ci.value=calCfg.url||"";
    function calStatus(){if(!o.parentNode)return;var c=calCfg;if(!c.url){cmsg("Not connected yet.");return}
      if(c.error){cmsg("Last sync failed: "+c.error+". Check the link and try again.","err");return}
      if(c.lastSync){var t=new Date(c.lastSync),h=t.getHours();cmsg("Connected. "+(c.count||0)+" upcoming events. Last synced "+((h%12)||12)+":"+(t.getMinutes()<10?"0":"")+t.getMinutes()+(h<12?" am":" pm")+".","ok")}}
    window.__kbCalStatus=calStatus;calStatus();
    q("#kbCalSave").addEventListener("click",function(){var v=ci.value.trim();
      if(v&&!/^https:\/\//i.test(v)){cmsg("The link should start with https://","err");return}
      cmsg(v?"Syncing…":"Disconnecting…");
      fs.doc("settings/cal").set({url:v,error:""},{merge:true}).then(function(){calCfg.url=v;if(!v){cmsg("Calendar disconnected.");return}return syncCalendar().then(calStatus)},function(e){cmsg(friendly(e),"err")})});
    bk.addEventListener("click",function(){if(pending){saveFile(pending,msg);return}
      bk.disabled=true;buildBackup(msg).then(function(f){pending=f;bk.disabled=false;bk.textContent="Save backup file";msg("Ready. Tap Save backup file, then choose Save to Files.","ok")},
        function(){bk.disabled=false;msg("Couldn't make the backup. Check the Wi-Fi and try again.","err")})});
    q("#kbRs").addEventListener("change",function(){readFile(this,msg)});
    q("#kbOut").addEventListener("click",function(){auth.signOut().then(function(){location.reload()})});
    q("#kbX").addEventListener("click",function(){window.__kbCalStatus=null;o.parentNode.removeChild(o)})}
  function addSettingsButton(){if(document.getElementById("kbSettingsBtn"))return;
    var b=el("button","pillbtn kbsetbtn");b.type="button";b.id="kbSettingsBtn";b.setAttribute("aria-label","Settings");
    b.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Zm8.94-2.06.06-1.44-.06-1.44 2.03-1.58-1.92-3.32-2.39.96a8 8 0 0 0-2.49-1.44L15.8 2.6h-3.84l-.37 2.58a8 8 0 0 0-2.49 1.44l-2.39-.96-1.92 3.32 2.03 1.58L6.76 12l.06 1.44-2.03 1.58 1.92 3.32 2.39-.96a8 8 0 0 0 2.49 1.44l.37 2.58h3.84l.37-2.58a8 8 0 0 0 2.49-1.44l2.39.96 1.92-3.32Z"/></svg><span>Settings</span>';
    b.addEventListener("click",showSettings);
    var nav=document.querySelector(".topnav"),clk=document.getElementById("kClock");
    if(nav&&clk)nav.insertBefore(b,clk);else document.body.appendChild(b)}

  /* ---------- The board asks for these by name; it waits until someone is signed in ---------- */
  /* ---------- Recipe photo reading through the family relay (/scan) ---------- */
  var calReadyRes,calReady=new Promise(function(r){calReadyRes=r});
  function scanUrl(){if(!calCfg.url)return null;try{var u=new URL(calCfg.url);u.pathname="/scan";return u.toString()}catch(e){return null}}
  function b64(blob){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(String(fr.result).split(",")[1])};fr.onerror=rej;fr.readAsDataURL(blob)})}
  var sample={
    limits:function(){return calReady.then(function(){var u=scanUrl();if(!u)return null;
      return fetch(u).then(function(r){return r.json()}).then(function(j){return j&&j.ready?{images:{maxCount:4}}:null})["catch"](function(){return null})})},
    json:function(prompt,o){o=o||{};var u=scanUrl();if(!u)return Promise.reject({code:"capability_disabled"});
      return Promise.all((o.images||[]).map(function(b){return b64(b).then(function(d){return {mime:b.type||"image/jpeg",data:d}})})).then(function(imgs){
        return fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:prompt,images:imgs}),signal:o.signal})})
      .then(function(r){return r.json()["catch"](function(){return {}}).then(function(j){if(!r.ok)throw {code:j.code||"upstream"};
        var t=String(j.text||"").replace(/^```(json)?|```$/g,"").trim();try{return JSON.parse(t)}catch(e){var m=t.match(/\{[\s\S]*\}/);if(m)return JSON.parse(m[0]);throw {code:"bad_reply"}}})},
      function(e){if(e&&e.name==="AbortError")throw {code:"cancelled"};throw e})}
  };
  var caps={db:db,assets:assets,sample:sample};
  window.claude={use:function(name){if(!caps[name])return Promise.resolve(null);return fbReady?signedIn.then(function(){return caps[name]}):new Promise(function(){})}};
})();
