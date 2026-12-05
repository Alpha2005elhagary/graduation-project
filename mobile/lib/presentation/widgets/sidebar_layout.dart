import 'dart:convert';
import '../../../core/theme/app_tokens.dart';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/routing/app_router.dart';
import '../../core/utils/bedtime.dart';
import '../../core/utils/leveling.dart';
import '../../domain/entities/entities.dart';
import '../../presentation/viewmodels/app_state_view_model.dart';
import 'confetti_burst.dart';
import 'first_time_guide_modal.dart';
import 'notification_center_modal.dart';

/// App shell mirroring the web SidebarLayout:
/// - Desktop: fixed left sidebar (brand, profile card with XP bar, nav, utility bar)
/// - Mobile: sticky header (menu/logo/title/bell/avatar), slide-over drawer, bottom tab bar.
class SidebarLayout extends StatefulWidget {
  const SidebarLayout({super.key, required this.child});

  final Widget child;

  @override
  State<SidebarLayout> createState() => _SidebarLayoutState();
}

class _SidebarLayoutState extends State<SidebarLayout> {
  bool _drawerOpen = false;

  static const _routes = [
    AppRouter.dashboard,
    AppRouter.habits,
    AppRouter.tasks,
    AppRouter.coach,
    AppRouter.settings,
  ];

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bedtimeActive = isBedtimeModeActive(vm.bedtimeSettings, DateTime.now());
    final level = calculateLevelProgress(vm.activeHabits);
    final currentRoute = GoRouterState.of(context).uri.toString();
    final activeIndex = _indexFor(currentRoute);

    final labels = isAr
        ? ['الرئيسية', 'العادات', 'المهام والتركيز', 'المدرب الذكي', 'الإعدادات']
        : ['Dashboard', 'Habits', 'Tasks & Focus', 'AI Coach', 'Settings'];
    final icons = [
      Icons.home_outlined,
      Icons.local_fire_department_outlined,
      Icons.check_box_outlined,
      Icons.smart_toy_outlined,
      Icons.settings_outlined,
    ];
    final activeIcons = [
      Icons.home,
      Icons.local_fire_department,
      Icons.check_box,
      Icons.smart_toy,
      Icons.settings,
    ];

    final String activeTitle = currentRoute.startsWith(AppRouter.profile)
        ? (isAr ? 'الملف' : 'Profile')
        : currentRoute.startsWith(AppRouter.reflections)
            ? (isAr ? 'التأمل اليومي' : 'Daily Reflection')
            : labels[activeIndex];

    final brandName = isAr ? 'معاك' : 'MA3AK';
    final brandSub = isAr ? 'MA3AK' : 'معاك';
    final langToggle = isAr ? 'EN' : 'AR';

    void navigate(String route) {
      setState(() => _drawerOpen = false);
      context.go(route);
    }

