const V="https://www.gstatic.com/firebasejs/11.0.2/firebase-";
export const {initializeApp}=await import(V+"app.js");
export const A=await import(V+"auth.js"), F=await import(V+"firestore.js");
import {API} from "./config.js";
const app=initializeApp(await (await fetch("/__/firebase/init.json")).json());
export const auth=A.getAuth(app), db=F.getFirestore(app);
export const store=null, fns=null;
export const Fn={httpsCallable:(_,name)=>async data=>{
  const r=await fetch(API+"/"+name,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await auth.currentUser.getIdToken()},body:JSON.stringify(data)});
  const j=await r.json(); if(!r.ok) throw Error(j.error); return {data:j};
}};
// เก็บรูปแบบย่อใน Firestore (ไม่ต้องใช้ Storage)
export const S={
  ref:()=>({}),
  uploadBytes:async(r,file)=>{
    const img=await createImageBitmap(file), k=Math.min(1,900/Math.max(img.width,img.height));
    const c=document.createElement("canvas"); c.width=img.width*k; c.height=img.height*k;
    c.getContext("2d").drawImage(img,0,0,c.width,c.height); r.url=c.toDataURL("image/jpeg",0.75);
    if(r.url.length>300000) r.url=c.toDataURL("image/jpeg",0.5);
    if(r.url.length>700000) throw Error("รูปใหญ่เกินไป");
  },
  getDownloadURL:async r=>r.url
};
export const login=()=>A.signInWithPopup(auth,new A.GoogleAuthProvider());
export const $=id=>document.getElementById(id);
export function el(tag,text,parent){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
