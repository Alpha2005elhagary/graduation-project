# Ma3ak — تطبيق دعم التخلص من العادات (مشروع التخرج)

تطبيق (ويب + موبايل) لدعم المستخدمين في التخلص من العادات السلبية
وبناء عادات إيجابية، مع مدرب ذكي، تحليلات، تأملات، تحديات مجتمعية،
وإثباتات (proofs) بالصور.

## هيكل المشروع

```
.
├── web/        # الواجهة (React + TypeScript + Vite) — remix-ma3ak
├── mobile/     # تطبيق الموبايل (Flutter)
├── backend/    # الـ API (.NET 10, MVC, Clean Architecture)
└── database/   # مخطط Supabase (schema.sql) + ERD (.drawio)
```

## قاعدة البيانات (Supabase)

- الملف `database/schema.sql` — ١٧ جدولاً + RLS + triggers + Storage bucket `proofs` + seed.
- نفّذه مرة واحدة في Supabase → SQL Editor.
- الـ ERD المصحّح: `database/ma3ak_erd_v2.drawio`.

## الواجهة (web)

```bash
cd web
npm install
npm run dev
```

## الموبايل (mobile)

```bash
cd mobile
flutter pub get
flutter run
```

## الـ Backend (backend)

```bash
cd backend
dotnet build
dotnet run --project src/Ma3ak.Web
```

### متغيرات البيئة
انسخ `backend/.env.example` إلى `backend/.env` وعبّئ:
`ConnectionStrings__Ma3ak`, `Supabase__Url`, `Supabase__JwtSecret`.

---
مشروع تخرج — Alpha2005elhagary