    final desktop = LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 1024;
      return Stack(
        children: [
          if (wide)
            Row(
              children: [
                _DesktopSidebar(
                  isAr: isAr,
                  isDark: isDark,
                  vm: vm,
                  level: level,
                  bedtimeActive: bedtimeActive,
                  labels: labels,
                  icons: icons,
                  activeIcons: activeIcons,
                  activeIndex: activeIndex,
                  brandName: brandName,
                  brandSub: brandSub,
                  langToggle: langToggle,
                  onNavigate: navigate,
                ),
                Expanded(child: widget.child),
              ],
            )
          else
            Column(
              children: [
                _MobileHeader(
                  isAr: isAr,
                  vm: vm,
                  level: level,
                  activeTitle: activeTitle,
                  onMenu: () => setState(() => _drawerOpen = true),
                  onNavigate: navigate,
                ),
                Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 64), child: widget.child)),
              ],
            ),
          // Overlays
          if (vm.activeToast != null)
            SmartReminderToast(isAr: isAr, notification: vm.activeToast!, onClose: vm.dismissToast),
          ConfettiBurst(triggerKey: vm.trophyConfettiKey),
          if (!wide && _drawerOpen)
            _MobileDrawer(
              isAr: isAr,
              isDark: isDark,
              vm: vm,
              level: level,
              bedtimeActive: bedtimeActive,
              labels: labels,
              icons: icons,
              activeIcons: activeIcons,
              activeIndex: activeIndex,
              brandName: brandName,
              brandSub: brandSub,
              langToggle: langToggle,
              onClose: () => setState(() => _drawerOpen = false),
              onNavigate: navigate,
            ),
          if (vm.notifCenterOpen)
            Positioned.fill(
              child: GestureDetector(
                onTap: vm.closeNotifications,
                child: Container(color: Colors.black54, child: Center(child: NotificationCenterModal(isAr: isAr, isOpen: true, onClose: vm.closeNotifications))),
              ),
            ),
          if (vm.guideOpen)
            Positioned.fill(
              child: GestureDetector(
                onTap: vm.completeGuide,
                child: Container(color: Colors.black54, child: Center(child: FirstTimeGuideModal(isAr: isAr, isOpen: true, onComplete: vm.completeGuide))),
              ),
            ),
          if (!wide)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: _MobileBottomNav(
                isAr: isAr,
                labels: labels,
                icons: icons,
                activeIcons: activeIcons,
                activeIndex: activeIndex,
                onNavigate: navigate,
              ),
            ),
        ],
      );
    });

    // Warm bedtime tint: the web multiplies an amber wash over the whole UI
    // (`mix-blend-multiply`) instead of laying a translucent rectangle on top,
    // which keeps the cards readable.
    final warm = bedtimeActive && vm.bedtimeSettings.warmTintEnabled;

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: warm
              ? ColorFiltered(
                  colorFilter: const ColorFilter.mode(Color(0xFFFFF1D8), BlendMode.multiply),
                  child: desktop,
                )
              : desktop,
        ),
      ),
    );
  }

  int _indexFor(String loc) {
    for (var i = 0; i < _routes.length; i++) {
      if (loc.startsWith(_routes[i])) return i;
    }
    return 0;
  }
}

class _DesktopSidebar extends StatelessWidget {
  const _DesktopSidebar({
    required this.isAr,
    required this.isDark,
    required this.vm,
    required this.level,
    required this.bedtimeActive,
    required this.labels,
    required this.icons,
    required this.activeIcons,
    required this.activeIndex,
    required this.brandName,
    required this.brandSub,
    required this.langToggle,
    required this.onNavigate,
  });

  final bool isAr;
  final bool isDark;
  final AppStateViewModel vm;
  final LevelProgress level;
  final bool bedtimeActive;
  final List<String> labels;
  final List<IconData> icons;
  final List<IconData> activeIcons;
  final int activeIndex;
  final String brandName;
  final String brandSub;
  final String langToggle;
  final void Function(String) onNavigate;

  @override
  Widget build(BuildContext context) {
    final bg = Theme.of(context).cardColor;
    final border = isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0);
    return Container(
      width: 276,
      decoration: BoxDecoration(color: bg, border: Border(right: BorderSide(color: border))),
      child: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 12),
              children: [
                _Brand(isAr: isAr, brandName: brandName, brandSub: brandSub),
                const SizedBox(height: 20),
                _ProfileCard(isAr: isAr, isDark: isDark, vm: vm, level: level, onNavigate: onNavigate),
                const SizedBox(height: 16),
                ...List.generate(labels.length, (i) => _NavButton(
                      label: labels[i],
                      icon: activeIndex == i ? activeIcons[i] : icons[i],
                      active: activeIndex == i,
                      isAr: isAr,
                      onTap: () => onNavigate(_routesFor[i]),
                    )),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
            child: Column(
              children: [
                if (bedtimeActive)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    margin: const EdgeInsets.only(bottom: 10),
                    decoration: BoxDecoration(color: AppTokens.softAmber(context), borderRadius: BorderRadius.circular(12), border: Border.all(color: AppTokens.softAmberBorder(context))),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.bedtime, size: 14, color: Color(0xFFF59E0B)),
                        const SizedBox(width: 6),
                        Text(isAr ? 'وضع النوم نشط' : 'Sleep mode active', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF92400E))),
                      ],
                    ),
                  ),
                _UtilityBar(isAr: isAr, isDark: isDark, vm: vm, langToggle: langToggle, bedtimeActive: bedtimeActive),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand({required this.isAr, required this.brandName, required this.brandSub});
  final bool isAr;
  final String brandName;
  final String brandSub;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _Logo(size: 44),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(brandName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              Text(brandSub, style: TextStyle(fontSize: 12, color: AppTokens.textSecondary(context), fontWeight: FontWeight.w500)),
            ],
          ),
        ),
      ],
    );
  }
}

