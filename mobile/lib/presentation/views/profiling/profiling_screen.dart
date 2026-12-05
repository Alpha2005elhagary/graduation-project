import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../../domain/entities/entities.dart';
import '../../../core/theme/app_tokens.dart';

import '../../../core/routing/app_router.dart';
import '../../../presentation/viewmodels/app_state_view_model.dart';

class ProfilingScreen extends StatefulWidget {
  const ProfilingScreen({super.key});

  @override
  State<ProfilingScreen> createState() => _ProfilingScreenState();
}

class _ProfilingScreenState extends State<ProfilingScreen> {
  final _text = TextEditingController();
  final _first = TextEditingController();
  final _last = TextEditingController();
  bool _initialized = false;

  @override
  void dispose() {
    _text.dispose();
    _first.dispose();
    _last.dispose();
    super.dispose();
  }

  int get _wordCount => _text.text.trim().isEmpty ? 0 : _text.text.trim().split(RegExp(r'\s+')).length;

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<AppStateViewModel>();
    final isAr = vm.lang == Language.ar;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    if (!_initialized) {
      _initialized = true;
      _first.text = vm.userFirstName;
      _last.text = vm.userLastName;
      _text.text = vm.userProfileText;
    }
    final border = isDark ? const Color(0xFF2E3D54) : const Color(0xFFE2E8F0);
    final fieldBg = isDark ? const Color(0xFF111A2B) : const Color(0xFFF8FAFC);
    final muted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    return Directionality(
      textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: EdgeInsets.symmetric(horizontal: MediaQuery.sizeOf(context).width >= 640 ? 40 : 24, vertical: MediaQuery.sizeOf(context).width >= 640 ? 48 : 32),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 768),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Top bar: brand + theme/lang toggles
                    Row(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0)),
                            boxShadow: [BoxShadow(color: const Color(0xFF1E293B).withValues(alpha: 0.08), blurRadius: 30, offset: const Offset(0, 8))],
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(4),
                            child: Image.asset('assets/images/logo.jpeg', fit: BoxFit.contain),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Text(isAr ? 'معاك' : 'MA3AK', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                        const Spacer(),
                        OutlinedButton(
                          onPressed: vm.toggleTheme,
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(40, 40),
                            padding: EdgeInsets.zero,
                            side: BorderSide(color: border),
                            backgroundColor: isDark ? const Color(0xFF1E293B) : Colors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          child: Icon(isDark ? Icons.wb_sunny_outlined : Icons.nightlight_outlined, size: 16, color: const Color(0xFF475569)),
                        ),
                        const SizedBox(width: 8),
                        OutlinedButton.icon(
                          onPressed: vm.toggleLang,
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 40),
                            side: BorderSide(color: border),
                            backgroundColor: isDark ? const Color(0xFF1E293B) : Colors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          ),
                          icon: const Icon(Icons.public, size: 14, color: Color(0xFF14B8A6)),
                          label: Text(isAr ? 'EN' : 'AR', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 40),

                    Text(
                      isAr ? 'احكِ لنا عن نفسك' : 'Tell us about yourself',
                      style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 36 : 24, fontWeight: FontWeight.bold, height: 1.25),
                    ),
                    const SizedBox(height: 24),

                    // First / last name
                    Container(
                      padding: const EdgeInsets.all(16),
                      margin: const EdgeInsets.only(bottom: 20),
                      decoration: BoxDecoration(
                        color: Theme.of(context).cardColor,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: border),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _first,
                              decoration: InputDecoration(
                                labelText: isAr ? 'الاسم الأول' : 'First name',
                                hintText: isAr ? 'أدخل اسمك الأول' : 'Enter your first name',
                                filled: true,
                                fillColor: fieldBg,
                                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: border)),
                                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: border)),
                                focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFF14B8A6))),
                              ),
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: TextField(
                              controller: _last,
                              decoration: InputDecoration(
                                labelText: isAr ? 'اسم العائلة' : 'Last name',
                                hintText: isAr ? 'اسم العائلة (اختياري)' : 'Last name (optional)',
                                filled: true,
                                fillColor: fieldBg,
                                contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: border)),
                                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: border)),
                                focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: Color(0xFF14B8A6))),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    // Free writing canvas
                    Container(
                      padding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 12 : 8),
                      decoration: BoxDecoration(
                        color: Theme.of(context).cardColor,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: border),
                        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: isDark ? 0.28 : 0.04), blurRadius: 32, offset: const Offset(0, 8))],
                      ),
                      child: Column(
                        children: [
                          TextField(
                            controller: _text,
                            maxLines: 9,
                            minLines: 9,
                            onChanged: (_) => setState(() {}),
                            style: TextStyle(fontSize: MediaQuery.sizeOf(context).width >= 640 ? 18 : 16, height: 2.0),
                            decoration: InputDecoration(
                              hintText: isAr
                                  ? 'اكتب بحرية عن أهدافك، ما يشغلك، وما تريد تغييره في حياتك...'
                                  : 'Write freely about your goals, what is on your mind, and what you want to change...',
                              border: InputBorder.none,
                              contentPadding: EdgeInsets.all(MediaQuery.sizeOf(context).width >= 640 ? 24 : 16),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                            decoration: BoxDecoration(border: Border(top: BorderSide(color: isDark ? const Color(0xFF2A374C) : const Color(0xFFF1F5F9)))),
                            child: Wrap(
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: 8,
                              runSpacing: 4,
                              children: [
                                Text('$_wordCount ${isAr ? 'كلمة' : 'words'}', style: TextStyle(fontSize: 12, color: muted)),
                                Text(isAr ? 'خصوصيتك محفوظة' : 'Private & personalized', style: TextStyle(fontSize: 12, color: muted)),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 32),

                    // Actions
                    LayoutBuilder(
                      builder: (context, constraints) {
                        final narrow = constraints.maxWidth < 640;
                        final saveBtn = ElevatedButton(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF14B8A6),
                            minimumSize: const Size(0, 48),
                            padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 12),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                            elevation: 8,
                            shadowColor: const Color(0xFF14B8A6).withValues(alpha: 0.25),
                          ),
                          onPressed: () {
                            final first = _first.text.trim().isEmpty ? vm.userFirstName : _first.text.trim();
                            vm.setUser(first, _last.text.trim(), vm.userEmail, vm.userAvatar);
                            vm.setUserProfileText(_text.text.trim());
                            vm.maybeShowGuide();
                            context.go(AppRouter.dashboard);
                          },
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(isAr ? 'حفظ ومتابعة' : 'Save & continue', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                              const SizedBox(width: 8),
                              Icon(isAr ? Icons.arrow_back : Icons.arrow_forward, size: 18, color: Colors.white),
                            ],
                          ),
                        );
                        final skipBtn = TextButton(
                          style: TextButton.styleFrom(
                            minimumSize: const Size(0, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 10),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                          ),
                          onPressed: () {
                            vm.maybeShowGuide();
                            context.go(AppRouter.dashboard);
                          },
                          child: Text(isAr ? 'تخطي' : 'Skip', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppTokens.textSecondary(context))),
                        );
                        if (narrow) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              saveBtn,
                              const SizedBox(height: 16),
                              skipBtn,
                            ],
                          );
                        }
                        return Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [skipBtn, saveBtn],
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
