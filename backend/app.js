"use strict";
const $=s=>document.querySelector(s), esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])), kits=["OP","BEAST","Vanilla","UHC","NPOT","SMP","Axe","SpearMace"], stages={open:"Регистрация открыта",checkin:"Подтверждение готовности",live:"Идёт турнир",completed:"Завершён"}, states={invited:"Ожидает тиммейта",accepted:"Подтверждена",ready:"Готова",declined:"Отклонена"};
let audit=[],api=null, demo=true, user=null,role=null,profile=null, page="home",filter="Все",selected=null, tour=[], entries=[],matches=[],reports=[],news=[],counts={},busy=false;
const archiveData={
 op:{
  places:[1000,700,300],
  podium:["Opasniy_Troll + 3lou_h1zle","ytggre + dahuphastel","maksim113 + Evil_Prime_Loki"],
  note:"Архивная сетка восстановлена по сохранённой турнирной схеме и итоговым местам. Точные счета не сохранились. В архивных изображениях есть расхождение в нике одного игрока — отмечен как уточняемый.",
  rounds:[
   {title:"1/8 финала",matches:[
    ["Sileng_Snow + ShaR0vaR","page_loa + Gonya_game",0,"Группа А"],
    ["Venzon06 + F1nalist","DimaStars2 + titann07",0,"Группа А"],
    ["Gopotaiu + Xelwyy696","VeterOk749 + Tortick_",0,"Группа Б"],
    ["Yanyuboy + pahanurbeka","ytggre + dahuphastel",1,"Группа Б"],
    ["maksim113 + Evil_Prime_Loki","nightlind + Mayakq",0,"Группа В"],
    ["luki66613 + s0trip","tomikhays777 + (ник уточняется)",0,"Группа В"],
    ["brorodach + asdaxczxc","Niyaz4ka + Wosguaww",0,"Группа Г"],
    ["Opasniy_Troll + 3lou_h1zle","kavaler1337 + mozorka",0,"Группа Г"]
   ]},
   {title:"1/4 финала",matches:[
    ["Sileng_Snow + ShaR0vaR","Venzon06 + F1nalist",0,"Группа А"],
    ["ytggre + dahuphastel","Gopotaiu + Xelwyy696",0,"Группа Б"],
    ["maksim113 + Evil_Prime_Loki","luki66613 + s0trip",0,"Группа В"],
    ["brorodach + asdaxczxc","Opasniy_Troll + 3lou_h1zle",1,"Группа Г"]
   ]},
   {title:"1/2 финала",matches:[
    ["Sileng_Snow + ShaR0vaR","ytggre + dahuphastel",1],
    ["maksim113 + Evil_Prime_Loki","Opasniy_Troll + 3lou_h1zle",1]
   ]},
   {title:"Финал",matches:[["Opasniy_Troll + 3lou_h1zle","ytggre + dahuphastel",0]]},
   {title:"Матч за 3 место",matches:[["maksim113 + Evil_Prime_Loki","Sileng_Snow + ShaR0vaR",0]]}
  ]
 },
 beast:{
  places:[750,450,300],
  podium:["welfinnn","Aryr4ek6969gay67","3lou_h1zle"],
  note:"Первоначальные пары 1/8 взяты из архивной афиши; порядок фактически сыгранных промежуточных матчей не подтверждён. Итоговые места известны, неизвестные матчи и счета не выдуманы.",
  rounds:[
   {title:"1/8 финала · первоначальные пары",matches:[
    ["yayayaffd","Gonya_game",null],["Venzon06","tomikhays777",null],
    ["absolutet","titann07",null],["sommie","3lou_h1zle",null],
    ["welfinnn","d1sgust_",null],["Physyc","Sterers6752",null],
    ["Aryr4ek6969gay67","hotdog",null],["DimaStars2","pahanurbeka",null]
   ]},
   {title:"1/4 финала",matches:Array.from({length:4},()=>["Неизвестно","Неизвестно",null])},
   {title:"1/2 финала",matches:Array.from({length:2},()=>["Неизвестно","Неизвестно",null])},
   {title:"Финал",matches:[["welfinnn","Aryr4ek6969gay67",0]]},
   {title:"3 место · итог",matches:[["3lou_h1zle","Соперник неизвестен",0]]}
  ]
 }
};
const money = n=>Number(n).toLocaleString("ru-RU")+" ₽";
const prizePlaces=t=>{
 if(Array.isArray(t?.prizes))return t.prizes.filter(n=>Number.isSafeInteger(n)&&n>0);
 if(archived(t))return archived(t).places;
 if(t?.id==="vanilla")return [1000,600,400];
 if(typeof t?.prize==="string"&&t.prize.startsWith("[")){try{const p=JSON.parse(t.prize);if(Array.isArray(p)&&p.every(n=>Number.isSafeInteger(n)&&n>0))return p;}catch{}}
 return [];
};
function prizeText(t){const p=prizePlaces(t);if(p.length)return money(p.reduce((a,b)=>a+b,0));const raw=String(t?.prize||"").trim();if(!raw||raw==="[]"||raw==="Без призового фонда"||raw==="Без взноса")return "Без призового фонда";if(/^\d[\d\s]*$/.test(raw))return money(Number(raw.replace(/\s/g,"")));return raw;}
function prizeDetail(t){const p=prizePlaces(t);if(!p.length)return "";return `<div class="prize-detail"><h3>Призовые места</h3>${p.map((v,i)=>`<div class="prize-row"><span>${i+1} место</span><strong>${money(v)}</strong></div>`).join("")}<div class="prize-row sum"><span>Общий призовой фонд</span><strong>${prizeText(t)}</strong></div></div>`;}
function historicalCount(t){return archived(t)?t.capacity:(counts[t.id]||0);}
function archiveBracket(t){const a=archived(t);return `<div class="archive-note">${esc(a.note)}</div><div class="archive-scroll" tabindex="0" aria-label="Архивная сетка турнира"><div class="archive-bracket">${a.rounds.map(r=>`<div class="archive-col"><h4>${esc(r.title)}</h4><div class="archive-stack">${r.matches.map(m=>`<article class="archive-match">${m[3]?`<div class="group-label">${esc(m[3])}</div>`:""}${m.slice(0,2).map((name,i)=>`<div class="archive-team ${m[2]===i?"archive-winner":""}"><span>${esc(name)}</span>${m[2]===i?'<span class="win-mark" title="Победитель">✓</span>':""}</div>`).join("")}</article>`).join("")}</div></div>`).join("")}</div></div>${podiumHTML(t,a.podium)}`;}
function podiumHTML(t,winners){
 if(!winners||!winners[0])return "";
 const p=prizePlaces(t);
 const people=name=>String(name).split(" + ").map(n=>`<div class="podium-player"><div class="block-player" aria-hidden="true"><div class="block-head"><i></i><i></i></div><div class="block-body"><span></span></div><div class="block-legs"><i></i><i></i></div></div><b>${esc(n)}</b></div>`).join("");
 return `<section class="podium-panel"><div class="podium-heading"><h2>Победители турнира</h2><p>${esc(t.title)} · Итоговые места</p></div><div class="podium-grid">${[1,0,2].filter(i=>winners[i]).map(i=>`<article class="podium-place place-${i+1}"><div class="medal-label">${["ЗОЛОТО","СЕРЕБРО","БРОНЗА"][i]}</div><div class="podium-players">${people(winners[i])}</div>${p[i]!=null?`<span class="podium-prize">${money(p[i])}</span>`:""}<div class="pedestal"><span>${i+1}</span><small>МЕСТО</small></div></article>`).join("")}</div></section>`;
}
function livePodium(t,ms,max){if(t.status!=="completed")return "";const final=ms.find(m=>m.round===max&&m.winner),bronze=ms.find(m=>m.round===0&&m.winner);if(!final)return "";const a=final.winner===final.a;return podiumHTML(t,[a?final.a_name:final.b_name,a?final.b_name:final.a_name,bronze?(bronze.winner===bronze.a?bronze.a_name:bronze.b_name):null]);}
function prizeForm(t=null){const cap=t?.capacity||16,places=t?prizePlaces(t):[],n=t?places.length:Math.min(3,cap);return `<div class="full prize-editor"><div class="prize-editor-head"><div><h3>Призовые места</h3><span class="sub">Суммы за место в рублях</span></div><label class="label">Количество<select class="field" name="prizeCount" id="prize-count">${Array.from({length:cap+1},(_,i)=>`<option value="${i}" ${i===n?"selected":""}>${i===0?"Без призов":i}</option>`).join("")}</select></label></div><div id="prize-inputs">${Array.from({length:n},(_,i)=>prizeInput(i+1,places[i]||"")).join("")}</div><div class="prize-editor-total"><span>Общий призовой фонд</span><strong id="prize-total">${money(places.reduce((a,b)=>a+b,0))}</strong></div></div>`;}
function readPrizes(f,cap){const n=Number(f.prizeCount);if(!Number.isInteger(n)||n<0||n>cap)throw Error("Некорректное количество призовых мест");const prizes=Array.from({length:n},(_,i)=>Number(f["prize_"+(i+1)]));if(prizes.some(v=>!Number.isSafeInteger(v)||v<1||v>9999999))throw Error("Укажи целую сумму в рублях для каждого призового места");return prizes;}
function editPrizes(t){if(!admin()||!t||archived(t)||!["open","checkin"].includes(t.status))return '<div class="err">Редактирование недоступно.</div>';return title("Редактировать призовые",t.title,btn("← Админ-панель","page","admin"))+`<form class="panel formgrid" data-form="edit-prizes" data-id="${esc(t.id)}"><input type="hidden" name="capacity" value="${t.capacity}">${prizeForm(t)}<button class="primary full">Сохранить призовые</button></form>`;}
function prizeInput(i,value){return `<label class="prize-input"><span>${i} место</span><div><input class="field" type="number" name="prize_${i}" min="1" max="9999999" step="1" required inputmode="numeric" placeholder="0" value="${esc(value||"")}" aria-label="Приз за ${i} место"><b>₽</b></div></label>`;}
function updatePrizeTotal(form){const vals=[...form.querySelectorAll('input[name^="prize_"]')].map(e=>Number(e.value)||0);form.querySelector("#prize-total").textContent=money(vals.reduce((a,b)=>a+b,0));}
function refreshPrizeInputs(form){const p=form.elements.prizeCount,cap=Number(form.elements.capacity.value),n=Math.min(cap,Number(p.value)||0),prev=[...form.querySelectorAll('input[name^="prize_"]')].map(x=>x.value);p.innerHTML=Array.from({length:cap+1},(_,i)=>`<option value="${i}"${i===n?" selected":""}>${i===0?"Без призов":i}</option>`).join("");form.querySelector("#prize-inputs").innerHTML=Array.from({length:n},(_,i)=>prizeInput(i+1,prev[i]||"")).join("");updatePrizeTotal(form);}

