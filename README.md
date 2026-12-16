# إنستا كاش | InstaCash

منصة تحويل بين المحافظ الإلكترونية في مصر (فودافون كاش، اتصالات كاش، أورنج كاش) و**إنستاباي (InstaPay)**.

## محتويات الحزمة
- `index.html`: واجهة العملاء الرئيسية.
- `admin/index.html` و `admin/admin.js`: لوحة التحكم المنفصلة لإدارة الإعدادات، محافظ الاستقبال والحد اليومي، والطلبات.
- `supabase/schema.sql`: مخطط قاعدة البيانات على Supabase مع RLS ودالة `create_exchange_order_atomic`.
- `worker/index.js` و `wrangler.toml`: كود Cloudflare Worker مع إشعارات تيليجرام الفورية وتوثيق الجلسات.

## خطوات النشر
1. نفّذ `supabase/schema.sql` داخل SQL Editor في مشروع Supabase.
2. انشر `worker/index.js` على Cloudflare Workers وأضف المتغيرات السرية (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_USER`, `ADMIN_PASS`, `SESSION_SECRET` واختيارياً `TELEGRAM_BOT_TOKEN` و `TELEGRAM_CHAT_ID`).
3. ضع رابط الـ Worker في `API_BASE_URL` داخل `index.html` وفي `API_BASE` داخل `admin/admin.js`.
4. ارفع الملفات إلى مستودع GitHub العام (`Public`) وفعّل GitHub Pages من `Settings > Pages`.
