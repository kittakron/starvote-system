const {onCall,onRequest,HttpsError}=require("firebase-functions/v2/https");
const {defineSecret,defineString}=require("firebase-functions/params");
const admin=require("firebase-admin");
const Stripe=require("stripe");
admin.initializeApp();
const db=admin.firestore(), inc=admin.firestore.FieldValue.increment;
const KEY=defineSecret("STRIPE_SECRET_KEY"), HOOK=defineSecret("STRIPE_WEBHOOK_SECRET");
const SITE=defineString("SITE_URL");
const conf=async()=>({free:100,price:10,pack:100,...(await db.doc("settings/site").get()).data()});
const uidOf=req=>{
  if(req.auth?.token.firebase.sign_in_provider!=="google.com") throw new HttpsError("unauthenticated","กรุณาล็อกอินด้วย Google");
  return req.auth.uid;
};

exports.vote=onCall(async req=>{
  const uid=uidOf(req), {rid,id,n}=req.data||{};
  const ok=x=>typeof x==="string"&&/^[A-Za-z0-9]+$/.test(x);
  if(!ok(rid)||!ok(id)||!Number.isInteger(n)||n<1||n>10000) throw new HttpsError("invalid-argument","ข้อมูลไม่ถูกต้อง");
  const {free:FREE}=await conf(), user=db.doc("users/"+uid), round=db.doc("rounds/"+rid);
  await db.runTransaction(async t=>{
    const [u,r,c]=await t.getAll(user,round,db.doc("contestants/"+id));
    const d=r.data(), now=Date.now();
    if(!d||!c.exists||!d.ids.includes(id)) throw new HttpsError("not-found","ไม่พบผู้เข้าประกวดในรอบนี้");
    if(!d.open||(d.start&&now<Date.parse(d.start))||(d.end&&now>Date.parse(d.end))) throw new HttpsError("failed-precondition","รอบนี้ไม่ได้เปิดโหวต");
    const used=u.data()?.freeUsed||0, paid=u.data()?.paid||0;
    const free=Math.max(0,Math.min(n,FREE-used)), rest=n-free;
    if(rest>paid) throw new HttpsError("failed-precondition","โหวตคงเหลือไม่พอ");
    t.set(user,{freeUsed:used+free,paid:paid-rest,email:req.auth.token.email||""},{merge:true});
    t.update(round,{["scores."+id]:inc(n)});
  });
});

exports.buy=onCall({secrets:[KEY]},async req=>{
  const uid=uidOf(req), packs=req.data?.packs;
  if(!Number.isInteger(packs)||packs<1||packs>1000) throw new HttpsError("invalid-argument","จำนวนไม่ถูกต้อง");
  const c=await conf();
  const s=await new Stripe(KEY.value()).checkout.sessions.create({
    mode:"payment", payment_method_types:["promptpay"],
    line_items:[{quantity:packs,price_data:{currency:"thb",unit_amount:Math.round(Math.max(10,c.price)*100),product_data:{name:c.pack+" โหวต"}}}],
    metadata:{uid,votes:String(packs*c.pack)},
    success_url:SITE.value()+"/?paid=1", cancel_url:SITE.value()
  });
  return {url:s.url};
});

exports.stripeWebhook=onRequest({secrets:[KEY,HOOK]},async(req,res)=>{
  let e;
  try{e=new Stripe(KEY.value()).webhooks.constructEvent(req.rawBody,req.headers["stripe-signature"],HOOK.value())}
  catch{return res.status(400).send("bad signature")}
  const s=e.data.object;
  if(["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(e.type)&&s.payment_status==="paid"){
    const pay=db.doc("payments/"+s.id);
    await db.runTransaction(async t=>{
      if((await t.get(pay)).exists) return; // กันเติมซ้ำ
      const votes=Number(s.metadata.votes);
      t.create(pay,{uid:s.metadata.uid,votes,satang:s.amount_total,at:new Date()});
      t.set(db.doc("users/"+s.metadata.uid),{paid:inc(votes)},{merge:true});
    });
  }
  res.send("ok");
});
