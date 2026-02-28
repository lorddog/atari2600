# Atari 2600 Evolution - Ultimate Emulator

Welcome to the Atari 2600 Evolution - Ultimate Emulator, a web-based, hardware-accurate emulator of the legendary Atari Video Computer System (VCS), written entirely in JavaScript.

## Features

- **Hardware-Accurate Cycle Stepping**: Highly precise TIA rendering and MOS 6502 CPU emulation.
- **Advanced Cartridge Support (Bankswitching)**: Supports F8, F6, FE, E0, and DPC formats (Play Decathlon, Pitfall II, and more!).
- **Save States**: Save and load your game progress instantly directly from the UI.
- **Gamepad Support**: Plug and play with an Xbox or PlayStation controller!
- **UI Customization**: English/German localization, scalable zoom toggle, CRT scanlines, and black & white display toggle.

![Pitfall II Gameplay](screenshots/gameplay.png)

## Getting Started

1. Start a local web server in the emulator directory. For example, using Python:
   ```bash
   python -m http.server 8080
   ```
2. Open your web browser and navigate to: `http://localhost:8080`
3. Use the **Game Load Menu** dropdown on the right panel to pick a pre-installed ROM, or drag-and-drop your own `.bin` or `.a26` ROM file directly onto the screen.

## Controls

| Action | Keyboard | Gamepad |
| :--- | :--- | :--- |
| **Joystick** | Arrow Keys or W/A/S/D | D-Pad or Left Analog Stick |
| **Fire** | Space or Left/Right Ctrl | A/B/X/Y Buttons |
| **Paddle** | Mouse Movement | N/A |
| **Console Reset** | Click "RESET" Button | N/A |
| **Console Select**| Click "SELECT" Button | N/A |

---

# Atari 2600 Evolution - Ultimativer Emulator (Deutsch)

Willkommen beim Atari 2600 Evolution, einem webbasierten, hardware-akkuraten Emulator des legendären Atari Video Computer Systems (VCS), vollständig in JavaScript geschrieben.

## Funktionen

- **Hardware-Akkurates Emulieren**: Hochpräzises Rendering der TIA sowie MOS 6502 CPU-Emulation.
- **Erweiterter Cartridge-Support (Bankswitching)**: Unterstützt F8, F6, FE, E0 und DPC Formate (Spielen Sie Decathlon, Pitfall II und viele mehr!).
- **Speicherstände (Save States)**: Den Fortschritt im Spiel jederzeit speichern und wieder laden.
- **Gamepad-Support**: Plug & Play mit einem Xbox- oder PlayStation-Controller!
- **UI-Anpassungen**: Englische/Deutsche Übersetzung, stufenloser Zoom, CRT-Scanlines und ein Schwarz-Weiß-Schalter.

![Pitfall II Gameplay](screenshots/gameplay.png)

## Loslegen

1. Starten Sie einen lokalen Webserver im Verzeichnis des Emulators. Beispiel mit Python:
   ```bash
   python -m http.server 8080
   ```
2. Öffnen Sie Ihren Webbrowser und gehen Sie auf: `http://localhost:8080`
3. Nutzen Sie das **Spiel Lade-Menü** rechts in der Seitenleiste, um ein vorinstalliertes ROM auszuwählen, oder ziehen Sie eigene `.bin` / `.a26` Dateien per Drag & Drop in den Emulator.

## Steuerung

| Aktion | Tastatur | Gamepad |
| :--- | :--- | :--- |
| **Joystick** | Pfeiltasten oder W/A/S/D | D-Pad oder Linker Analog-Stick |
| **Feuer** | Leertaste oder Strg | A/B/X/Y Tasten |
| **Paddle** | Mausbewegung | n/v |
| **Konsole Reset** | Klick auf "RESET" | n/v |
| **Konsole Select**| Klick auf "SELECT" | n/v |
