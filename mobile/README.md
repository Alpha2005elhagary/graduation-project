# MA3AK Mobile — تطبيق الموبايل (Flutter)

تطبيق أندرويد / iOS / ويب مبني بـ **Flutter** من تصميم Stitch:
`https://stitch.google.com/projects/7941127365264879113` (مشروع «Ma3ak Mobile App Design»).

نفس هوية الموقع: خط Cairo، ألوان فيروزية وكحلية، وثلاث لوحات ألوان:
**فاتح** (Light)، **داكن** (Dark)، و**وضع النوم** (Sleep — دافئ).

---

## 1. التشغيل

```bash
cd mobile
flutter pub get

# أندرويد / iOS / لينكس
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:5080

# محاكي أندرويد (المحاكي يرى الكمبيوتر على 10.0.2.2)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5080

# جهاز حقيقي على نفس الشبكة
flutter run --dart-define=API_BASE_URL=http://<IP-الكمبيوتر>:5080
```

- عنوان الـ API بيتظبط من `--dart-define=API_BASE_URL` (الافتراضي `http://127.0.0.1:5080`).
- التطبيق متصل بنفس endpoints الباك اند:
  - المصادقة: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/forgot-password`,
    `POST /api/auth/reset-password`, `POST /api/auth/refresh`, `GET /api/auth/whoami`.
  - الحالة: `GET /api/state` و`PUT /api/state` (مع تجديد التوكن تلقائياً عند 401).
  - المدرب الذكي: `POST /api/coach/chat` و`POST /api/coach/insight`.
- الباك اند لازم يكون شغال على 5080 (خدمة `ma3ak`). الباك اند دلوقتي بيسمح بـ CORS
  عشان نسخة الويب من التطبيق تشتغل على أي بورت.
- حساب تجريبي: سجّل حساب جديد من شاشة «إنشاء حساب»، أو استخدم `demo.ma3ak@example.com` / `DemoPass123!`.

### الفحص والاختبارات

```bash
cd mobile
flutter analyze        # No issues found
flutter test           # اختبارات AppStateViewModel
flutter build apk      # أو: flutter build web --release
```

---

## 2. المعمارية — Clean Architecture + MVVM + SOLID

```
lib/
├── main.dart                     # نقطة البداية: prefs → DI → restore → runApp
├── app/
│   ├── dependencies.dart         # Composition root (كل الـ repositories والـ use cases)
│   ├── app.dart                  # MultiProvider + MaterialApp.router + الثيمات
│   ├── app_router.dart           # go_router + StatefulShellRoute + حارس المصادقة
│   └── main_shell.dart           # شريط التنقل السفلي (5 تابات)
├── core/
│   ├── config/app_config.dart    # API_BASE_URL
│   ├── network/api_client.dart   # HTTP/JSON + تجديد التوكن عند 401 + أخطاء موحدة
│   ├── storage/token_storage.dart# تخزين الجلسة + كاش الحالة المحلي
│   ├── theme/                    # app_colors (Palette كـ ThemeExtension) + app_theme + ThemeViewModel
│   ├── localization/             # AppStrings (عربي/إنجليزي)
│   ├── utils/                    # cairo_date (UTC+2/+3) + leveling (المستويات والأوسمة)
│   └── widgets/                  # عناصر مشتركة (AppBar, Card, Pills, Header…)
└── features/<feature>/
    ├── domain/
    │   ├── entities/             # كيانات نقية — بدون JSON أو Flutter
    │   ├── repositories/         # عقود (abstract) — الـ domain ما يعرفش الـ data
    │   └── usecases/             # استدعاء واحد لكل حالة استخدام
    ├── data/
    │   ├── models/               # تحويل JSON ↔ entities
    │   ├── datasources/          # remote (API) + local (تخزين)
    │   └── repositories/         # تنفيذ العقود
    └── presentation/
        ├── viewmodels/           # ChangeNotifier — الحالة والمنطق، بدون Widgets
        ├── views/                # الشاشات (Views) — تراقب الـ ViewModel فقط
        └── widgets/              # عناصر خاصة بالميزة
