# Ultimate Mortal Kombat Trilogy 2026 (React Web App)

This project is a React + TypeScript + Vite rewrite of the imported Android application (`iq.alawi.trilogy`, v2026.2). It preserves the original bilingual Arabic/English interface, visual styling, menus, controls, move guide, and local storage workflows.

## Ported Features

- **Bilingual UI (Arabic RTL / English LTR)** with instant language switching persisted in `localStorage`.
- **Main Menu & Navigation** (`Arena.java`): 36% vector artwork panel (`menu_art.xml`) paired with a 64% scrollable crimson-and-gold gradient menu.
- **Secrets, Scenes & Music Vault**: Launch shortcuts for Unlocked Main Menu, Sound Test & Music, Opening Sequence, Options & Code Demo, Secrets Timer & Win Screen, and Killer Codes & Prizes.
- **Searchable Fighter Move Guide**: Loads and parses `public/assets/moves` using the original section rules with live search and selectable move lists.
- **Fight Modifiers (Cheats)**: Persistent bitmask toggles for Infinite health, One-hit opponent, Infinite time, Infinite run, Unlimited finish time, and Automatic Fatality 1.
- **Save Slot Manager**: Three renameable slots (`classic-slot0` to `classic-slot2`) backed by `IndexedDB` with timestamps, quick save/restore, file import (with 64 MiB limit and overwrite confirmation), and `.state` export.
- **ROM File Validation**: Local file picker validating the exact 10 MiB (`10,485,760` bytes) ROM size, storing it in `IndexedDB`, and offering copyable diagnostics on error.
- **Audio & Controls (`AudioOutput.java` & `ControllerPad.java`)**:
  - Web Audio API engine honoring mute and volume cycling.
  - Full HTML5 Canvas on-screen controller with exact button layout, multi-touch pointer events, facing-aware Back Kick (`↶`), scale (`65%–175%`), opacity (`30%–100%`), high-contrast preset, and drag-to-reposition editor.
  - USB/Bluetooth Web Gamepad API support with interactive button remapping, duplicate-binding detection, and Mode-button reservation, plus desktop keyboard bindings (`WASD`/Arrows, `Z/X/C/Q/E/R`, `Enter`, `Escape`).
- **Finish Him Menu**: Ten finisher actions mirroring the Android selector.
- **Dedication & Credits**: Preserves original developer credits (`Eng. Issam Al Alawi`, `محمد جمال نعمه`, `UMKT h23 • KABAL_MK`, `Genesis Plus GX • Eke-Eke / Charles MacDonald`) and displays the full `public/assets/LICENSE.txt`.

## Known Limitations

- The original Android repository only included closed-source native binaries (`libarena.so` and `libretro.so` / Genesis Plus GX) without C/C++ source code. Those native libraries cannot execute in a web browser, so the 4:3 `GameScreen` displays an honest runtime status readout (loaded ROM metadata, active modifiers, mode, and live input bitmask) rather than executing the Sega Genesis ROM.
- Save-state `.state` files imported from Android are stored verbatim for export/backup; browser quick-save/restore stores lightweight state snapshots (`umkt-web-state-v1`).

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
