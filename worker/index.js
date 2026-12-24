import {SignJWT,jwtVerify,importPKCS8,createRemoteJWKSet} from "jose";
const JWKS=createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status})};
const int=n=>({integerValue:String(n)}), str=s=>({stringValue:s});
const dec=v=>v==null?v:"integerValue" in v?Number(v.integerValue):"arrayValue" in v?(v.arrayValue.values||[]).map(dec):"mapValue" in v?obj(v.mapValue.fields):Object.values(v)[0];
const obj=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,dec(v)]));

async function store(env){
  const sa=JSON.parse(env.SERVICE_ACCOUNT);
  const jwt=await new SignJWT({scope:"https://www.googleapis.com/auth/datastore"}).setProtectedHeader({alg:"RS256"})
    .setIssuer(sa.client_email).setAudience("https://oauth2.googleapis.com/token").setIssuedAt().setExpirationTime("10m")
    .sign(await importPKCS8(sa.private_key,"RS256"));
  const tok=await (await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt})})).json();
  const root=`projects/${env.PROJECT_ID}/databases/(default)/documents`;
  const post=async(op,body)=>{
    const r=await fetch(`https://firestore.googleapis.com/v1/${root}:${op}`,{method:"POST",headers:{authorization:"Bearer "+tok.access_token,"content-type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok) throw Object.assign(Error("ระบบฐานข้อมูลขัดข้อง ลองใหม่"),{status:r.status});
    return r.json();
  };
  const doc=p=>`${root}/${p}`;
  const get=async(paths,transaction)=>{
    const res=await post("batchGet",{documents:paths.map(doc),transaction});
    return paths.map(p=>{const f=res.find(x=>x.found?.name===doc(p));return f?obj(f.found.fields):null});
  };
  return {post,doc,get};
}
const conf=async db=>({free:100,price:10,pack:100,...(await db.get(["settings/site"]))[0]});

async function vote(env,user,{rid,id,n}){
  const ok=x=>typeof x==="string"&&/^[A-Za-z0-9]+$/.test(x);
  if(!ok(rid)||!ok(id)||!Number.isInteger(n)||n<1||n>10000) fail("ข้อมูลไม่ถูกต้อง");
  const db=await store(env), {free:FREE}=await conf(db);
  for(let i=0;;i++){
    try{
      const {transaction}=await db.post("beginTransaction",{});
      const [u,r,c]=await db.get([`users/${user.sub}`,`rounds/${rid}`,`contestants/${id}`],transaction);
      const now=Date.now();
      if(!r||!c||!r.ids?.includes(id)) fail("ไม่พบผู้เข้าประกวดในรอบนี้",404);
      if(!r.open||(r.start&&now<Date.parse(r.start))||(r.end&&now>Date.parse(r.end))) fail("รอบนี้ไม่ได้เปิดโหวต");
      const used=u?.freeUsed||0, paid=u?.paid||0;
      const free=Math.max(0,Math.min(n,FREE-used)), rest=n-free;
      if(rest>paid) fail("โหวตคงเหลือไม่พอ");
      await db.post("commit",{transaction,writes:[
        {update:{name:db.doc(`users/${user.sub}`),fields:{freeUsed:int(used+free),paid:int(paid-rest),email:str(user.email||"")}},updateMask:{fieldPaths:["freeUsed","paid","email"]}},
        {transform:{document:db.doc(`rounds/${rid}`),fieldTransforms:[{fieldPath:`scores.\`${id}\``,increment:int(n)}]}}
      ]});
      return {};
    }catch(e){ if(e.status!==409||i>=4) throw e; }
  }
}

async function buy(env,user,{packs}){
  if(!Number.isInteger(packs)||packs<1||packs>1000) fail("จำนวนไม่ถูกต้อง");
  const c=await conf(await store(env));
  const body=new URLSearchParams({mode:"payment","payment_method_types[0]":"promptpay",
    "line_items[0][quantity]":packs,"line_items[0][price_data][currency]":"thb",
    "line_items[0][price_data][unit_amount]":Math.round(Math.max(10,c.price)*100),
    "line_items[0][price_data][product_data][name]":c.pack+" โหวต",
    "metadata[uid]":user.sub,"metadata[votes]":packs*c.pack,
    success_url:env.SITE_URL+"/?paid=1",cancel_url:env.SITE_URL});
  const s=await (await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{authorization:"Bearer "+env.STRIPE_SECRET_KEY},body})).json();
  if(!s.url) fail("สร้างรายการชำระเงินไม่สำเร็จ",502);
  return {url:s.url};
}

async function webhook(env,req){
  const raw=await req.text(), sig=req.headers.get("stripe-signature")||"";
  const t=sig.match(/t=(\d+)/)?.[1];
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  let valid=false;
  for(const [,h] of sig.matchAll(/v1=([0-9a-f]{64})/g))
    valid ||= await crypto.subtle.verify("HMAC",key,Uint8Array.from(h.match(/../g),x=>parseInt(x,16)),new TextEncoder().encode(`${t}.${raw}`));
  if(!valid||Math.abs(Date.now()/1000-t)>300) return new Response("bad signature",{status:400});
  const e=JSON.parse(raw), s=e.data.object;
  if(["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(e.type)&&s.payment_status==="paid"&&s.metadata?.uid){
    const db=await store(env), votes=Number(s.metadata.votes);
    try{
      await db.post("commit",{writes:[
        {update:{name:db.doc("payments/"+s.id),fields:{uid:str(s.metadata.uid),votes:int(votes),satang:int(s.amount_total),at:{timestampValue:new Date().toISOString()}}},currentDocument:{exists:false}},
        {transform:{document:db.doc("users/"+s.metadata.uid),fieldTransforms:[{fieldPath:"paid",increment:int(votes)}]}}
      ]});
    }catch(x){ if(x.status!==409) throw x; } // เคยเติมแล้ว
  }
  return new Response("ok");
}

export default {async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path==="/stripeWebhook") return webhook(env,req);
  const headers={"access-control-allow-origin":env.SITE_URL,"access-control-allow-headers":"authorization,content-type"};
  if(req.method==="OPTIONS") return new Response(null,{headers});
  const run={"/vote":vote,"/buy":buy}[path];
  if(!run||req.method!=="POST") return new Response("not found",{status:404,headers});
  try{
    let user;
    try{
      user=(await jwtVerify((req.headers.get("authorization")||"").slice(7),JWKS,{issuer:"https://securetoken.google.com/"+env.PROJECT_ID,audience:env.PROJECT_ID})).payload;
    }catch{ fail("กรุณาล็อกอินใหม่",401); }
    if(user.firebase?.sign_in_provider!=="google.com") fail("กรุณาล็อกอินด้วย Google",401);
    return Response.json(await run(env,user,await req.json()),{headers});
  }catch(e){ return Response.json({error:e.message},{status:e.status||500,headers}); }
}};
