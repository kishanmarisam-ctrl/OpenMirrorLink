# MirrorLink — beta
- Implemented the unified UI, Android scrcpy 5.2, UxPlay RTP, Windows BLE HID and ESP32 bridge.
- TypeScript, lint, 10 automated tests, dual-stream browser integration with recording, Linux Electron startup, Actionlint and npm audit passed. No reported npm vulnerabilities.
- Cross-built UxPlay, Windows HID helper and ESP32 firmware. Wine initialized the receiver but failed on x86 ADB. Linux packaging recovered using Electron Builder's uninstaller reader and disabling automatic updater metadata.
- Built unsigned x64 installer and portable distributions. Verified PE structure, uninstaller, both nested archives, packaged UI match and checksums. Native Windows startup, physical devices and Bluetooth remain unverified. No stable release.
- Public OpenMirrorLink repository created. The Windows workflow checks native startup and packaging before beta publication.
- First Windows CI run passed checks and built the Android, HID and AirPlay dependencies. Fixed NSIS argument parsing by invoking its native compiler directly.