class _Logo extends StatelessWidget {
  const _Logo({this.size = 44});
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(size * 0.3), border: Border.all(color: const Color(0xFFE2E8F0))),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.3),
        child: Padding(
          padding: const EdgeInsets.all(3),
          child: Image.asset('assets/images/logo.jpeg', fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Icon(Icons.people, color: Color(0xFF14B8A6))),
        ),
      ),
    );
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.isAr, required this.isDark, required this.vm, required this.level, required this.onNavigate});
  final bool isAr;
  final bool isDark;
  final AppStateViewModel vm;
  final LevelProgress level;
  final void Function(String) onNavigate;

  @override
  Widget build(BuildContext context) {
    final tierName = isAr ? level.currentTier.nameAr : level.currentTier.nameEn;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0)),
      ),
      child: Column(
        children: [
          Row(
            children: [
              GestureDetector(
                onTap: () => onNavigate(AppRouter.profile),
                child: Row(children: [
                  const Icon(Icons.person, size: 14, color: Color(0xFF14B8A6)),
                  const SizedBox(width: 6),
                  Text(isAr ? 'الملف' : 'Profile', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTokens.textSecondary(context))),
                ]),
              ),
              const Spacer(),
              GestureDetector(
                onTap: vm.openNotifications,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(color: Theme.of(context).cardColor, borderRadius: BorderRadius.circular(12), border: Border.all(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0))),
                      child: Row(children: [
                        const Icon(Icons.notifications, size: 14, color: Color(0xFF14B8A6)),
                        if (vm.unreadNotificationsCount > 0) ...[
                          const SizedBox(width: 6),
                          Text(vm.unreadNotificationsCount > 9 ? '9+' : '${vm.unreadNotificationsCount}', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                        ],
                      ]),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          GestureDetector(
            onTap: () => onNavigate(AppRouter.profile),
            child: Row(
              children: [
                _avatarCircle(vm, 24, 20),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(vm.userName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
                      Text('${isAr ? 'المستوى' : 'Level'} ${level.currentTier.level} · $tierName', style: const TextStyle(fontSize: 11, color: Color(0xFF0F766E), fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Text(isAr ? 'تقدم المستوى' : 'Level XP', style: TextStyle(fontSize: 10, color: AppTokens.textSecondary(context), fontWeight: FontWeight.w600)),
              const Spacer(),
              Text('${level.progressPercent}%', style: const TextStyle(fontSize: 10, color: Color(0xFF0F766E), fontWeight: FontWeight.bold)),
            ],
          ),
          const SizedBox(height: 4),
          ClipRRect(
            borderRadius: BorderRadius.circular(3),
            child: LinearProgressIndicator(value: level.progressPercent / 100, minHeight: 6, backgroundColor: isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0), valueColor: const AlwaysStoppedAnimation(Color(0xFF14B8A6))),
          ),
        ],
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({required this.label, required this.icon, required this.active, required this.isAr, required this.onTap});
  final String label;
  final IconData icon;
  final bool active;
  final bool isAr;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isCoach = label == (isAr ? 'المدرب الذكي' : 'AI Coach');
    final accent = isCoach ? const Color(0xFF3B82F6) : const Color(0xFF14B8A6);
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Material(
        color: active ? accent.withValues(alpha: 0.12) : Colors.transparent,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
            child: Row(
              children: [
                Icon(icon, size: 20, color: active ? accent : const Color(0xFF94A3B8)),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    softWrap: false,
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: active ? accent : const Color(0xFF475569)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _UtilityBar extends StatelessWidget {
  const _UtilityBar({required this.isAr, required this.isDark, required this.vm, required this.langToggle, required this.bedtimeActive});
  final bool isAr;
  final bool isDark;
  final AppStateViewModel vm;
  final String langToggle;
  final bool bedtimeActive;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(color: isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC), borderRadius: BorderRadius.circular(16), border: Border.all(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFE2E8F0))),
      child: Row(
        children: [
          Expanded(child: _utilIcon(Icons.bedtime_outlined, bedtimeActive ? const Color(0xFFF59E0B) : const Color(0xFF64748B), vm.toggleBedtimeQuick)),
          Expanded(child: _utilIcon(vm.theme == AppThemeMode.dark ? Icons.light_mode : Icons.dark_mode, vm.theme == AppThemeMode.dark ? const Color(0xFFFBBF24) : const Color(0xFF64748B), vm.toggleTheme)),
          Expanded(child: InkWell(onTap: vm.toggleLang, borderRadius: BorderRadius.circular(10), child: SizedBox(height: 40, child: Center(child: Text(langToggle, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFF14B8A6))))))),
          Expanded(child: _utilIcon(Icons.logout, const Color(0xFF64748B), () => context.go(AppRouter.welcome))),
        ],
      ),
    );
  }

  Widget _utilIcon(IconData icon, Color color, VoidCallback onTap) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: SizedBox(height: 40, child: Icon(icon, size: 18, color: color)),
      );
}

class _MobileHeader extends StatelessWidget {
  const _MobileHeader({required this.isAr, required this.vm, required this.level, required this.activeTitle, required this.onMenu, required this.onNavigate});
  final bool isAr;
  final AppStateViewModel vm;
  final LevelProgress level;
  final String activeTitle;
  final VoidCallback onMenu;
  final void Function(String) onNavigate;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 56,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      decoration: BoxDecoration(color: Theme.of(context).cardColor, border: Border(bottom: BorderSide(color: Theme.of(context).dividerColor.withValues(alpha: 0.3)))),
      child: Row(
        children: [
          _Logo(size: 32),
          const SizedBox(width: 8),
          Expanded(child: Text(activeTitle, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold), overflow: TextOverflow.ellipsis)),
          IconButton(
            onPressed: vm.openNotifications,
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(Icons.notifications, color: Color(0xFF14B8A6)),
                if (vm.unreadNotificationsCount > 0)
                  Positioned(
                    right: -4, top: -4,
                    child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: const BoxDecoration(color: Color(0xFF3B82F6), shape: BoxShape.circle),
                      child: Text(vm.unreadNotificationsCount > 9 ? '9+' : '${vm.unreadNotificationsCount}', style: const TextStyle(color: Colors.white, fontSize: 8, fontWeight: FontWeight.bold)),
                    ),
                  ),
              ],
            ),
          ),
          GestureDetector(
            onTap: () => onNavigate(AppRouter.profile),
            child: _avatarCircle(vm, 16, 14),
          ),
          const SizedBox(width: 6),
        ],
      ),
    );
  }
}

