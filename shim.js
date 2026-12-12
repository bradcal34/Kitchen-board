/* Kitchen Board — stand-alone storage layer.
   Replaces the Claude artifact services with versions that live on this iPad:
   data in IndexedDB, photos as files next to the page (or saved on the iPad),
   live weather from Open-Meteo and alerts from the National Weather Service. */
(function(){
  var DBN="kitchen-board", ST="kv", BL="blobs", META={fromCache:false,hasPendingWrites:false};
  var LAT=32.67, LON=-97.65;
  var mem={}, subs=[], urls={}, idb=null, timers={};
  window.__kbUrls=urls;

  function clone(o){return o==null?o:JSON.parse(JSON.stringify(o))}
  function newId(){var s="",c="abcdefghijklmnopqrstuvwxyz0123456789";for(var i=0;i<20;i++)s+=c.charAt(Math.floor(Math.random()*c.length));return s}
  function newHex(){var s="";for(var i=0;i<32;i++)s+=Math.floor(Math.random()*16).toString(16);return s}

  /* ---- IndexedDB helpers (all failures fall back to memory only) ---- */
  function openIdb(){return new Promise(function(res){
    try{var r=indexedDB.open(DBN,1);
      r.onupgradeneeded=function(){var d=r.result;if(!d.objectStoreNames.contains(ST))d.createObjectStore(ST);if(!d.objectStoreNames.contains(BL))d.createObjectStore(BL)};
      r.onsuccess=function(){res(r.result)};r.onerror=function(){res(null)};r.onblocked=function(){res(null)}}catch(e){res(null)}})}
  function req(store,mode,fn){return new Promise(function(res){
    if(!idb)return res(undefined);
    try{var t=idb.transaction(store,mode),q=fn(t.objectStore(store)),out;
      if(q)q.onsuccess=function(){out=q.result};
      t.oncomplete=function(){res(out)};t.onerror=function(){res(undefined)};t.onabort=function(){res(undefined)}}catch(e){res(undefined)}})}
  function iget(store,k){return req(store,"readonly",function(s){return s.get(k)})}
  function iput(store,k,v){return req(store,"readwrite",function(s){s.put(v,k)})}
  function idel(store,k){return req(store,"readwrite",function(s){s["delete"](k)})}
  function ikeys(store){return req(store,"readonly",function(s){return s.getAllKeys?s.getAllKeys():null}).then(function(k){return k||[]})}

  function save(coll){clearTimeout(timers[coll]);timers[coll]=setTimeout(function(){iput(ST,coll,mem[coll]||{})},250)}
  function col(c){if(!mem[c])mem[c]={};return mem[c]}

  /* ---- Snapshots in the shape the board expects ---- */
  function snapDoc(c,id){var d=mem[c]&&mem[c][id];return {id:id,exists:!!d,data:function(){return d?clone(d):undefined},metadata:META}}
  function snapCol(c){var m=mem[c]||{},docs=Object.keys(m).sort().map(function(i){return snapDoc(c,i)});
    return {docs:docs,size:docs.length,empty:!docs.length,metadata:META,docChanges:function(){return []}}}
  function notify(c){setTimeout(function(){subs.slice().forEach(function(s){if(s.c!==c)return;try{s.fn(s.id==null?snapCol(c):snapDoc(c,s.id))}catch(e){console.error(e)}})},0)}
  function changed(c){save(c);notify(c)}
  function merge(t,s){Object.keys(s).forEach(function(k){var v=s[k];
    if(v&&typeof v==="object"&&!Array.isArray(v)&&t[k]&&typeof t[k]==="object"&&!Array.isArray(t[k]))merge(t[k],v);else t[k]=clone(v)})}

  var ready, needsImport=false;
  function docRef(c,id){return {id:id,path:c+"/"+id,
    get:function(){return ready.then(function(){return snapDoc(c,id)})},
    set:function(d){return ready.then(function(){col(c)[id]=clone(d);changed(c)})},
    update:function(d){return ready.then(function(){var m=col(c);if(!m[id])throw {code:"invalid_argument",message:"Document does not exist"};merge(m[id],d);changed(c)})},
    "delete":function(){return ready.then(function(){var m=col(c);if(m[id]){delete m[id];changed(c)}})},
    onSnapshot:function(fn){var s={c:c,id:id,fn:fn};subs.push(s);ready.then(function(){if(subs.indexOf(s)>=0)fn(snapDoc(c,id))});
      return function(){var i=subs.indexOf(s);if(i>=0)subs.splice(i,1)}},
    acquire:function(){return Promise.resolve({acquired:true})},
    collection:function(p){return colRef(c+"/"+id+"/"+p)}}}
  function colRef(c){var q={path:c,
    doc:function(id){return docRef(c,id||newId())},
    add:function(d){var r=docRef(c,newId());return r.set(d).then(function(){return r})},
    get:function(){return ready.then(function(){return snapCol(c)})},
    onSnapshot:function(fn){var s={c:c,id:null,fn:fn};subs.push(s);ready.then(function(){if(subs.indexOf(s)>=0)fn(snapCol(c))});
      return function(){var i=subs.indexOf(s);if(i>=0)subs.splice(i,1)}},
    where:function(){return q},orderBy:function(){return q},limit:function(){return q}};return q}
  var db={doc:function(p){var a=p.split("/");return docRef(a.slice(0,-1).join("/"),a[a.length-1])},collection:function(p){return colRef(p)}};

  /* ---- Load saved data, or the starter data on first launch ---- */
  ready=openIdb().then(function(d){idb=d;return iget(ST,"__seeded")}).then(function(flag){
    if(flag)return ikeys(ST).then(function(keys){
      return Promise.all(keys.filter(function(k){return k!=="__seeded"}).map(function(k){return iget(ST,k).then(function(v){mem[k]=v||{}})}))});
    needsImport=true;
  }).then(function(){
    /* photos that came with the app are files next to the page */
    var p=mem.photos||{},r=mem.recipes||{};
    Object.keys(p).forEach(function(k){var a=p[k].asset;if(a&&!urls[a])urls[a]="photos/"+a+".jpg"});
    Object.keys(r).forEach(function(k){var a=r[k].photo;if(a&&!urls[a])urls[a]="photos/"+a+".jpg"});
    /* photos added on this iPad are saved inside the app */
    return ikeys(BL).then(function(keys){return Promise.all(keys.map(function(k){return iget(BL,k).then(function(b){if(b)urls[k]=URL.createObjectURL(b)})}))});
  })["catch"](function(e){console.error(e)});

  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}

  /* ---- Photos added on the iPad ---- */
  var assets={
    upload:function(blob){var id=newHex();return ready.then(function(){return iput(BL,id,blob)}).then(function(){
      urls[id]=URL.createObjectURL(blob);return {id:id,url:urls[id],sizeBytes:blob.size||0,contentType:blob.type||"image/jpeg"}})},
    list:function(){return ready.then(function(){return {assets:Object.keys(urls).map(function(id){return {id:id,url:urls[id]}}),usage:{}}})},
    "delete":function(id){return idel(BL,id).then(function(){if(urls[id]&&urls[id].indexOf("blob:")===0)try{URL.revokeObjectURL(urls[id])}catch(e){}delete urls[id]})}
  };

  /* ---- Live weather (Open-Meteo) + alerts (National Weather Service) ---- */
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
      return docRef("weather","now").set({updatedAt:new Date().toISOString(),place:"Annetta, TX",
        tempF:j.current?Math.round(j.current.temperature_2m):null,condition:j.current?wxText(j.current.weather_code):"",alert:res[1]||"",days:days})
    })["catch"](function(e){console.warn("Weather update failed",e)})}
  ready.then(function(){fetchWx();setInterval(fetchWx,30*60*1000)});
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"){var w=mem.weather&&mem.weather.now;
    if(!w||!w.updatedAt||Date.now()-new Date(w.updatedAt)>30*60*1000)fetchWx()}});

  /* ---- First launch: load the family's data file ---- */
  function b64ToBlob(b64){var bin=atob(b64),n=bin.length,a=new Uint8Array(n);for(var i=0;i<n;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:"image/jpeg"})}
  function importData(text,msg){
    var data;try{data=JSON.parse(text)}catch(e){msg("That isn't a Kitchen Board data file. Pick kitchen-board-data.json.");return Promise.resolve(false)}
    if(!data||!data.collections){msg("That isn't a Kitchen Board data file. Pick kitchen-board-data.json.");return Promise.resolve(false)}
    var ids=Object.keys(data.photos||{}),i=0;
    function nextPhoto(){if(i>=ids.length)return Promise.resolve();var id=ids[i++];
      msg("Saving photo "+i+" of "+ids.length+"…");
      return iput(BL,id,b64ToBlob(data.photos[id])).then(nextPhoto)}
    return nextPhoto().then(function(){
      msg("Saving recipes, birthdays and lists…");
      var c=data.collections;
      return Promise.all(Object.keys(c).map(function(k){mem[k]=c[k];return iput(ST,k,c[k])}))}).then(function(){
      return iput(ST,"__seeded",new Date().toISOString())}).then(function(){msg("All set. Opening the board…");setTimeout(function(){location.reload()},600);return true})}
  function startEmpty(){return iput(ST,"__seeded",new Date().toISOString())}
  function showSetup(){
    var o=document.createElement("div");
    o.setAttribute("style","position:fixed;top:0;right:0;bottom:0;left:0;z-index:100;background:#0A0D12;color:#F3F5F8;display:flex;align-items:center;justify-content:center;padding:24px;font:17px -apple-system,BlinkMacSystemFont,sans-serif");
    o.innerHTML='<div style="max-width:520px;background:#171C24;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:28px">'+
      '<div style="font-size:28px;font-weight:700;margin-bottom:8px">Welcome to the Kitchen Board</div>'+
      '<p style="color:#8D97A5;margin:0 0 20px;line-height:1.45">Load your family\'s data file to bring over your recipes, birthdays, grocery list and slideshow photos. Everything stays on this iPad.</p>'+
      '<label style="position:relative;display:inline-block;background:#64AEFF;color:#08111C;font-weight:600;border-radius:12px;padding:14px 20px;cursor:pointer">Load data file'+
      '<input id="kbImport" type="file" accept=".json,application/json" style="position:absolute;top:0;left:0;width:100%;height:100%;opacity:0"></label> '+
      '<button id="kbEmpty" type="button" style="margin-left:8px;background:rgba(255,255,255,.06);color:#F3F5F8;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px 20px;font:inherit">Start empty</button>'+
      '<p id="kbMsg" style="margin:18px 0 0;color:#F6B957;min-height:1.4em"></p></div>';
    document.body.appendChild(o);
    var msgEl=o.querySelector("#kbMsg");function msg(t){msgEl.textContent=t}
    o.querySelector("#kbImport").addEventListener("change",function(){var f=this.files&&this.files[0];if(!f)return;
      msg("Reading the file…");var r=new FileReader();r.onload=function(){importData(String(r.result),msg)};r.onerror=function(){msg("Couldn't read that file. Try picking it again.")};r.readAsText(f)});
    o.querySelector("#kbEmpty").addEventListener("click",function(){startEmpty().then(function(){o.parentNode.removeChild(o)})})}
  ready.then(function(){if(needsImport){if(document.body)showSetup();else document.addEventListener("DOMContentLoaded",showSetup)}});

  /* ---- Back up and restore ---- */
  function blobToB64(b){return new Promise(function(res){var r=new FileReader();
    r.onload=function(){var s=String(r.result),i=s.indexOf(",");res(i>=0?s.slice(i+1):"")};r.onerror=function(){res("")};r.readAsDataURL(b)})}
  function fetchB64(url){return fetch(url).then(function(r){return r.ok?r.blob():null}).then(function(b){return b?blobToB64(b):""})["catch"](function(){return ""})}
  function buildBackup(msg){
    var cols={};Object.keys(mem).forEach(function(k){if(k!=="weather"&&k!=="feed")cols[k]=clone(mem[k])});
    var ids=Object.keys(urls),photos={},i=0;
    function next(){if(i>=ids.length)return Promise.resolve();var id=ids[i++];msg("Packing photo "+i+" of "+ids.length+"…");
      return fetchB64(urls[id]).then(function(b){if(b)photos[id]=b}).then(next)}
    return next().then(function(){
      var d=new Date(),stamp=d.getFullYear()+"-"+(d.getMonth()<9?"0":"")+(d.getMonth()+1)+"-"+(d.getDate()<10?"0":"")+d.getDate();
      var name="kitchen-board-data-"+stamp+".json",text=JSON.stringify({version:1,savedAt:d.toISOString(),collections:cols,photos:photos});
      return {name:name,blob:new Blob([text],{type:"application/json"})}})}
  function saveFile(f,msg){
    var file=null;try{file=new File([f.blob],f.name,{type:"application/json"})}catch(e){}
    if(file&&navigator.canShare&&navigator.share&&navigator.canShare({files:[file]})){
      return navigator.share({files:[file],title:f.name}).then(function(){msg("Saved. Keep it in Files somewhere safe.")},function(e){
        msg(e&&e.name==="AbortError"?"Not saved. Tap Save backup file to try again.":"Couldn't open the share sheet. Try again.")})}
    var a=document.createElement("a");a.href=URL.createObjectURL(f.blob);a.download=f.name;document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.parentNode.removeChild(a)},60000);msg("Downloaded "+f.name+". Check Files → Downloads.");return Promise.resolve()}
  function showBackupPanel(){
    var o=document.createElement("div"),pending=null;
    o.setAttribute("style","position:fixed;top:0;right:0;bottom:0;left:0;z-index:100;background:rgba(0,0,0,.6);color:#F3F5F8;display:flex;align-items:center;justify-content:center;padding:24px;font:17px -apple-system,BlinkMacSystemFont,sans-serif");
    var btn="border-radius:12px;padding:14px 20px;font:inherit;font-weight:600;border:0;";
    o.innerHTML='<div style="max-width:520px;width:100%;background:#171C24;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:26px">'+
      '<div style="font-size:24px;font-weight:700;margin-bottom:6px">Back up the board</div>'+
      '<p style="color:#8D97A5;margin:0 0 18px;line-height:1.45">Saves your events, lists, recipes, orders and photos to one file. Keep it in Files. If the iPad is ever reset, load it with Load data file.</p>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap">'+
      '<button id="kbBk" type="button" style="'+btn+'background:#64AEFF;color:#08111C">Make backup</button>'+
      '<label style="position:relative;display:inline-block;'+btn+'background:rgba(255,255,255,.06);color:#F3F5F8;border:1px solid rgba(255,255,255,.12);cursor:pointer">Restore from file'+
      '<input id="kbRs" type="file" accept=".json,application/json" style="position:absolute;top:0;left:0;width:100%;height:100%;opacity:0"></label>'+
      '<button id="kbX" type="button" style="'+btn+'background:transparent;color:#8D97A5">Close</button></div>'+
      '<p id="kbBm" style="margin:16px 0 0;color:#F6B957;min-height:1.4em"></p></div>';
    document.body.appendChild(o);
    var m=o.querySelector("#kbBm"),bk=o.querySelector("#kbBk");function msg(t){m.textContent=t}
    bk.addEventListener("click",function(){
      if(pending){saveFile(pending,msg);return}
      bk.disabled=true;bk.style.opacity=".6";
      buildBackup(msg).then(function(f){pending=f;bk.disabled=false;bk.style.opacity="1";bk.textContent="Save backup file";
        msg("Ready. Tap Save backup file, then choose Save to Files.")})["catch"](function(){bk.disabled=false;bk.style.opacity="1";msg("Couldn't make the backup. Try again.")})});
    o.querySelector("#kbRs").addEventListener("change",function(){var f=this.files&&this.files[0];if(!f)return;
      msg("Reading the file…");var r=new FileReader();r.onload=function(){importData(String(r.result),msg)};r.onerror=function(){msg("Couldn't read that file. Try picking it again.")};r.readAsText(f)});
    o.querySelector("#kbX").addEventListener("click",function(){o.parentNode.removeChild(o)})}
  function addBackupButton(){
    var b=document.createElement("button");b.type="button";b.className="pillbtn";b.id="kbBackupBtn";b.textContent="Back up";b.style.color="var(--muted)";
    b.addEventListener("click",showBackupPanel);
    var nav=document.querySelector(".topnav"),clk=document.getElementById("kClock");
    if(nav&&clk)nav.insertBefore(b,clk);else{b.setAttribute("style","position:fixed;left:12px;bottom:10px;z-index:35");document.body.appendChild(b)}}
  ready.then(function(){if(!needsImport){if(document.body)addBackupButton();else document.addEventListener("DOMContentLoaded",addBackupButton)}});

  /* ---- The board asks for these by name ---- */
  var caps={db:db,assets:assets};
  window.claude={use:function(name){return Promise.resolve(caps[name]||null)}};
})();