let assurance=null, registrationEnabled=false, authMode="login", recovery=false, pendingFactor=null, mfaFactors=[], captchaWidget=null,captchaToken=null, remoteReady=false;
const staff=()=>role==="owner"||role==="admin";
const archived=t=>archiveData[t?.archive_key||t?.id];
const eventDate=t=>t.archive_date?new Date(t.archive_date+"T00:00:00Z").toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):t.starts_at?date(t.starts_at):"Дата уточняется";
const redirectBase=()=>location.href.split(/[?#]/)[0];
const captchaKey=()=>window.NP_CONFIG?.turnstileSiteKey||"";
function authOptions(extra={}){if(captchaKey()&&!captchaToken)throw Error("Пройдите проверку, что вы не робот");return {...extra,...(captchaKey()?{captchaToken}: {})};}
function clearCaptcha(){captchaToken=null;if(captchaWidget!==null&&window.turnstile){try{window.turnstile.remove(captchaWidget)}catch{}}captchaWidget=null;}
let captchaLoader;
function setupCaptcha(){if(demo||!captchaKey()||!document.querySelector("#np-captcha"))return;clearCaptcha();if(!captchaLoader){captchaLoader=new Promise((ok,no)=>{if(window.turnstile)return ok();const s=document.createElement("script");s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";s.async=true;s.onload=ok;s.onerror=no;document.head.appendChild(s)});}
 captchaLoader.then(()=>{const el=document.querySelector("#np-captcha");if(!el||!window.turnstile||captchaWidget!==null)return;captchaWidget=window.turnstile.render(el,{sitekey:captchaKey(),callback:token=>{captchaToken=token},"expired-callback":()=>{captchaToken=null},"error-callback":()=>{captchaToken=null}})}).catch(()=>msg("Проверка безопасности не загрузилась; вход временно недоступен.",true));}
function authPage(){
 if(recovery&&user)return title("Новый пароль","Подтвердите новый пароль для аккаунта")+`<form class="panel" data-form="new-password">${input("password","Новый пароль",'type="password" minlength="12" required autocomplete="new-password"')}${input("confirm","Повторите пароль",'type="password" minlength="12" required autocomplete="new-password"')}<button class="primary">Сохранить</button></form>`;
 if(!user){if(authMode==="signup"&&!registrationEnabled)authMode="login";const mode=authMode;return title(mode==="signup"?"Регистрация":mode==="reset"?"Восстановление пароля":"Вход")+`<div class="detailgrid"><form class="panel" data-form="${mode}"><h3>${mode==="signup"?"Создать аккаунт":mode==="reset"?"Восстановить доступ":"Войти в свой аккаунт"}</h3>${input("email","Email",'type="email" required autocomplete="email"')}${mode==="reset"?"":input("password","Пароль",mode==="signup"?'type="password" minlength="12" required autocomplete="new-password"':'type="password" required autocomplete="current-password"')}${captchaKey()?'<div id="np-captcha"></div>':""}<button class="primary">${mode==="signup"?"Зарегистрироваться":mode==="reset"?"Отправить письмо":"Войти"}</button><div class="btnrow">${mode!=="login"?btn("Назад ко входу","auth-mode","login"):""}${mode!=="signup"&&registrationEnabled?btn("Создать аккаунт","auth-mode","signup"):""}${mode!=="reset"?btn("Забыли пароль?","auth-mode","reset"):""}</div></form><div class="panel"><h3>${registrationEnabled?"Аккаунт игрока":"Регистрация пока закрыта"}</h3><p class="muted">${registrationEnabled?"После регистрации подтверди email и заполни игровой профиль. Email и Telegram не показываются публично; в сетках виден Minecraft-ник.":"Сайт подключён к базе, но новые аккаунты пока не принимаются. Вход доступен только существующим аккаунтам."}</p></div></div>`;}
 return null;
}
function mfaPanel(){if(demo||!staff())return "";if(assurance==="aal2")return '<div class="success">Двухфакторная защита администратора подтверждена.</div>';const f=pendingFactor||mfaFactors.find(x=>x.status==="verified");return `<div class="panel" style="margin-bottom:14px"><h3>Защита администратора</h3><p class="muted">Для изменения турниров требуется одноразовый код из приложения-аутентификатора. Не отправляй код и секрет другим людям.</p>${pendingFactor?`<p>Добавь этот секрет в приложение-аутентификатор:</p><code class="mfa-secret">${esc(pendingFactor.secret)}</code>`:!f?btn("Настроить 2FA","mfa-enroll","","primary"):""}${f?`<form data-form="mfa" data-id="${esc(f.id)}">${input("code","Шестизначный код",'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"')}<button class="primary">Подтвердить</button></form>`:""}</div>`;}
async function loadAuthState(){if(!user){profile=null;role=null;assurance=null;mfaFactors=[];pendingFactor=null;entries=[];reports=[];return;}const identity=user.id;
 const [p,r,aal]=await Promise.all([query(api.from("np_profiles").select("*").eq("id",identity).maybeSingle()),query(api.from("np_roles").select("role").eq("user_id",identity).maybeSingle()),query(api.auth.mfa.getAuthenticatorAssuranceLevel())]);
 if(user?.id!==identity)return;profile=p;role=r?.role||null;assurance=aal?.currentLevel||null;
 if(staff()&&assurance!=="aal2"){const facts=await query(api.auth.mfa.listFactors());mfaFactors=facts.totp||[];}else{mfaFactors=[];pendingFactor=null;}
 [entries,reports]=await Promise.all([query(api.from("np_entries").select("*")),query(api.from("np_reports").select("*"))]);
}
async function authAction(action,id){
 if(action==="auth-mode"){authMode=id;page="account";return true;}
 if(action==="mfa-enroll"){if(!staff()||demo||assurance==="aal2")throw Error("Действие недоступно");const all=await query(api.auth.mfa.listFactors());for(const f of all.all||[]){if(f.factor_type==="totp"&&f.status==="unverified")await query(api.auth.mfa.unenroll({factorId:f.id}));}
 const f=await query(api.auth.mfa.enroll({factorType:"totp",friendlyName:"NullPoints Admin"}));pendingFactor={id:f.id,secret:f.totp.secret};return true;}
 return false;
}
async function authSubmit(type,f,id){
 if(!["login","signup","reset","new-password","mfa"].includes(type))return false;
 if(demo||!remoteReady)throw Error("Реальная авторизация пока недоступна");
 try{
 if(type==="login"){const data=await query(api.auth.signInWithPassword({email:f.email,password:f.password,options:authOptions()}));user=data.session?.user||null;page="account";msg("Вход выполнен");}
 else if(type==="signup"){if(!registrationEnabled)throw Error("Регистрация закрыта");const data=await query(api.auth.signUp({email:f.email,password:f.password,options:authOptions({emailRedirectTo:redirectBase()})}));user=data.session?.user||null;authMode="login";page="account";msg("Если регистрация доступна, проверь почту и подтверди email.");}
 else if(type==="reset"){await query(api.auth.resetPasswordForEmail(f.email,authOptions({redirectTo:redirectBase()+"?recover=1"})));authMode="login";msg("Если аккаунт существует, письмо для восстановления отправлено.");}
 else if(type==="new-password"){if(!recovery||!user||f.password!==f.confirm||f.password.length<12)throw Error("Проверь новый пароль");await query(api.auth.updateUser({password:f.password}));recovery=false;history.replaceState(null,"",redirectBase());msg("Пароль обновлён");}
 else if(type==="mfa"){if(!staff()||!/^\d{6}$/.test(f.code))throw Error("Введите шестизначный код");await query(api.auth.mfa.challengeAndVerify({factorId:id,code:f.code}));pendingFactor=null;page="admin";msg("Двухфакторная защита подтверждена");}
 return true;
 }finally{if(captchaWidget!==null&&window.turnstile){try{window.turnstile.reset(captchaWidget)}catch{}captchaToken=null;}}
}

const original=[{id:"vanilla",title:"Vanilla 2×2",kit:"Vanilla",team_size:2,capacity:16,starts_at:"2026-12-26T09:00:00Z",servers:["Aormio","Feelz","Pvpcult"],prize:"2 000 ₽ · 1 000 / 600 / 400 ₽",status:"open"},{id:"beast",title:"BEAST 1×1",kit:"BEAST",team_size:1,capacity:16,starts_at:"2026-12-11T09:00:00Z",servers:[],prize:"1 500 ₽",status:"completed",arch:"1. welfinnn · 2. Aryr4ek6969gay67 · 3. 3lou_h1zle"},{id:"op",title:"OP 2×2",kit:"OP",team_size:2,capacity:16,starts_at:"2026-11-28T09:00:00Z",servers:[],prize:"2 000 ₽",status:"completed",arch:"1. Opasniy_Troll + 3lou_h1zle · 2. ytggre + dahuphastel · 3. maksim113 + Evil_Prime_Loki"}];
const sample={tour:[...original,{id:"test",title:"Тестовый турнир OP",kit:"OP",team_size:1,capacity:4,starts_at:"2026-12-26T09:00:00Z",servers:["Aormio","Feelz"],prize:"Без призового фонда",status:"checkin"}],entries:[1,2,3,4].map(i=>({id:"e"+i,tournament_id:"test",captain:"demo"+i,captain_nick:"DemoPlayer"+i,partner:null,server:"Aormio",state:"ready"})),matches:[],news:[],reports:[]};
let db; try{db=JSON.parse(localStorage.getItem("np-safe-demo-1")||"null")}catch{} if(!db||!Array.isArray(db.tour))db=structuredClone(sample);
const save=()=>{try{localStorage.setItem("np-safe-demo-1",JSON.stringify(db))}catch{}};
const date=x=>new Date(x).toLocaleString("ru-RU",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Moscow"})+" МСК";
const title=(t,sub="",extra="")=>`<div class="head"><div><h2>${esc(t)}</h2>${sub?`<p class="muted">${esc(sub)}</p>`:""}</div>${extra}</div>`;
const btn=(label,action,id="",cl="secondary")=>`<button class="${cl}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const input=(name,label,opts="")=>`<label class="label">${esc(label)}<input class="field" name="${name}" ${opts}></label>`;
const select=(name,label,values,selected)=>`<label class="label">${esc(label)}<select class="field" name="${name}">${values.map(v=>`<option value="${esc(v)}"${String(v)===String(selected)?" selected":""}>${esc(v)}</option>`).join("")}</select></label>`;
function msg(s,err=false){$("#alert").innerHTML=s?`<div class="${err?"err":"success"}">${esc(s)}</div>`:""}
const admin=()=>staff()&&(demo||assurance==="aal2");
const getT=id=>tour.find(t=>t.id===id);
const label=e=>e?e.captain_nick+(e.partner_nick?" + "+e.partner_nick:""):"";
const own=e=>user&&(e.captain===user.id||e.partner===user.id);
async function query(q){let {data,error}=await q;if(error)throw Error(error.message);return data}
async function rpc(name,args={}){return query(api.rpc("np_"+name,args))}
async function refresh(){
 if(demo){tour=db.tour;entries=admin()?db.entries:db.entries.filter(own);matches=db.matches;reports=admin()?db.reports:db.reports.filter(r=>r.reporter===user?.id);news=db.news;counts={};db.entries.filter(e=>e.state!=="declined").forEach(e=>counts[e.tournament_id]=(counts[e.tournament_id]||0)+1);return}
 const [ts,ms,ns,settings]=await Promise.all([query(api.from("np_tournaments").select("*").order("starts_at",{ascending:false,nullsFirst:false})),query(api.from("np_matches").select("*")),query(api.from("np_announcements").select("*").order("created_at",{ascending:false})),query(api.from("np_settings").select("registration_enabled").eq("single_row",true).single())]);
 tour=ts;matches=ms;news=ns;registrationEnabled=settings.registration_enabled===true&&Boolean(captchaKey());counts=Object.fromEntries((await rpc("counts")).map(x=>[x.tournament_id,Number(x.used)]));
 await loadAuthState();audit=admin()?await query(api.from("np_audit").select("action,target,created_at").order("created_at",{ascending:false}).limit(20)):[];
}
function cards(ts){return ts.length?`<div class="cards">${ts.map(t=>`<article class="card"><span class="tag ${t.status==="open"?"live":""}">${esc(stages[t.status])}</span><div class="kitlogo">${esc(t.kit.slice(0,5))}</div><h3>${esc(t.title)}</h3><div class="sub">${t.team_size}×${t.team_size} · ${esc(prizeText(t))}</div><div class="progress"><span style="width:${Math.min(100,historicalCount(t)/t.capacity*100)}%"></span></div><div class="sub">${historicalCount(t)}/${t.capacity} ${t.team_size===2?"команд":"игроков"}</div><div class="cardfoot">${esc(eventDate(t))}${btn("Подробнее","detail",t.id)}</div></article>`).join("")}</div>`:`<div class="empty">Турниров в этой категории пока нет.</div>`}
function detail(t){if(!t)return '<div class="empty">Выберите турнир.</div>';const mine=entries.find(e=>e.tournament_id===t.id&&own(e)&&e.state!=="declined");
 return title(t.title,stages[t.status],btn("← К турнирам","page","tournaments"))+`<div class="detailgrid"><div class="panel"><div class="detailstats"><div><small>Кит</small><b>${esc(t.kit)}</b></div><div><small>Формат</small><b>${t.team_size}×${t.team_size}</b></div><div><small>Заполнено</small><b>${historicalCount(t)}/${t.capacity}</b></div><div><small>Начало</small><b>${esc(eventDate(t))}</b></div><div class="full"><small>Призы</small><b>${esc(prizeText(t))}</b></div></div>${prizeDetail(t)}${mine?`<div class="success">Заявка: ${esc(states[mine.state])}. Сервер: ${esc(mine.server)}.</div>${mine.state==="invited"&&mine.partner===user.id?btn("Принять приглашение","accept",mine.id,"primary")+btn("Отклонить","decline",mine.id):""}${mine.state==="accepted"&&mine.captain===user.id&&t.status==="checkin"?btn("Подтвердить готовность","ready",mine.id,"primary"):""}${["open","checkin"].includes(t.status)&&own(mine)?btn("Отменить заявку","cancel",mine.id):""}`:t.status==="open"?user&&profile?`<form data-form="join" data-id="${esc(t.id)}">${select("server","Предпочитаемый сервер",t.servers)}${t.team_size===2?input("partner","Minecraft-ник тиммейта",'required maxlength="16" placeholder="DemoPlayer2"'):""}<p class="sub">Вступление бесплатное. В командном формате тиммейт должен принять приглашение.</p><button class="primary">Принять участие</button></form>`:btn(user?"Заполнить профиль":"Войти для участия","page","account","primary"):""}<div class="btnrow">${btn("Открыть сетку","bracket",t.id)}</div>${t.arch?`<p><b>Архив результатов:</b> ${esc(t.arch)}</p>`:""}</div><div class="panel"><h3>Правила</h3><ul class="rules"><li>Бесплатное участие, без ставок.</li><li>Сторонние читы и ПО запрещены.</li><li>Выбери удобный сервер.</li><li>После матча отправь счёт; спор решает администрация.</li><li>Не передавай пароли и личные файлы.</li></ul></div></div>`;
}
function bracket(t){if(!t)return '<div class="empty">Выберите турнир.</div>';let ms=matches.filter(m=>m.tournament_id===t.id),max=Math.max(0,...ms.map(m=>m.round));let rounds=[...new Set(ms.map(m=>m.round))].sort((a,b)=>(a||999)-(b||999));return title("Турнирная сетка",t.title,btn("Обновить","refresh"))+`<div class="filterbar" aria-label="Выбор турнира">${tour.map(x=>btn(x.title,"bracket",x.id,x.id===t.id?"primary":"secondary")).join("")}</div>${archived(t)?archiveBracket(t):!ms.length?`<div class="empty">${t.arch?esc(t.arch):"Сетка появится после подтверждения готовности и жеребьёвки."}</div>`:`<div class="bracket">${rounds.map(r=>`<div class="round"><h4>${r===0?"Матч за 3 место":r===max?"Финал":r===max-1?"Полуфиналы":r===max-2?"Четвертьфиналы":"Раунд "+r}</h4>${ms.filter(m=>m.round===r).sort((a,b)=>a.slot-b.slot).map(m=>{let my=entries.some(e=>own(e)&&[m.a,m.b].includes(e.id));return `<div class="match"><div class="team ${m.winner&&m.winner===m.a?"winner":""}"><span>${esc(m.a_name||"Ожидание")}</span><b>${m.score_a??"–"}</b></div><div class="team ${m.winner&&m.winner===m.b?"winner":""}"><span>${esc(m.b_name||"Ожидание")}</span><b>${m.score_b??"–"}</b></div>${m.a&&m.b&&!m.winner&&(admin()||my)?`<form class="scoreform" data-form="${admin()?"score":"report"}" data-id="${esc(m.id)}"><input type="number" aria-label="Счёт первой команды" name="a" min="0" max="99" required><input type="number" aria-label="Счёт второй команды" name="b" min="0" max="99" required><button class="primary">${admin()?"Подтвердить":"Отправить"}</button></form>`:""}${admin()?reports.filter(x=>x.match_id===m.id).map(x=>`<div class="matchnote">Заявленный счёт: ${x.score_a} : ${x.score_b}</div>`).join(""):""}</div>`}).join("")}</div>`).join("")}</div>${livePodium(t,ms,max)}`}`;} 
function account(){
 if(!demo){const auth=authPage();if(auth!==null)return auth;}
 if(!user)return title("Аккаунт")+`<div class="panel"><h3>Попробуй сайт без личных данных</h3><p class="muted">Тестовые роли действуют только в локальной демонстрации.</p><div class="btnrow">${btn("Демо-игрок","demo-user","demo1","primary")}${btn("Демо-тиммейт","demo-user","demo2")}${btn("Демо-администратор","demo-admin")}</div></div>`;
 return title("Личный кабинет",admin()?"Администратор":staff()?"Требуется 2FA":"Игрок",btn("Выйти","logout"))+mfaPanel()+`<div class="panel"><h3>${esc(profile?.nick||"Заполни игровой профиль")}</h3>${!demo?`<form data-form="profile" class="formgrid">${input("nick","Minecraft-ник",`required pattern="[A-Za-z0-9_]{3,16}" value="${esc(profile?.nick||"")}"`)}${input("telegram","Telegram (необязательно)",`placeholder="@username" value="${esc(profile?.telegram||"")}"`)}<button class="primary full">Сохранить</button></form>`:""}</div><div class="panel" style="margin-top:12px"><h3>Мои турниры</h3>${entries.filter(e=>own(e)&&e.state!=="declined").map(e=>`<div class="listline"><div><b>${esc(getT(e.tournament_id)?.title)}</b><div class="sub">${esc(states[e.state])} · ${esc(e.server)}</div></div>${btn("Открыть","detail",e.tournament_id)}</div>`).join("")||'<p class="muted">Нет заявок.</p>'}</div>`;
}
function auditPanel(){return demo?"":`<div class="panel" style="margin-top:14px"><h3>Последние действия</h3>${audit.length?audit.map(a=>`<div class="listline"><b>${esc(({create:"Создан турнир",edit_prizes:"Изменены призовые",checkin:"Открыт чек-ин",start:"Проведена жеребьёвка",score:"Подтверждён результат",announce:"Опубликован анонс"})[a.action]||a.action)}</b><span class="sub">${esc(date(a.created_at))}</span></div>`).join(""):'<p class="muted">История пока пуста.</p>'}</div>`;}
function adminPage(){if(!admin())return staff()?title("Панель администратора")+mfaPanel():'<div class="err">Доступ запрещён.</div>';return title("Панель администратора","Управление турнирами и результатами")+`<div class="detailgrid"><form class="panel formgrid" data-form="create"><h3 class="full">Новый турнир</h3>${input("title","Название",'required maxlength="100"')}${select("kit","Кит",kits)}${select("size","Игроков в команде",[1,2])}${select("capacity","Команд / игроков",[2,4,8,16,32],16)}${input("start","Дата и время (МСК)",'type="datetime-local" required')}${prizeForm()}${input("servers","Серверы через запятую",'required placeholder="Aormio, Feelz"')}<button class="primary full">Создать турнир</button></form><form class="panel" data-form="announce"><h3>Анонс розыгрыша</h3>${input("title","Название",'required maxlength="100"')}<label class="label">Условия и информация<textarea class="field" name="body" required maxlength="1000"></textarea></label><p class="sub">Только информационные анонсы бесплатных событий. Нет оплаты, ставок и случайного выбора победителя в этой версии.</p><button class="primary">Опубликовать анонс</button></form></div><div class="panel admin-summary"><h3>Управление турнирами</h3>${tour.map(t=>`<div class="listline"><div><b>${esc(t.title)}</b><div class="sub">${esc(stages[t.status])} · ${historicalCount(t)}/${t.capacity}</div></div><div class="btnrow">${t.status==="open"?btn("Открыть чек-ин","checkin",t.id):""}${t.status==="checkin"?btn("Жеребьёвка","start",t.id,"primary"):""}${!archived(t)&&["open","checkin"].includes(t.status)?btn("Призовые","edit-prizes",t.id):""}${btn("Сетка","bracket",t.id)}</div></div>`).join("")}</div><div class="panel"><h3>Заявки</h3>${entries.map(e=>`<div class="listline"><div><b>${esc(label(e))}</b><div class="sub">${esc(getT(e.tournament_id)?.title)} · ${esc(e.server)}</div></div><span class="tag">${esc(states[e.state])}</span></div>`).join("")||'<p class="muted">Заявок пока нет.</p>'}</div>${auditPanel()}`;}
function render(){ $("#mode").textContent=demo?"Демо · Данные только в этом браузере. Не вводите настоящие пароли и личные данные.":registrationEnabled?"Общая база данных · Регистрация открыта":"Общая база данных · Регистрация новых игроков закрыта";$("#mode").classList.toggle("live",!demo);$("#admin").hidden=!staff();$("#account").textContent=user?"Профиль":"Войти";document.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));let t=getT(selected)||tour[0];let body="";
 if(page==="home"){let active=tour.find(t=>t.status==="open");body=`<div class="hero"><div><div class="eyebrow">Minecraft · NullPoints</div><h1>Играй. Побеждай.<br>Забирай своё.</h1><p>Турниры по Minecraft, честное соперничество и командная игра.</p><div class="btnrow">${btn("Смотреть турниры","page","tournaments","primary")}${btn("Открыть сетку","page","bracket")}</div></div><aside class="feature"><small>Ближайшее событие</small><div><strong>${esc(active?.title||"Новые турниры скоро")}</strong><small>${active?esc(eventDate(active)):""}</small></div>${active?btn("Подробнее","detail",active.id):""}</aside></div><div class="stats"><div class="stat"><b>${tour.filter(t=>t.status==="completed").length}</b><span>Завершено турниров</span></div><div class="stat"><b>${tour.filter(t=>t.status==="open").length}</b><span>Открыта регистрация</span></div><div class="stat"><b>8</b><span>Китов</span></div></div>${title("Турниры","",btn("Все турниры","page","tournaments"))}${cards(tour.slice(0,3))}`;}
 else if(page==="tournaments")body=title("Турниры","Выбери нужный кит.")+`<div class="filterbar">${["Все",...kits].map(k=>btn(k,"filter",k,k===filter?"primary":"secondary")).join("")}</div>`+cards(tour.filter(t=>filter==="Все"||t.kit===filter));
 else if(page==="detail")body=detail(t);else if(page==="bracket")body=bracket(t);else if(page==="account")body=account();else if(page==="admin")body=adminPage();else if(page==="edit-prizes")body=editPrizes(t);else if(page==="news")body=title("Розыгрыши","Анонсы и результаты")+(news.length?news.map(n=>`<article class="panel"><h3>${esc(n.title)}</h3><p style="white-space:pre-wrap">${esc(n.body)}</p></article>`).join(""):'<div class="empty">Пока нет анонсов.</div>');
 clearCaptcha();$("#content").innerHTML='<div class="section">'+body+'</div>';setupCaptcha();
}
async function update(action,id){if(action==="refresh")return;if(!demo&&await authAction(action,id))return;if(action==="page"){page=id;window.scrollTo?.({top:0,behavior:"auto"});return}if(action==="filter"){filter=id;return}if(action==="detail"||action==="bracket"||action==="edit-prizes"){page=action;selected=id;window.scrollTo?.({top:0,behavior:"auto"});return}
 if(action==="logout"){if(!demo)await query(api.auth.signOut());user=null;role=null;profile=null;assurance=null;pendingFactor=null;recovery=false;page="home";return}
 if(action==="demo-user"||action==="demo-admin"){if(!demo)return;user={id:action==="demo-admin"?"demo-admin":id};role=action==="demo-admin"?"owner":null;profile={nick:action==="demo-admin"?"DemoAdmin":"DemoPlayer"+id.slice(-1)};page=admin()?"admin":"account";return}
 if(demo){let e=db.entries.find(x=>x.id===id),t=db.tour.find(x=>x.id===id);if(["accept","decline","ready","cancel"].includes(action)){if(!e||!own(e))throw Error("Нет доступа");e.state=action==="accept"?"accepted":action==="ready"?"ready":"declined"}else if(action==="checkin"||action==="start"){if(!admin())throw Error("Недостаточно прав");if(action==="checkin"){t.status="checkin"}else{let ready=db.entries.filter(e=>e.tournament_id===id&&e.state==="ready");let n=ready.length;if(![2,4,8,16,32].includes(n))throw Error("Нужно 2, 4, 8, 16 или 32 готовых участника/команды");for(let i=n-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[ready[i],ready[j]]=[ready[j],ready[i]]}for(let r=1,s=n/2;s>=1;r++,s/=2){for(let i=1;i<=s;i++){let a=r===1?ready[2*i-2]:null,b=r===1?ready[2*i-1]:null;db.matches.push({id:crypto.randomUUID(),tournament_id:id,round:r,slot:i,a:a?.id,b:b?.id,a_name:label(a),b_name:label(b)})}}if(n>=4)db.matches.push({id:crypto.randomUUID(),tournament_id:id,round:0,slot:1});t.status="live";page="bracket";selected=id}}save();return}
 if(action==="accept"||action==="decline")await rpc("respond",{p_entry:id,p_accept:action==="accept"});else if(action==="ready"||action==="cancel")await rpc(action,{p_entry:id});else if(action==="checkin"||action==="start"){await rpc(action,{p_tid:id});if(action==="start"){page="bracket";selected=id}}
}
async function submit(form){const f=Object.fromEntries(new FormData(form)),type=form.dataset.form,id=form.dataset.id;
 if(await authSubmit(type,f,id))return;
 if(type==="profile"){await rpc("set_profile",{p_nick:f.nick,p_telegram:f.telegram});msg("Профиль сохранён");return}
 if(type==="join"){if(!user||!profile)throw Error("Войдите и заполните профиль");if(demo){let t=getT(id),partner=t.team_size===2?["demo1","demo2"].find(d=>"demoplayer"+d.slice(-1)===f.partner.toLowerCase()):null;if(t.team_size===2&&(!partner||partner===user.id))throw Error("Для теста используй DemoPlayer1 или DemoPlayer2");if(db.entries.some(e=>e.tournament_id===id&&e.state!=="declined"&&[e.captain,e.partner].some(x=>x&&(x===user.id||x===partner))))throw Error("Игрок уже записан");if((counts[id]||0)>=t.capacity)throw Error("Нет мест");db.entries.push({id:crypto.randomUUID(),tournament_id:id,captain:user.id,captain_nick:profile.nick,partner,partner_nick:partner?"DemoPlayer"+partner.slice(-1):null,server:f.server,state:partner?"invited":"accepted"});save()}else await rpc("join",{p_tid:id,p_server:f.server,p_partner:f.partner||null});msg("Заявка сохранена");return}
 if(type==="edit-prizes"){if(!admin())throw Error("Недостаточно прав");const t=getT(id);if(!t||archived(t)||!["open","checkin"].includes(t.status))throw Error("Редактирование недоступно");const prizes=readPrizes(f,t.capacity);if(demo){t.prizes=prizes;t.prize=JSON.stringify(prizes);save()}else await rpc("edit_prizes",{p_tid:id,p_prizes:prizes});page="admin";msg("Призовые сохранены");return}

 if(type==="create"){if(!admin())throw Error("Недостаточно прав");const cap=Number(f.capacity);if(![2,4,8,16,32].includes(cap))throw Error("Некорректное количество мест");const prizes=readPrizes(f,cap);
 const encoded=JSON.stringify(prizes);

 let v={title:f.title.trim(),kit:f.kit,team_size:Number(f.size),capacity:cap,starts_at:new Date(f.start+":00+03:00").toISOString(),servers:f.servers.split(",").map(x=>x.trim()).filter(Boolean),prize:encoded,prizes,status:"open"};if(!v.servers.length)throw Error("Добавь сервер");if(demo){db.tour.unshift({id:crypto.randomUUID(),...v});save()}else await rpc("create",{p_title:v.title,p_kit:v.kit,p_size:v.team_size,p_capacity:v.capacity,p_start:v.starts_at,p_servers:v.servers,p_prizes:v.prizes});msg("Турнир создан");return}
 if(type==="announce"){if(!admin())throw Error("Недостаточно прав");if(demo){db.news.unshift({id:crypto.randomUUID(),title:f.title,body:f.body});save()}else await rpc("announce",{p_title:f.title,p_body:f.body});msg("Анонс опубликован");return}
 if(type==="score"||type==="report"){const a=Number(f.a),b=Number(f.b);if(a===b||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>99||b>99)throw Error("Введите корректный счёт");if(demo){let m=db.matches.find(x=>x.id===id);if(!m||m.winner||!m.a||!m.b)throw Error("Матч недоступен");if(type==="report"){db.reports=db.reports.filter(x=>x.match_id!==id||x.reporter!==user.id);db.reports.push({match_id:id,reporter:user.id,score_a:a,score_b:b})}else{if(!admin())throw Error("Недостаточно прав");let max=Math.max(...db.matches.filter(x=>x.tournament_id===m.tournament_id).map(x=>x.round));m.winner=a>b?m.a:m.b;m.score_a=a;m.score_b=b;let wn=a>b?m.a_name:m.b_name,l=a>b?m.b:m.a,ln=a>b?m.b_name:m.a_name;if(m.round>0&&m.round<max){let next=db.matches.find(x=>x.tournament_id===m.tournament_id&&x.round===m.round+1&&x.slot===Math.ceil(m.slot/2)),side=m.slot%2?"a":"b";next[side]=m.winner;next[side+"_name"]=wn;if(m.round===max-1){let bronze=db.matches.find(x=>x.tournament_id===m.tournament_id&&x.round===0);if(bronze){bronze[side]=l;bronze[side+"_name"]=ln}}}if(db.matches.filter(x=>x.tournament_id===m.tournament_id).every(x=>x.winner))getT(m.tournament_id).status="completed"}save()}else await rpc(type,{p_match:id,p_a:a,p_b:b,...(type==="report"?{p_note:""}:{})});msg("Результат сохранён");}
}
async function run(fn){if(!demo&&!remoteReady){msg("База данных пока недоступна.",true);return;}if(busy)return;busy=true;msg("");try{await fn();await refresh();render()}catch(e){msg(e.message||"Не удалось выполнить действие",true)}finally{busy=false}}
document.addEventListener("click",e=>{let b=e.target.closest("button");if(!b)return;if(b.dataset.page)run(()=>update("page",b.dataset.page));else if(b.dataset.action){e.preventDefault();run(()=>update(b.dataset.action,b.dataset.id))}else if(b.id==="account")run(()=>update("page","account"));else if(b.id==="admin")run(()=>update("page","admin"))});
document.addEventListener("change",e=>{const f=e.target.closest('form[data-form="create"],form[data-form="edit-prizes"]');if(f&&["capacity","prizeCount"].includes(e.target.name))refreshPrizeInputs(f)});
document.addEventListener("input",e=>{const f=e.target.closest('form[data-form="create"],form[data-form="edit-prizes"]');if(f&&e.target.name?.startsWith("prize_"))updatePrizeTotal(f)});
document.addEventListener("submit",e=>{if(e.target.dataset.form){e.preventDefault();run(()=>submit(e.target))}});
async function init(){
 const c=window.NP_CONFIG||{};if(c.url||c.publishableKey){demo=false;
  try{
   if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url||"")||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(c.publishableKey||""))throw Error("Нужен публичный publishable key, не секретный ключ");
   await new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1";s.onload=ok;s.onerror=no;document.head.appendChild(s)});
   api=window.supabase.createClient(c.url,c.publishableKey,{auth:{flowType:"pkce",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
   // Event callbacks must not await other Auth methods synchronously.
   api.auth.onAuthStateChange((event,session)=>{const priorId=user?.id;user=session?.user||null;if(priorId!==user?.id){pendingFactor=null;role=null;assurance=null;}if(event==="PASSWORD_RECOVERY"){recovery=true;page="account"}if(remoteReady&&(event==="PASSWORD_RECOVERY"||event==="SIGNED_OUT"||event==="MFA_CHALLENGE_VERIFIED"))setTimeout(()=>run(async()=>{}),0);});
   const session=await query(api.auth.getSession());user=session.session?.user||null;
   if(user&&new URLSearchParams(location.search).get("recover")==="1"){recovery=true;page="account";}
   await refresh();remoteReady=true;render();
   // Only refresh non-form views automatically. Never erase a form being filled.
   setInterval(()=>{if(!busy&&document.visibilityState==="visible"&&["home","tournaments","news"].includes(page))run(async()=>{});},30000);
   return;
  }catch(e){remoteReady=false;$("#mode").textContent="База данных недоступна. Регистрация выключена.";$("#content").innerHTML='<div class="err">Подключение не проверено. Вход и заявки отключены.</div>';$("#account").hidden=true;$("#admin").hidden=true;return;}
 }
 await refresh();render();
}
init();
