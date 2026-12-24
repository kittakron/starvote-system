# ติดตั้งแบบไม่อัปเกรด (Firebase Spark + Cloudflare Workers)
1. Firebase: เปิด Authentication > Google, สร้าง Firestore, เพิ่ม Web app (ไม่ต้องเปิด Storage)
2. Project settings > Service accounts > Generate new private key (เก็บไฟล์นอกโฟลเดอร์นี้ ห้ามส่งให้ใคร)
3. สมัคร Cloudflare (ฟรี) แล้วในโฟลเดอร์ worker:
   npm install
   npx wrangler login
   npx wrangler deploy
   Get-Content -Raw C:\path\key.json | npx wrangler secret put SERVICE_ACCOUNT   (PowerShell)
   npx wrangler secret put STRIPE_SECRET_KEY
4. นำ URL ของ Worker ไปใส่ใน public/config.js
5. ที่โฟลเดอร์หลัก: npm i -g firebase-tools, firebase login, firebase use --add, firebase deploy
6. Stripe > Webhooks: URL = <Worker URL>/stripeWebhook
   เหตุการณ์ checkout.session.completed และ checkout.session.async_payment_succeeded
   แล้วใน worker: npx wrangler secret put STRIPE_WEBHOOK_SECRET
7. เปิด /admin.html ล็อกอิน คัดลอก UID แล้วสร้างเอกสาร admins/<UID> ใน Firestore
