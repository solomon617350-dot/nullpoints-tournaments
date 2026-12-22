const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const nodes=new Map(),storage=new Map(),calls=[];
const doc={querySelector:s=>{if(s==="#np-captcha")return null;if(!nodes.has(s))nodes.set(s,{innerHTML:"",classList:{toggle(){}},textContent:"",hidden:false});return nodes.get(s)},querySelectorAll:()=>[],addEventListener(){}};
const mock={rpc:async(name,args)=>{calls.push([name,args]);return {data:null,error:null}},auth:{
 signInWithPassword:async(args)=>{calls.push(["login",args]);return {data:{session:{user:{id:"u"}}},error:null}},
 signUp:async(args)=>{calls.push(["signup",args]);return {data:{session:null},error:null}},
 mfa:{challengeAndVerify:async(args)=>{calls.push(["mfa",args]);return {data:{},error:null}}}
}};
const ctx=vm.createContext({document:doc,window:{NP_CONFIG:{},scrollTo(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},structuredClone,crypto:crypto.webcrypto,FormData:function(form){return Object.entries(form.fields)},console,location:{href:"https://example.test/actual/"},mock});
vm.runInContext(fs.readFileSync(__dirname+"/app.js","utf8"),ctx);
const run=x=>vm.runInContext(x,ctx);
(async()=>{
 await run(`(async()=>{await refresh();demo=false;remoteReady=true;api=mock;user={id:"u"};role="owner";assurance="aal1";page="admin"})()`);
 assert.equal(run("admin()"),false);
 assert.match(run("adminPage()"),/Защита администратора/);
 await assert.rejects(run(`submit({dataset:{form:"create"},fields:{}})`),/Недостаточно прав/);
 await run(`submit({dataset:{form:"mfa",id:"factor"},fields:{code:"123456"}})`);
 assert.equal(calls.at(-1)[0],"mfa");
 run('assurance="aal2"');assert.equal(run("admin()"),true);
 await run(`submit({dataset:{form:"create"},fields:{title:"Test tournament",kit:"Axe",size:"2",capacity:"8",start:"2027-01-01T12:00",servers:"Feelz, Aormio",prizeCount:"4",prize_1:"1000",prize_2:"600",prize_3:"400",prize_4:"200"}})`);
 assert.equal(calls.at(-1)[0],"np_create");assert.deepEqual(Array.from(calls.at(-1)[1].p_prizes),[1000,600,400,200]);
 run('tour=[{id:"uuid-test",title:"Test",kit:"OP",capacity:16,team_size:1,prizes:[200],status:"open",starts_at:"2027-01-01T12:00:00Z"}]');
 await run(`submit({dataset:{form:"edit-prizes",id:"uuid-test"},fields:{prizeCount:"2",prize_1:"150",prize_2:"50"}})`);
 assert.equal(calls.at(-1)[0],"np_edit_prizes");assert.deepEqual(Array.from(calls.at(-1)[1].p_prizes),[150,50]);
 run('user=null;role=null;assurance=null;registrationEnabled=false;authMode="signup"');
 assert.doesNotMatch(run("authPage()"),/data-form="signup"/);
 await assert.rejects(run(`submit({dataset:{form:"signup"},fields:{email:"example@test.invalid",password:"unused"}})`),/Регистрация закрыта/);
 run('registrationEnabled=true;authMode="signup"');assert.match(run("authPage()"),/data-form="signup"/);
 await run(`submit({dataset:{form:"signup"},fields:{email:"example@test.invalid",password:"test-mock-password"}})`);
 assert.equal(calls.at(-1)[0],"signup");assert.equal(calls.at(-1)[1].options.emailRedirectTo,"https://example.test/actual/");
 run('tour=[{id:"some-real-uuid",archive_key:"beast",archive_date:"2026-12-11",title:"BEAST 1×1",kit:"BEAST",team_size:1,capacity:16,prizes:[750,450,300],status:"completed"}]');
 assert.match(run('bracket(tour[0])'),/Победители турнира/);assert.match(run('cards(tour)'),/16\/16/);
 const windowTest=run('prizeText(tour[0]).replace(/\\s/g,"")');assert.equal(windowTest,"1500₽");
 console.log("PASS: mock remote auth gate, MFA UI denial and challenge, prize array RPCs, signup closed by default, archive UUID mapping. NO live Auth/database tested.");
})().catch(e=>{console.error(e);process.exit(1)});
