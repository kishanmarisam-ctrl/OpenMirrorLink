# MirrorLink
- Linux x64, Node 24, authenticated GitHub CLI. No attached USB or Windows host. Target a beta pending hardware validation.
- Architecture selected. Electron, React, TypeScript, H.264 WebCodecs, scrcpy over ADB, UxPlay, ESP32 HID.
- Android discovery, wireless pairing, socket transport, protocol and input routing implemented. Checked scrcpy archive SHA-256. Audit overrides cleared ten build dependency advisories.
- UxPlay RTP, WinRT HID helper and USB serial HID implemented. Windows .NET helper cross-published. Native HID and AssistiveTouch require live validation.
- Unified UI, capture, per-device controls and timing integrated. Firmware compiled and merged. UxPlay cross-built with LLVM-MinGW and MSYS2. Linux Electron smoke, typecheck, lint, nine protocol/session tests and Chromium dual-stream integration passed.
- Wine initialized the receiver but failed to run x86 ADB. Native Windows startup and physical testing pending. Linux packaging will extract the NSIS uninstaller with Electron Builder's reader.
- Ten tests now pass, including a simulated ADB process and two real TCP sockets. Actionlint and npm audit passed. Installer archive, x64 app and uninstaller inspected.