```

### Mapping على مبادئ SOLID

| المبدأ | التطبيق |
|---|---|
| **S** — مسؤولية واحدة | كل ViewModel مسؤول عن ميزة واحدة: `AuthViewModel`, `CoachViewModel`, `FocusViewModel`, `AnalyticsViewModel`, `ThemeViewModel`. `AppStateViewModel` مالك الحالة العامة. الـ Widgets بترسم فقط. |
| **O** — مفتوح/مغلق | إضافة لوحة ألوان = عنصر في `AppThemeMode` + `Ma3akPalette` بدون لمس الشاشات. إضافة endpoint = method في الـ DataSource. |
| **L** — استبدال | `AuthRepositoryImpl` / `StateRepositoryImpl` / `CoachRepositoryImpl` تقدر تتبدّل بأي تنفيذ تاني (اختبار أو mock) لأن الـ use cases تعتمد على الـ interface. |
| **I** — فصل الواجهات | عقود صغيرة: `AuthRepository`, `StateRepository`, `CoachRepository`, `TokenStorage` — كل واحدة على قد الميزة. |
| **D** — عكس الاعتماد | الـ domain ما يعتمد على حاجة خارجية؛ الـ data تعتمد على الـ domain؛ الـ composition root في `app/dependencies.dart` هو المكان الوحيد اللي يربط الكل. |

### MVVM

```
View (Screen) ──watch/read──▶ ViewModel (ChangeNotifier) ──call──▶ UseCase ──▶ Repository (abstract)
                                                                             ▲
                                                                     RepositoryImpl (data)
                                                                       ├─ RemoteDataSource ─▶ REST API
                                                                       └─ LocalDataSource  ─▶ SharedPreferences
