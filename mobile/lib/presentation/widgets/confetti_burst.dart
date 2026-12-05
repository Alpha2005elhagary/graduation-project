import 'dart:math';

import 'package:flutter/material.dart';

class ConfettiBurst extends StatefulWidget {
  const ConfettiBurst({super.key, required this.triggerKey});

  final int triggerKey;

  @override
  State<ConfettiBurst> createState() => _ConfettiBurstState();
}

class _ConfettiBurstState extends State<ConfettiBurst> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  final List<_Particle> _particles = [];
  final _rng = Random();

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1800));
  }

  @override
  void didUpdateWidget(covariant ConfettiBurst oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.triggerKey != widget.triggerKey && widget.triggerKey > 0) {
      _particles.clear();
      for (var i = 0; i < 60; i++) {
        _particles.add(_Particle(
          angle: _rng.nextDouble() * 2 * pi,
          speed: 120 + _rng.nextDouble() * 220,
          color: [Colors.teal, Colors.amber, Colors.blue, Colors.pink, Colors.green, Colors.orange][_rng.nextInt(6)],
          size: 4 + _rng.nextDouble() * 6,
        ));
      }
      _ctrl.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (_, __) {
        if (!_ctrl.isAnimating) return const SizedBox.shrink();
        return IgnorePointer(
          child: CustomPaint(
            size: MediaQuery.of(context).size,
            painter: _ConfettiPainter(_particles, _ctrl.value),
          ),
        );
      },
    );
  }
}

class _Particle {
  _Particle({required this.angle, required this.speed, required this.color, required this.size});
  final double angle;
  final double speed;
  final Color color;
  final double size;
}

class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.particles, this.t);
  final List<_Particle> particles;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 3);
    for (final p in particles) {
      final x = center.dx + cos(p.angle) * p.speed * t;
      final y = center.dy + sin(p.angle) * p.speed * t + 200 * t * t;
      final opacity = (1 - t).clamp(0.0, 1.0);
      final paint = Paint()..color = p.color.withValues(alpha: opacity);
      canvas.drawCircle(Offset(x, y), p.size * (1 - 0.3 * t), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _ConfettiPainter oldDelegate) => oldDelegate.t != t;
}