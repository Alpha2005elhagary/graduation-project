# Ma3ak — تطبيق دعم التخلص من العادات (مشروع التخرج)

تطبيق ويب يساعد المستخدم على ترك عادة سلبية أو بناء عادة إيجابية:
تسجيل يومي، سلسلة أيام (streak)، مهام وتركيز، تأملات، تحديات، إثباتات بالصور،
ومدرب يرد على المستخدم. التوقيت كله محسوب على **أفريقيا/القاهرة**.

---

## 1. هيكل المشروع

```
.
├── web/        # الواجهة — React 19 + TypeScript + Vite + Tailwind
├── backend/    # الـ API — .NET 10 / ASP.NET Core / Clean Architecture
├── mobile/     # تطبيق الموبايل — Flutter (Clean Architecture + MVVM + go_router) — اقرأ mobile/README.md
└── database/   # مخطط Supabase (schema.sql) + ERD
```

### طبقات الباك اند

| المشروع | المسؤولية |
|---|---|
| `Ma3ak.Domain` | الكيانات والقواعد (مثال: حساب الـ streak) — لا تعرف قاعدة بيانات ولا HTTP |
| `Ma3ak.Application` | الخدمات والواجهات (Interfaces) والـ DTOs |
| `Ma3ak.Infrastructure` | EF Core + PostgreSQL، Supabase Auth، SMTP، الخدمة الخلفية للتذكيرات |
| `Ma3ak.Web` | الـ Controllers، المصادقة، السواجر، وتقديم ملفات الواجهة |
| `Ma3ak.Tests` | اختبارات الوحدة |

---

## 2. التشغيل السريع

### الباك اند

```bash
cd backend
cp .env.example .env      # واملأ القيم
dotnet run --project src/Ma3ak.Web          # http://localhost:5080
```

- السواجر (في التطوير): `http://localhost:5080/swagger`
- فحص الصحة: `GET /api/health`

### الواجهة

```bash
cd web
npm install
npm run dev                 # تطوير على 127.0.0.1:5173
npm run build               # بيلد للإنتاج
```

لبناء الواجهة داخل السيرفر: `npm run build` ثم انسخ `dist/` إلى
`backend/src/Ma3ak.Web/wwwroot/app/`.

### تطبيق الموبايل (Flutter)

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:5080
```

- على محاكي أندرويد: `--dart-define=API_BASE_URL=http://10.0.2.2:5080`.
- التفاصيل والمعمارية والشاشات: `mobile/README.md`.
- الباك اند يسمح بـ CORS لتشغيل نسخة الويب من التطبيق.

---

## 3. متغيرات البيئة (`backend/.env`)

| المتغير | إلزامي | الغرض |
|---|---|---|
| `ConnectionStrings__Ma3ak` | نعم | اتصال PostgreSQL (Supabase) |
| `Supabase__Url` | نعم | رابط مشروع Supabase |
| `Supabase__JwtSecret` | نعم | للتحقق من توكن المستخدم |
| `Supabase__ServiceRoleKey` | نعم | إنشاء الحسابات وتغيير كلمات المرور |
| `SMTP__HOST` / `SMTP__PORT` / `SMTP__SSL` | لا | سيرفر الإيميل |
| `SMTP__USER` / `SMTP__PASSWORD` / `SMTP__FROM` | لا | بيانات الإرسال |
| `SMTP__FROMNAME` | لا | الاسم الظاهر للمستلم (افتراضي `MA3AK`) |
| `REMINDERS__ENABLED` | لا | تشغيل خدمة التذكيرات (افتراضي `true`) |
| `REMINDERS__EMAILENABLED` | لا | إرسال التذكيرات بالإيميل (افتراضي `true`) |
| `REMINDERS__INTERVALMINUTES` | لا | كل كام دقيقة تفحص (افتراضي `5`) |
| `REMINDERS__WINDOWMINUTES` | لا | لو فات الموعد أكتر من كذا دقيقة يتجاهله (افتراضي `60`) |

`backend/.env` مستثنى من Git. لا تضع أي سر في الكود أو في الـ commits.

بدون SMTP: تطبيق "نسيت كلمة المرور" بيرجع الكود في الاستجابة (`previewOtp`)
في وضع التطوير فقط، عشان الاختبار يفضل ممكن.

---

## 4. الـ API

كل المسارات تحت `/api`. المسارات المحمية تحتاج `Authorization: Bearer <supabase access token>`.

### المصادقة — `/api/auth`
| الطريقة | المسار | الوصف |
|---|---|---|
| POST | `/register` | إنشاء حساب (مؤكد تلقائياً) وإرجاع جلسة |
| POST | `/login` | تسجيل دخول |
| POST | `/forgot-password` | يرسل كود 6 أرقام على الإيميل |
| POST | `/reset-password` | يتحقق من الكود ويعيّن كلمة مرور جديدة |
| POST | `/change-password` | تغيير كلمة المرور من داخل التطبيق (محمي) |
| GET | `/whoami` | بيانات المستخدم من التوكن (محمي) |

### الحالة والعادات
| الطريقة | المسار | الوصف |
|---|---|---|
| GET/PUT | `/state` | قراءة/حفظ الحالة الكاملة للمستخدم |
| GET/POST | `/habits` | كل العادات / إضافة عادة |
| PUT/DELETE | `/habits/{id}` | تعديل/حذف عادة |
| POST | `/habits/{id}/checkins` | تسجيل يومي |
| POST | `/habits/goal-recommendation` | اقتراح مدة الهدف |
| POST | `/habits/verify-proof` | فحص صورة الإثبات (انظر الحدود) |