class _MobileDrawer extends StatelessWidget {
  const _MobileDrawer({
    required this.isAr,
    required this.isDark,
    required this.vm,
    required this.level,
    required this.bedtimeActive,
    required this.labels,
    required this.icons,
    required this.activeIcons,
    required this.activeIndex,
    required this.brandName,
    required this.brandSub,
    required this.langToggle,
    required this.onClose,
    required this.onNavigate,
  });

  final bool isAr;
  final bool isDark;
  final AppStateViewModel vm;
  final LevelProgress level;
  final bool bedtimeActive;
  final List<String> labels;
  final List<IconData> icons;
  final List<IconData> activeIcons;
  final int activeIndex;
  final String brandName;
  final String brandSub;
  final String langToggle;
  final VoidCallback onClose;
  final void Function(String) onNavigate;

  @override
  Widget build(BuildContext context) {
    return Positioned.fill(
      child: Stack(
        children: [
          GestureDetector(onTap: onClose, child: Container(color: Colors.black54)),
          Align(
            alignment: isAr ? Alignment.centerRight : Alignment.centerLeft,
            child: FractionallySizedBox(
              widthFactor: 0.82,
              child: Container(
                color: Theme.of(context).cardColor,
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        _Logo(size: 44),
                        const SizedBox(width: 10),
                        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(brandName, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                          Text(brandSub, style: TextStyle(fontSize: 11, color: AppTokens.textSecondary(context))),
                        ])),
                        IconButton(icon: const Icon(Icons.close), onPressed: onClose),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ...List.generate(labels.length, (i) => _NavButton(
                          label: labels[i],
                          icon: activeIndex == i ? activeIcons[i] : icons[i],
                          active: activeIndex == i,
                          isAr: isAr,
                          onTap: () => onNavigate(_routesFor[i]),
                        )),
                    const Spacer(),
                    _UtilityBar(isAr: isAr, isDark: isDark, vm: vm, langToggle: langToggle, bedtimeActive: bedtimeActive),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

const _routesFor = [AppRouter.dashboard, AppRouter.habits, AppRouter.tasks, AppRouter.coach, AppRouter.settings];

class _MobileBottomNav extends StatelessWidget {
  const _MobileBottomNav({required this.isAr, required this.labels, required this.icons, required this.activeIcons, required this.activeIndex, required this.onNavigate});
  final bool isAr;
  final List<String> labels;
  final List<IconData> icons;
  final List<IconData> activeIcons;
  final int activeIndex;
  final void Function(String) onNavigate;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 64,
      decoration: BoxDecoration(color: Theme.of(context).cardColor, border: Border(top: BorderSide(color: Theme.of(context).dividerColor.withValues(alpha: 0.3)))),
      child: Row(
        children: List.generate(labels.length, (i) {
          final isCoach = i == 3;
          final accent = isCoach ? const Color(0xFF3B82F6) : const Color(0xFF14B8A6);
          final active = activeIndex == i;
          return Expanded(
            child: InkWell(
              onTap: () => onNavigate(_routesFor[i]),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(active ? activeIcons[i] : icons[i], size: 22, color: active ? accent : const Color(0xFF94A3B8)),
                  const SizedBox(height: 2),
                  Text(labels[i], style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: active ? accent : const Color(0xFF94A3B8)), overflow: TextOverflow.ellipsis),
                ],
              ),
            ),
          );
        }),
      ),
    );
  }
}

Widget _avatarCircle(AppStateViewModel vm, double radius, double fontSize) {
  final raw = vm.userAvatar;
  if (raw != null && raw.isNotEmpty) {
    try {
      final data = raw.contains(',') ? raw.split(',').last : raw;
      return CircleAvatar(
        radius: radius,
        backgroundColor: const Color(0xFF14B8A6),
        backgroundImage: MemoryImage(base64Decode(data)),
      );
    } catch (_) {
      // fall back to initials
    }
  }
  return CircleAvatar(
    radius: radius,
    backgroundColor: const Color(0xFF14B8A6),
    child: Text(
      vm.userName.isNotEmpty ? vm.userName[0] : 'U',
      style: TextStyle(color: Colors.white, fontSize: fontSize, fontWeight: FontWeight.bold),
    ),
  );
}
