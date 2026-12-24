# วิธีติดตั้ง
1. สร้างโปรเจกต์ที่ console.firebase.google.com (แพ็กเกจ Blaze), เพิ่ม Web app, เปิด Authentication > Google, Firestore, Storage, Hosting
2. สมัคร Stripe (บัญชีประเทศไทย) และเปิด PromptPay
3. ในโฟลเดอร์นี้:
   npm i -g firebase-tools && firebase login && firebase use --add
   cd functions && npm install && cd ..
   firebase functions:secrets:set STRIPE_SECRET_KEY
   firebase functions:secrets:set STRIPE_WEBHOOK_SECRET   (ใส่ค่าชั่วคราวก่อน)
   firebase deploy        (เมื่อถาม SITE_URL ใส่ https://<project-id>.web.app)
4. Stripe > Webhooks: ใส่ URL ของฟังก์ชัน stripeWebhook เลือกเหตุการณ์ checkout.session.completed และ checkout.session.async_payment_succeeded
   แล้วตั้ง STRIPE_WEBHOOK_SECRET ใหม่ด้วยค่า whsec_... และ firebase deploy --only functions
5. ตั้งแอดมิน: เปิด /admin.html ล็อกอิน คัดลอก UID แล้วสร้างเอกสาร admins/<UID> ใน Firestore
6. ทดสอบด้วยคีย์ test ของ Stripe ให้ครบก่อนใช้คีย์จริง
