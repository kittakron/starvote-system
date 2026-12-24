const V="https://www.gstatic.com/firebasejs/11.0.2/firebase-";
export const {initializeApp}=await import(V+"app.js");
export const A=await import(V+"auth.js"), F=await import(V+"firestore.js"), S=await import(V+"storage.js"), Fn=await import(V+"functions.js");
const app=initializeApp(await (await fetch("/__/firebase/init.json")).json());
export const auth=A.getAuth(app), db=F.getFirestore(app), store=S.getStorage(app), fns=Fn.getFunctions(app);
export const login=()=>A.signInWithPopup(auth,new A.GoogleAuthProvider());
export const $=id=>document.getElementById(id);
export function el(tag,text,parent){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
