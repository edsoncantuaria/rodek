import 'package:flutter/material.dart';

/// Tokens shared with the web app (public/css/tokens.css).
abstract final class Tone {
  static const field = Color(0xFF14171A);
  static const concrete = Color(0xFFC9CFCB);
  static const plate = Color(0xFFF2F4F3);
  static const asphalt = Color(0xFF15181B);
  static const sign = Color(0xFF566067);
  static const curb = Color(0xFFC9CFD1);
  static const action = Color(0xFFD2380F);
  static const actionPressed = Color(0xFFA62A0A);
  static const water = Color(0xFF1E4854);
  static const delivered = Color(0xFF1F7A55);
  static const late = Color(0xFF8A5E00);
}

ThemeData rodekTheme() {
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(6));
  const button = Size(48, 52);
  const label = TextStyle(
    fontFamily: 'Overpass',
    fontSize: 16,
    fontWeight: FontWeight.w700,
  );
  return ThemeData(
    useMaterial3: true,
    fontFamily: 'Overpass',
    scaffoldBackgroundColor: Tone.concrete,
    colorScheme: const ColorScheme.light(
      primary: Tone.action,
      onPrimary: Colors.white,
      surface: Tone.plate,
      onSurface: Tone.asphalt,
      outline: Tone.curb,
      error: Tone.action,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: shape,
        minimumSize: button,
        textStyle: label,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: shape,
        minimumSize: button,
        textStyle: label,
        foregroundColor: Tone.asphalt,
        side: const BorderSide(color: Tone.sign),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(6)),
    ),
  );
}
