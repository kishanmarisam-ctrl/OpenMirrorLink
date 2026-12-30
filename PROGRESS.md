# MirrorLink progress

## 1.0.0
- Implemented the unified UI, Android scrcpy 5.2, UxPlay RTP, Windows BLE HID and ESP32 bridge.
- TypeScript, lint, 14 automated tests on Linux, dual-stream browser integration with recording, Linux Electron startup, Actionlint and npm audit passed. No reported npm vulnerabilities.
- Cross-built UxPlay, Windows HID helper and ESP32 firmware. Wine initialized the receiver but failed on x86 ADB. Linux packaging recovered using Electron Builder's uninstaller reader and disabling automatic updater metadata.
- Built unsigned x64 installer and portable distributions. Verified PE structure, uninstaller, both nested archives, packaged UI match and checksums. The [Windows workflow](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/actions/runs/51285499282) verified packaged startup and public download checksums for the Creator mode build.
- Public OpenMirrorLink repository created. The Windows workflow checks native startup and packaging before publication.
- First Windows CI run passed checks and built the Android, HID and AirPlay dependencies. Fixed NSIS argument parsing by invoking its native compiler directly.

## Creator mode
- The [original beta workflow](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/actions/runs/51266760638) passed Windows packaging, startup and publication on commit `cacd09e`.
- Added a view-only camera monitoring preset, stale preview warning, immediate AirPlay crop, capture close protection and cancellation of pending device starts.
- The browser and loopback tests simulate senders. Physical concurrent camera recording, Bluetooth and input accuracy remain unverified. See [camera checks](docs/camera-checks.md) before claiming device support.

## Microsoft Store preparation
- Reviewed local device data flows, published policy and support sources, and added fixed browser links in Stream settings. See the [Partner Center guide](docs/microsoft-store.md) for listing assets and the outstanding Windows signing and device checks.

## Android Screen Cast · 1.1.0-beta.1
- Made Miracast the first Android flow. Windows handles the wireless connection. An optional view-only panel captures the verified receiver window. ADB control is still available.
- Tested simulated preview rotation, reconnect, input isolation and one-use capture permissions. Added packaged Windows receiver lookup to CI. Physical Samsung Smart View and iQOO Smart Mirroring remain unverified.

## 1.1.0
- Promote the [Windows-tested Screen Cast build](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/actions/runs/52748398100) with updated version metadata and stable download links. The application code and dependencies are unchanged. Hardware verification and signing remain outstanding.

## 1.2.0
- Replaced external casting and window capture with a Windows Miracast frame server. Added a headless UxPlay pipe, LAN selection, read-only firewall diagnostics, startup checks and bounded recovery.
- Added independent rotation, Fit, Fill and optional rotated recordings. Local loopbacks, decoder and UI tests passed. The Windows UxPlay binary under Wine registered and answered information and PIN-start requests. No customer crash reports or physical phones were available.
