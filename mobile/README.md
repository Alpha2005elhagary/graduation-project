# معاك (Flutter)

تطبيق موبايل (Flutter) يعكس تطبيق "معاك" (عادات + مهام وتركيز + مدرب ذكي) مع بنية نظيفة (Clean Architecture) و MVVM و principes SOLID و go_router.

## البنية

```
lib/
├── core/          # ثوابت، ثيم، توجيه (go_router)
├── domain/        # كيانات، واجهات مستودعات، حالات استخدام
├── data/          # نماذج JSON، مستودعات (SharedPreferences)
└── presentation/  # ViewModels (ChangeNotifier)، Views، Widgets
```

## المبادئ
- **MVVM**: كل شاشة لها ViewModel (`ChangeNotifier`) يربط View بـ repository.
- **SOLID**: 
  - S: كل فئة مسؤولية واحدة.
  - O: repository behind interface `IAppStateRepository`.
  - L: implementations substitutable.
  - I: interfaces small.
  - D: ViewModels depend on abstractions.
- **Navigation**: `go_router` (لا `Navigator`).
- **Persistence**: `shared_preferences` (مفتاح `ma3ak_app_state_v1`).

## التشغيل
```bash
flutter pub get
flutter run               # جهاز/محاكي
flutter run -d chrome    # 웹 للمعاينة
```

## البناء
```bash
flutter build apk --debug
flutter build web
```

## الشاشات
Welcome, Auth, Profiling, Dashboard, Habits, Tasks, Coach, Profile, Settings.