```

- الـ View بترسل نوايا (`signIn()`, `checkIn()`, `refreshInsight()`, `toggle()`) وتسمع الحالة (`busy`, `error`, `state`).
- مفيش منطق أعمال جوه أي Widget.
- `AppStateViewModel` بيحفظ التغييرات في الخلفية (`PUT /api/state`) **واحد ورا التاني** (آخر نسخة فقط)،
  مع كاش محلي يفتح التطبيق بدون نت.

---

## 3. الـ Routing (go_router)

- `StatefulShellRoute.indexedStack` للتابات الخمسة: `/home`, `/tasks`, `/focus`, `/coach`, `/settings` — كل تاب يحتفظ بحالته.
- شاشات المصادقة: `/welcome`, `/login`, `/signup`, `/forgot-password`.
- حارس (`redirect`) مربوط بـ `refreshListenable: AuthViewModel`: غير المسجّل يروح `/welcome`، والمسجّل بيتخطى شاشات الدخول.
- شاشات داخلية: `/habits/add`, `/habits/suggestions`, `/habits/:id`, `/tasks/add`, `/tasks/:id`,
  `/focus/history`, `/focus/complete/:minutes`, `/notifications`, `/analytics`, `/achievements`,
  `/profile/edit`, `/onboarding`, `/plan`, `/mood`, `/review`, `/help`.

---

## 4. الشاشات (مأخوذة من تصميم Stitch)

| المجموعة | الشاشات | ملاحظات |
|---|---|---|
| البداية | شاشة افتتاحية متحركة (سبلاش) بصوت ترحيب، الترحيب، تسجيل الدخول، إنشاء حساب، استعادة كلمة المرور، تخصيص الأهداف | تسجيل حقيقي عبر `/api/auth`؛ الدخول بجوجل من الهاتف |
| الرئيسية | الرئيسية (تحية + حلقة التقدم + لماذا بدأت + التنبيه الواعي + العادات اليومية + اختصارات) | `GET/PUT /api/state` + `/api/coach/insight` |
| العادات | إضافة عادة، تفاصيل العادة، سجل الأسبوع، اقتراحات ذكية | منع تكرار الاسم + تسجيل يومي (تم / تراجع) |
| المهام | قائمة المهام، إضافة مهمة، تفاصيل المهمة، الخطوات الفرعية | ربط بجلسة تركيز |
| التركيز | مؤقت العمل العميق (بومودورو/ساعة إيقاف، تركيز/استراحة)، إتمام الجلسة، السجل | المؤقت في `FocusViewModel` ويحفظ الجلسة في الحالة |
| المدرب الذكي | محادثة نصية، أسئلة سريعة، حذف المحادثة | `POST /api/coach/chat` |
| التحفيز | طاقتك وتحفيز معاك (تقييم الطاقة)، تقييم نهاية اليوم | يحفظ التأمل في `reflections` |
| التقارير | التقارير الأسبوعية (أعمدة + معدل الالتزام + ساعات التركيز + خلاصة المدرب)، الإنجازات والأوسمة والمستويات | محسوبة في `AnalyticsViewModel` |
| الإشعارات | الإشعارات + قراءة الكل | |
| الإعدادات | المظهر (فاتح/داكن/نوم)، اللغة (عربي RTL/إنجليزي LTR)، وضع النوم، الإشعارات الذكية، الملف الشخصي، إعداد البيانات، تسجيل الخروج | |
| أخرى | تعديل الملف الشخصي، خطة يومك الذكية، المساعدة والخصوصية | |

نسخ **الوضع الداكن** و**وضع النوم** و**تجربة الموبايل** من التصميم مغطاة بنفس الشاشات عبر
`AppThemeMode` (بدل شاشات مكررة). تصميم «الإشعارات» و«الرئيسية» بأسلوبي الداكن والنوم
يتفعلوا من الإعدادات أو زر القمر في شاشات الدخول.

---

## 5. الحزم المستخدمة

`provider` (MVVM) · `go_router` · `http` · `shared_preferences` · `audioplayers` (صوت الترحيب) ·
`app_links` (استقبال رابط جوجل) · `url_launcher` (فتح المتصفح) · `intl`.

---

## 6. ملاحظات

- **تسجيل الدخول بجوجل**: الزر موجود في شاشتي الدخول وإنشاء الحساب، ويشتغل **جوه التطبيق** عبر `google_sign_in` (اختيار حساب جوجل الأصلي بدون متصفح)، ثم Supabase تستبدل الـ ID token بجلسة. يحتاج مرة واحدة في Google Cloud Console (نفس مشروع الـ Web client `929181099461-...`):
  - Credentials ← Create credentials ← OAuth client ID ← **Android**.
  - Package name: `com.ma3ak.ma3ak_mobile`.
  - SHA-1 لـ debug keystore: `E3:0A:45:0A:C4:24:D1:8E:DF:B8:FD:BB:76:A6:C1:26:5C:47:66:4A` (ومفتاح الإصدار لـ release).
  - بعدها يشتغل الاختيار جوه التطبيق بدون أي متصفح. نسخة الويب تعرض رسالة أن الزر للهاتف.
- **مفاتيح Supabase المستخدمة في التطبيق**: الرابط `https://xsmurdfakyfxaztkohua.supabase.co` والمفتاح العام `sb_publishable_...` (يتغيروا بـ `--dart-define=SUPABASE_URL` و`--dart-define=SUPABASE_PUBLISHABLE_KEY`).
- **شاشة البداية**: 4 صفحات متتالية (الشعار، عادات صحية، تركيز أعمق، دعم ذكي)، كل واحدة تظهر بأنيميشن وتنتقل للتالية كل 1.5 ثانية، مع نقاط تحت وزر «تخطي» فوق. الصوت `assets/audio/welcome.wav` يشتغل مع أول صفحة، وبعد آخر صفحة ينتقل التطبيق حسب حالة الدخول.
- **الإدخال الصوتي**: الواجهة موجودة (زر الميكروفون)، لكن التسجيل الصوتي نفسه غير مفعّل؛ التطبيق يعرض رسالة أن الصوت غير متاح.
- **أندرويد**: صلاحية الإنترنت مفعّلة، والـ `http://` مسموح (للتطوير المحلي).
- **iOS**: النقل عبر `http://` مسموح (للتطوير المحلي).
- **الويب**: `flutter build web --release` ثم قدّم `build/web`. الباك اند بيسمح بـ CORS، فالتطبيق يتصل بـ API على بورت مختلف.
- الـ font المستخدم: Cairo، والخط الثانوي: IBM Plex Mono — موجودين في `assets/fonts/`.
