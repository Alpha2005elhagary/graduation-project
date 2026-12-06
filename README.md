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

## الـ Backend (backend) — Code First

المشروع يتبع **Code First**: الكيانات (Entities) هي مصدر الحقيقة،
والجداول تُنشأ/تُحدّث عبر EF Core Migrations.

```bash
cd backend
# 1) توليد migration (بعد تغيير كيان)
dotnet ef migrations add <Name> \
  --project src/Ma3ak.Infrastructure/Ma3ak.Infrastructure.csproj \
  --startup-project src/Ma3ak.Web/Ma3ak.Web.csproj \
  --context AppDbContext

# 2) تطبيق على Supabase
dotnet ef database update \
  --project src/Ma3ak.Infrastructure/Ma3ak.Infrastructure.csproj \
  --startup-project src/Ma3ak.Web/Ma3ak.Web.csproj \
  --context AppDbContext

# 3) للـ Supabase-specific (RLS, triggers, storage, seed):
#    شغّل database/schema.sql (idempotent) في SQL Editor

# 4) لقاعدة بيانات موجودة (schema.sql) — علّم migration كـ baseline:
#    شغّل database/baseline.sql في SQL Editor
```

`dotnet build`
`dotnet run --project src/Ma3ak.Web`

### متغيرات البيئة
انسخ `backend/.env.example` إلى `backend/.env` وعبّئ:
`ConnectionStrings__Ma3ak`, `Supabase__Url`, `Supabase__JwtSecret`.

---
مشروع تخرج — Alpha2005elhagary