### الباقي (مجموعات)
- `/api/tasks` — المهام والمهام الفرعية.
- `/api/reflections` — التأمل اليومي.
- `/api/focus` — جلسات التركيز.
- `/api/challenges` — التحديات الجماعية.
- `/api/progress` — التحليلات (`/analyze`).
- `/api/notifications` — الإشعارات والمفاتيح المُطلقة.
- `/api/settings` — إعدادات الإشعارات والنوم.
- `/api/me` — الملف الشخصي.
- `/api/proofs` — الإثباتات المخزنة.
- `/api/coach` — المدرب: `insight`, `chat`, `tts`, `transcribe`, `voice-status`, `reflection-summary`, `weekly-summary`.

**تحويل الكلام لنص:** السيرفر بيستخدم أي خدمة متوافقة مع OpenAI Whisper
(الافتراضي Groq: `https://api.groq.com/openai/v1`). حط المفتاح في `backend/.env`:

```
SPEECH__APIKEY=<المفتاح>
```

بدون مفتاح، الصوت بيتحول لنص في المتصفح نفسه، وده بيشتغل في Chrome و Edge بس.
- `/api/health` — فحص الصحة.

---

## 5. التذكيرات (خدمة خلفية)

`DailyReminderService` بيشتغل جوه السيرفر كل `REMINDERS__INTERVALMINUTES` دقيقة:

1. بيقرا تذكيرات العادات المحفوظة (`HabitReminders`).
2. يختار اللي وقتها عدّى (في نطاق `REMINDERS__WINDOWMINUTES`).
3. يستثني: العادة المؤرشفة، اللي اتسجلت النهاردة، اللي اتبعتلها تذكير النهاردة،
   والمستخدم اللي قافل الإشعارات، والتذكير المؤجل (snooze).
4. يعمل إشعار جوه التطبيق، ولو `REMINDERS__EMAILENABLED=true` يبعت إيميل واحد
   لكل مستخدم فيه كل عاداته المتأخرة.

قرار "مستحق دلوقتي؟" في `ReminderWindow.IsDue` ومغطّى باختبارات.

---

## 6. الاختبارات

```bash
cd backend && dotnet test Ma3ak.slnx        # 29 اختبار
cd web && npm run test                       # 20 اختبار
cd web && E2E_EMAIL=... E2E_PASSWORD=... npx playwright test   # E2E حقيقي
```

اختبار E2E بيدخل بحساب حقيقي على السيرفر المبني، يضيف عادة، يعمل refresh،
يتأكد إن العادة لسه موجودة، وبعدين يمسحها.

---

### اختبار على متصفح Browserless (اختياري)

مشروع Playwright فيه project اسمه `browserless` بيوصل بمتصفح مُدار على
[Browserless](https://browserless.io) عن طريق CDP بدل المتصفح المحلي.

1. اعمل حساب مجاني وخد الـ API token من <https://browserless.io/account/>.
2. حط التوكن في `web/.env` (المستثنى من Git) أو في البيئة:

```powershell
cd web
$env:BROWSERLESS_TOKEN = "<التوكن>"
npm run test:e2e:browserless
```

الاختبار `web/e2e/browserless.spec.ts` بيفتح صفحة عامة (`example.com`) ويتأكد
من عنوانها. من غير `BROWSERLESS_TOKEN` بيتخطّى (skipped)، و`npm run test:e2e`
بيفضل بيشغّل اختبار التطبيق على المتصفح المحلي لأنه بيفتح `127.0.0.1:5080`
اللي مش متاح من متصفح سحابي.

---
## 7. قاعدة البيانات (Supabase)

- `database/schema.sql` — 17 جدولاً + RLS + triggers + Storage bucket `proofs` + seed.
- الـ ERD: `database/ma3ak_erd_v2.drawio`.
- المشروع **Code First**: الكيانات مصدر الحقيقة، والجداول بتتحدّث بـ EF Core Migrations.

```bash
cd backend
dotnet ef migrations add <Name> \
  --project src/Ma3ak.Infrastructure/Ma3ak.Infrastructure.csproj \
  --startup-project src/Ma3ak.Web/Ma3ak.Web.csproj --context AppDbContext

dotnet ef database update \
  --project src/Ma3ak.Infrastructure/Ma3ak.Infrastructure.csproj \
  --startup-project src/Ma3ak.Web/Ma3ak.Web.csproj --context AppDbContext
```

---

## 8. حدود معروفة

| البند | الحالة |
|---|---|
| المدرب الذكي | قواعد مكتوبة في `CoachController` — بدون موديل خارجي |
| فحص صورة الإثبات | بيرجع `localFallback`؛ مفيش تحليل حقيقي للصورة |
| الصوت (TTS) | السيرفر بيرجع ملف صوتي؛ لو فشل، المتصفح بيتكلم |
| تحويل الكلام لنص (STT) | مع مفتاح `SPEECH__APIKEY` بيشتغل في كل المتصفحات؛ من غيره بيشتغل في Chrome/Edge بس |
| النشر (Deployment) | خارج نطاق التسليم الحالي |
| تطبيق الموبايل | Flutter — يدعم أندرويد/iOS/ويب؛ الإدخال الصوتي واجهة فقط؛ تسجيل جوجل يعمل على الهاتف عبر Supabase OAuth (يحتاج رابط الرجوع في إعدادات Supabase) |

---

مشروع تخرج — Alpha2005elhagary
