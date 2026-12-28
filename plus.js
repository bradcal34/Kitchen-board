/* Kitchen Board — smart home screen, live sky, family colors, photo screensaver. */
(function(){
  var FAMILY=[
    {name:"Brad",email:"braddcalhoun@yahoo.com",color:"#5AA9FF"},
    {name:"Kelli",email:"kelli_calhoun@yahoo.com",color:"#FF8DA6"},
    {name:"Kayleigh",color:"#F6B957"},
    {name:"Kinsley",color:"#5EE6D0"}];
  var LAT=32.67, LON=-97.65, IDLE_MIN=window.KB_IDLE_MIN||60;
  function $(id){return document.getElementById(id)}
  function pad(n){return (n<10?"0":"")+n}
  function iso(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  function person(key){if(!key)return null;var k=String(key).toLowerCase();
    for(var i=0;i<FAMILY.length;i++){var f=FAMILY[i];if((f.email&&f.email===k)||f.name.toLowerCase()===k||k.split(/[\s@._]/)[0]===f.name.toLowerCase())return f}
    return null}
  function fmt12(h,m){return ((h%12)||12)+(m?":"+pad(m):"")+(h<12?" am":" pm")}

  /* ---------- Styles ---------- */
  var css=
  /* greeting + next up */
  ".kbgreet{font-size:clamp(16px,2.4vh,20px);font-weight:600;letter-spacing:-.01em;color:var(--ink);margin-top:6px}"+
  ".kbtop{display:flex;gap:12px;align-items:stretch;margin-bottom:14px}"+
  ".kbtop .qcard{flex:1.2;min-width:0;margin:0!important}"+
  ".kbtop .kbnext{flex:1;min-width:0;margin:0;flex-wrap:wrap;align-content:center}"+
  ".kbtop .kbnext .in{text-align:left}"+
  ".kbtop .kbnext .tx{flex:1 1 calc(100% - 52px)}"+
  ".kbtop .kbnext .w{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}"+
  ".kbtop .kbnext .in{flex-basis:100%;display:flex;gap:8px;align-items:baseline;padding-left:50px}"+
  ".kbtop .kbnext .in b{display:inline;font-size:19px}"+
  "@media (max-width:820px){.kbtop{flex-direction:column}}"+
  "@media (orientation:landscape) and (min-width:960px){"+
    "body.v-board .clock{font-size:clamp(58px,11.5vh,140px)}"+
    "body.v-board .rail{gap:12px!important}"+
    "body.v-board #wx{padding:14px 18px}"+
    "body.v-board .now{margin-top:4px}body.v-board .now svg{width:44px;height:44px}body.v-board .temp{font-size:46px}"+
    "body.v-board .days{margin-top:8px;padding-top:8px}body.v-board .day{padding:3px 0}body.v-board .day svg{width:22px;height:22px}"+
    "body.v-board .kbhours{margin-top:8px;padding-top:8px}"+
    "body.v-board #wxFresh{display:none}"+
    "body.v-board .cdpanel{padding:14px 18px}body.v-board .cd{padding:5px 0}body.v-board .cd .n{font-size:20px;padding:4px 12px;min-width:84px}}"+
  ".kbnext{display:flex;align-items:center;gap:12px;margin-top:12px;padding:12px 14px;border-radius:16px;border:1px solid var(--line);background:linear-gradient(135deg,rgba(90,169,255,.14),rgba(94,230,208,.05)),var(--panel)}"+
  ".kbnext .ic{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:var(--grad);color:#06111C}"+
  ".kbnext .ic svg{width:20px;height:20px}"+
  ".kbnext .tx{min-width:0;flex:1}"+
  ".kbnext .k{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--mint)}"+
  ".kbnext .w{font-size:17px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  ".kbnext .in{flex:none;text-align:right;font-variant-numeric:tabular-nums}"+
  ".kbnext .in b{display:block;font-size:20px;font-weight:700;letter-spacing:-.02em;color:var(--sky)}"+
  ".kbnext .in span{font-size:12px;color:var(--muted)}"+
  ".kbnext.none{background:var(--surf),var(--panel)}.kbnext.none .ic{background:rgba(255,255,255,.08);color:var(--muted)}"+
  /* hourly strip */
  ".kbhours{display:flex;gap:4px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line);overflow:hidden}"+
  ".kbhours div{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;font-variant-numeric:tabular-nums}"+
  ".kbhours span{font-size:11px;font-weight:600;color:var(--muted)}"+
  ".kbhours b{font-size:14px;font-weight:650}"+
  ".kbhours i{display:block;width:20px;height:20px}"+
  ".kbhours div:first-child span{color:var(--mint)}"+
  ".kbsky{font-size:12px;color:var(--muted);margin-left:6px;text-transform:none;letter-spacing:0;font-weight:500}"+
  /* sky backgrounds */
  "body.sky-dawn{background:radial-gradient(1000px 640px at 8% -14%,rgba(255,170,120,.20),transparent 62%),radial-gradient(900px 600px at 108% 112%,rgba(155,120,255,.14),transparent 60%),#0A0A10}"+
  "body.sky-day{background:radial-gradient(1100px 680px at 8% -14%,rgba(90,169,255,.24),transparent 62%),radial-gradient(900px 600px at 108% 112%,rgba(94,230,208,.12),transparent 60%),#070B12}"+
  "body.sky-dusk{background:radial-gradient(1000px 640px at 8% -14%,rgba(255,128,110,.22),transparent 62%),radial-gradient(900px 620px at 108% 112%,rgba(155,90,255,.20),transparent 60%),#0B0810}"+
  "body.sky-night{background:radial-gradient(1000px 620px at 8% -14%,rgba(80,100,255,.14),transparent 62%),radial-gradient(900px 600px at 108% 112%,rgba(155,120,255,.10),transparent 60%),#05060A}"+
  "body.sky-rain.sky-day,body.sky-rain.sky-dawn,body.sky-rain.sky-dusk{background:radial-gradient(1100px 680px at 8% -14%,rgba(130,150,180,.20),transparent 62%),radial-gradient(900px 600px at 108% 112%,rgba(90,120,160,.14),transparent 60%),#080A0E}"+
  "body.sky-storm{background:radial-gradient(1100px 680px at 8% -14%,rgba(120,110,200,.20),transparent 62%),radial-gradient(900px 600px at 108% 112%,rgba(246,185,87,.07),transparent 60%),#07070C}"+
  /* family badges */
  ".kbby{flex:none;width:24px;height:24px;border-radius:50%;display:inline-grid;place-items:center;font-size:12px;font-weight:800;color:#06111C;letter-spacing:0;align-self:center}"+
  ".gi .kbby{margin-left:auto}"+
  ".ev{grid-template-columns:76px minmax(0,1fr) auto auto!important}"+
  ".ev .kbby{grid-column:4}"+
  /* toast */
  ".kbtoast{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);opacity:0;z-index:80;display:flex;align-items:center;gap:12px;"+
    "max-width:calc(100% - 32px);padding:10px 18px 10px 10px;border-radius:999px;border:1px solid var(--line);background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.04)),#11161E;"+
    "box-shadow:0 16px 40px rgba(0,0,0,.45);font-size:16px;font-weight:600;color:var(--ink);transition:opacity .25s,transform .25s;pointer-events:none}"+
  ".kbtoast.on{opacity:1;transform:translate(-50%,0)}"+
  ".kbtoast .kbby{width:30px;height:30px;font-size:14px}"+
  ".kbtoast span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  /* screensaver hint */
  ".kbsshint{position:absolute;left:50%;top:max(18px,env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:3;font-size:13px;font-weight:600;color:rgba(255,255,255,.7);"+
    "background:rgba(0,0,0,.35);padding:6px 14px;border-radius:999px;pointer-events:none;transition:opacity 1s}"+
  "@media (prefers-reduced-motion:reduce){.kbtoast{transition:none}}";

  function ready(fn){if(document.readyState!=="loading")fn();else document.addEventListener("DOMContentLoaded",fn)}

  ready(function(){
    var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);

    /* ---------- Smart home screen ---------- */
    var clockBox=$("date")&&$("date").parentNode;
    var greet=document.createElement("div");greet.className="kbgreet";greet.id="kbGreet";
    var next=document.createElement("div");next.className="kbnext none";next.id="kbNext";
    if(clockBox)clockBox.appendChild(greet);
    var q=document.querySelector(".agenda .qcard");
    if(q){var top=document.createElement("div");top.className="kbtop";q.parentNode.insertBefore(top,q);top.appendChild(q);top.appendChild(next)}
    else if(clockBox)clockBox.appendChild(next);
    var events=[];
    var ICON_CAL='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3V2Zm12 8H5v9h14v-9Z"/></svg>';
    var ICON_OK='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z"/></svg>';
    function renderHome(){
      var now=new Date(),h=now.getHours();
      greet.textContent=(h<5?"Good night":h<12?"Good morning":h<17?"Good afternoon":"Good evening")+", Calhouns";
      var todayK=iso(now),tm=new Date(now);tm.setDate(tm.getDate()+1);var tomK=iso(tm);
      var up=events.filter(function(e){if(!e.time||!e.date)return false;
        var p=e.time.split(":"),d=e.date.split("-"),t=new Date(+d[0],d[1]-1,+d[2],+p[0],+p[1]);e._t=t;return t>=now&&(e.date===todayK||e.date===tomK)})
        .sort(function(a,b){return a._t-b._t})[0];
      if(!up){next.className="kbnext none";next.innerHTML='<div class="ic">'+ICON_OK+'</div><div class="tx"><div class="k">Next up</div><div class="w">Nothing else on the calendar today</div></div>';return}
      var mins=Math.round((up._t-now)/60000),inTxt;
      if(mins<1)inTxt="now";else if(mins<60)inTxt=mins+" min";else if(up.date===todayK){var hh=Math.floor(mins/60),mm=mins%60;inTxt=hh+"h"+(mm?" "+mm+"m":"")}else inTxt="Tomorrow";
      var t=up._t,when=(up.date===todayK?"Today ":"Tomorrow ")+fmt12(t.getHours(),t.getMinutes());
      var p=person(up.who)||person(up.by),ic=p?'<div class="ic" style="background:'+p.color+'">'+esc(p.name[0])+'</div>':'<div class="ic">'+ICON_CAL+'</div>';
      next.className="kbnext";
      next.innerHTML=ic+'<div class="tx"><div class="k">Next up</div><div class="w">'+esc(up.title)+'</div></div><div class="in"><b>'+(inTxt==="Tomorrow"?fmt12(t.getHours(),t.getMinutes()):"in "+inTxt)+'</b><span>'+esc(when)+'</span></div>'}
    renderHome();setInterval(renderHome,30000);

    /* ---------- Live sky + hourly strip ---------- */
    var wxPanel=$("wx"),hours=document.createElement("div");hours.className="kbhours";hours.id="kbHours";
    if(wxPanel){var fr=$("wxFresh");wxPanel.insertBefore(hours,fr||null)}
    var sun={rise:null,set:null},cond="clear";
    function code2(c){c=+c;if(c>=95)return "storm";if((c>=51&&c<=67)||(c>=80&&c<=82))return "rain";if(c>=71&&c<=77||c===85||c===86)return "snow";if(c===45||c===48||c===3)return "cloud";if(c===2)return "partly";return "clear"}
    function mini(k,night){
      var sunC='<circle cx="12" cy="12" r="5" fill="#F6B957"/>',moon='<path d="M15.5 4a8 8 0 1 0 4.5 13.6A7 7 0 0 1 15.5 4Z" fill="#C9D4FF"/>',
          cloud='<path d="M7 19h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6-1A4.5 4.5 0 0 0 7 19Z" fill="#8E9AAB"/>';
      var s='<i><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">';
      if(k==="storm")return s+cloud+'<path d="M12 15l-2 5h3l-1 3 4-6h-3l1-2z" fill="#F6B957"/></svg></i>';
      if(k==="rain")return s+cloud+'<path d="M9 20l-1 2M13 20l-1 2M17 20l-1 2" stroke="#5AA9FF" stroke-width="1.8" stroke-linecap="round"/></svg></i>';
      if(k==="snow")return s+cloud+'<circle cx="9" cy="21.5" r="1" fill="#fff"/><circle cx="14" cy="21.5" r="1" fill="#fff"/></svg></i>';
      if(k==="cloud")return s+cloud+'</svg></i>';
      if(k==="partly")return s+'<g transform="translate(-3 -3) scale(.8)">'+(night?moon:sunC)+'</g><g transform="translate(3 3) scale(.8)">'+cloud+'</g></svg></i>';
      return s+(night?moon:sunC)+'</svg></i>'}
    function skyClass(){var now=new Date(),c=["sky-night"];
      if(sun.rise&&sun.set){var r=sun.rise.getTime(),st=sun.set.getTime(),t=now.getTime(),m=45*60000;
        if(Math.abs(t-r)<=m)c=["sky-dawn"];else if(Math.abs(t-st)<=m)c=["sky-dusk"];else if(t>r&&t<st)c=["sky-day"]}
      else{var h=now.getHours();c=[h>=7&&h<18?"sky-day":"sky-night"]}
      if(cond==="rain"||cond==="snow")c.push("sky-rain");if(cond==="storm")c.push("sky-storm");
      ["sky-dawn","sky-day","sky-dusk","sky-night","sky-rain","sky-storm"].forEach(function(x){document.body.classList.toggle(x,c.indexOf(x)>=0)})}
    function fetchHours(){
      var u="https://api.open-meteo.com/v1/forecast?latitude="+LAT+"&longitude="+LON+"&current=weather_code&hourly=temperature_2m,weather_code,is_day&daily=sunrise,sunset&temperature_unit=fahrenheit&timezone=America%2FChicago&forecast_days=2";
      fetch(u).then(function(r){return r.json()}).then(function(j){
        cond=code2(j.current&&j.current.weather_code);
        if(j.daily&&j.daily.sunrise){sun.rise=new Date(j.daily.sunrise[0]);sun.set=new Date(j.daily.sunset[0])}
        var hr=j.hourly||{},now=new Date(),out=[];
        for(var i=0;i<(hr.time||[]).length&&out.length<8;i++){var t=new Date(hr.time[i]);if(t.getTime()+3600000<=now.getTime())continue;
          out.push('<div><span>'+(out.length===0?"Now":fmt12(t.getHours(),0).replace(" ",""))+'</span>'+mini(code2(hr.weather_code[i]),hr.is_day&&!hr.is_day[i])+'<b>'+Math.round(hr.temperature_2m[i])+'°</b></div>')}
        hours.innerHTML=out.join("");skyClass()})["catch"](function(){skyClass()})}
    fetchHours();setInterval(fetchHours,30*60000);setInterval(skyClass,5*60000);skyClass();

    /* ---------- Family colors, badges and live pop-ups ---------- */
    var listItems={},evById={},me=null;
    function badge(p){var b=document.createElement("span");b.className="kbby";b.style.background=p.color;b.textContent=p.name[0];b.title=p.name;return b}
    function decorate(){
      [].forEach.call(document.querySelectorAll("#groc .gi[data-g]"),function(g){var it=listItems[g.getAttribute("data-g")],p=it&&person(it.by);
        var old=g.querySelector(".kbby");if(old&&(!p||old.title!==p.name)){old.parentNode.removeChild(old);old=null}
        if(p&&!old)g.appendChild(badge(p))});
      [].forEach.call(document.querySelectorAll("#list .ev[data-id]"),function(ev){var e=evById[ev.getAttribute("data-id")];if(!e)return;
        var p=person(e.who)||person(e.by);var old=ev.querySelector(".kbby");
        if(old&&(!p||old.title!==p.name)){old.parentNode.removeChild(old);old=null}
        if(p&&!old)ev.appendChild(badge(p));
        var chip=ev.querySelector(".chip"),cp=person(e.who);
        if(chip&&cp)chip.style.display="none";
        if(cp)ev.style.setProperty("--k",cp.color)})}
    var mo=new MutationObserver(function(){mo.disconnect();decorate();observe()});
    function observe(){["groc","list"].forEach(function(id){var n=$(id);if(n)mo.observe(n,{childList:true,subtree:true})})}
    observe();

    var toastEl=document.createElement("div");toastEl.className="kbtoast";toastEl.setAttribute("role","status");document.body.appendChild(toastEl);
    var tq=[],showing=false;
    function toast(p,text){tq.push([p,text]);if(!showing)nextToast()}
    function nextToast(){var t=tq.shift();if(!t){showing=false;return}showing=true;
      toastEl.innerHTML="";toastEl.appendChild(badge(t[0]));var s=document.createElement("span");s.textContent=t[1];toastEl.appendChild(s);
      toastEl.classList.add("on");setTimeout(function(){toastEl.classList.remove("on");setTimeout(nextToast,350)},4500)}
    function watch(db,coll,fn){var first=true;db.collection(coll).onSnapshot(function(s){
      var ch=s.docChanges?s.docChanges():[];fn(s,first?[]:ch);first=false},function(){})}
    if(window.claude&&window.claude.use)window.claude.use("db").then(function(db){if(!db)return;
      try{me=(window.firebase&&firebase.auth().currentUser&&firebase.auth().currentUser.email||"").toLowerCase()}catch(e){}
      function fromOther(d){return d&&d.by&&String(d.by).toLowerCase()!==me?person(d.by):null}
      watch(db,"list",function(s,ch){listItems={};s.docs.forEach(function(d){listItems[d.id]=d.data()});decorate();
        ch.forEach(function(c){if(c.type!=="added")return;var d=c.doc.data(),p=fromOther(d);if(p)toast(p,p.name+" added "+(d.text||"something")+" to the list")})});
      watch(db,"events",function(s,ch){events=[];evById={};s.docs.forEach(function(d){var x=d.data();x.id=d.id;events.push(x);evById[d.id]=x});renderHome();decorate();
        ch.forEach(function(c){if(c.type!=="added")return;var d=c.doc.data(),p=fromOther(d);if(p)toast(p,p.name+" added "+(d.title||"an event")+" to the calendar")})});
      watch(db,"orders",function(s,ch){ch.forEach(function(c){if(c.type!=="added")return;var d=c.doc.data(),p=fromOther(d);if(p)toast(p,p.name+" added a bakery order"+(d.who?" for "+d.who:""))})});
      watch(db,"recipes",function(s,ch){ch.forEach(function(c){if(c.type!=="added")return;var d=c.doc.data(),p=fromOther(d);if(p)toast(p,p.name+" added the recipe "+(d.title||""))})});
    });

    /* ---------- Photo screensaver ---------- */
    var last=Date.now(),ss=false,hint=null;
    function poke(){last=Date.now()}
    ["pointerdown","keydown","touchstart","wheel"].forEach(function(t){document.addEventListener(t,poke,{passive:true,capture:true})});
    function busy(){
      if(!document.body.classList.contains("v-board"))return true;
      if(document.querySelector(".kbo"))return true;
      var c=$("cook");if(c&&!c.hidden)return true;
      var f=$("addForm");if(f&&!f.hidden)return true;
      var sd=$("side");if(sd&&sd.classList.contains("open"))return true;
      var a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return true;
      return !window.__kbUrls||!Object.keys(window.__kbUrls).length}
    setInterval(function(){if(ss||Date.now()-last<IDLE_MIN*60000||busy())return;
      var b=$("tabPhotos");if(!b)return;b.click();ss=true;
      var pv=$("photoView");if(pv&&!hint){hint=document.createElement("div");hint.className="kbsshint";hint.textContent="Tap anywhere to go back";pv.appendChild(hint)}
      if(hint){hint.style.opacity="1";setTimeout(function(){if(hint)hint.style.opacity="0"},4000)}},15000);
    document.addEventListener("pointerdown",function(e){if(!ss)return;var pv=$("photoView");
      if(!pv||pv.hidden){ss=false;return}
      e.preventDefault();e.stopPropagation();ss=false;var b=$("sBack");if(b)b.click()},true);
  });
})();
