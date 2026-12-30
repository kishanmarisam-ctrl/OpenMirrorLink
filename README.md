# OpenMirrorLink

**[Privacy Policy](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/PRIVACY.md)** · **[Support](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md)** · [Microsoft Store publishing guide](docs/microsoft-store.md)

OpenMirrorLink is the open-source home of MirrorLink, a Windows x64 app for mirroring Android and iOS screens side by side. It uses USB, local Wi-Fi and optional Bluetooth, with no cloud relay.

**[Screen Cast beta 1.1.0-beta.1 for Windows x64](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/tag/v1.1.0-beta.1)** · [Beta installer](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.1.0-beta.1/MirrorLink-Setup.exe) · [Beta portable EXE](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.1.0-beta.1/MirrorLink-Portable.exe) · [Beta checksums](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.1.0-beta.1/SHA256SUMS.txt)

**[Stable 1.0.0 for Windows x64 (without Screen Cast)](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/tag/v1.0.0)** · [Installer](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.0.0/MirrorLink-Setup.exe) · [Portable EXE](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.0.0/MirrorLink-Portable.exe) · [SHA-256 checksums](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.0.0/SHA256SUMS.txt)

Automated tests use simulated devices. Physical Miracast connections, camera recording, Bluetooth pairing and input accuracy still need validation.

![MirrorLink workspace captured by the UI integration test with simulated Android discovery](docs/workspace.png)

## Mirror Android without debugging

1. Use the Screen Cast beta. Turn on Wi-Fi on both devices. Choose **Screen Cast → Open Wireless Display**. If necessary, add **Wireless Display** under Windows Optional features. You can also launch it from Start.
2. On Samsung, swipe down twice and tap **Smart View**. On iQOO, search Settings for **Smart Mirroring**, **Screen mirroring** or **Cast**. Select the PC name shown in Wireless Display and confirm the connection.
3. Watch in Windows or return to MirrorLink and click **Show in MirrorLink**. This previews only the receiver window. Leave it open and unminimized. End casting on the phone, even if you close the preview.

Screen Cast is view only and requires Miracast support on both devices. Google Cast alone is incompatible. Windows handles playback and pairing. The preview can include the receiver's prompts. Use Android USB or advanced ADB for direct input. See [troubleshooting](SUPPORT.md).

## Monitor a two-phone shoot

Use **Creator mode** for a view-only preview while each phone records its own video and audio.

1. With all panels closed, select **Creator mode** in the header. Connect two Android phones, or one Android phone and one iPhone. Use USB for Android when possible. The receiver accepts one AirPlay sender at a time.
2. Open Camera on each phone. Frame both shots using the side-by-side previews. Start video recording **on each phone**. Check both recording timers and wave a hand in front of each lens. A missing frame warning means MirrorLink has received no new decoded picture for about three seconds. It cannot detect a black preview or verify that a phone is recording.
3. Make a short test take and play both files back on the phones to check picture and sound. For easier editing, clap once in view of both cameras. The previews can have different delays.
4. Start and stop each take on the phones. The originals stay on the phones. The optional PC record button saves only a silent screen preview, including any visible camera controls. Disconnect all panels to leave Creator mode.

For ADB and AirPlay, Creator mode requests a lighter preview (960 px on the long edge, 24 fps, 2 Mbps on Android). It mirrors the display, leaves the phone camera and microphone to the recording app, and disables remote input. It does not change the recording resolution. Actual results depend on the phone, OS, and camera app. Some devices hide camera previews over screen sharing or lack a second video encoder while filming. If a preview freezes, check the recording on the phone first. Between takes, try standard 1080p at 30 fps with HDR off and reconnect. If the preview stays black, use the phone display. See the [hardware checklist](docs/camera-checks.md).

## Installation and use

Use Windows 11 x64. Compare `Get-FileHash .\MirrorLink-Setup.exe` with SHA256SUMS.txt before installing, or verify and start MirrorLink-Portable.exe directly. The builds are unsigned and Windows SmartScreen may warn. Use only trusted builds. The installed version includes an uninstaller and Start Menu shortcut. Device drivers and Windows media features may be needed.

- **Android USB** — Enable Developer options and USB debugging. Connect with a data cable, approve the RSA prompt and choose the detected phone. Some vendors require a separate USB debugging security setting for control.
- **Advanced Android control** — Choose **Android USB → Advanced · ADB over Wi-Fi**. On Android 11+ enable Wireless debugging. On the same private LAN enter the pairing address, port and code. Next connect with the debugging address and port. Choose the device after it appears. Only private IPv4 addresses are accepted. Re-pair if the address or trust changes.
- **iOS AirPlay** — Start the receiver and allow UxPlay through the firewall on trusted private networks. Choose MirrorLink in Control Center → Screen Mirroring, then enter the panel code. The receiver uses mDNS and dynamic AirPlay ports. One AirPlay sender is supported alongside multiple Android sessions. Re-select the receiver if iOS ends a session.
- **Optional iOS input** — Enable Settings → Accessibility → Touch → AssistiveTouch. Open the panel pointer tool. Try Windows Bluetooth and pair this PC from the phone. Windows must permit the HID GATT service and the adapter must support peripheral mode. If unavailable, use the ESP32 below. The two transports cannot establish that the Bluetooth peer is the AirPlay sender. Pair only the intended phone and disconnect HID before switching devices.
- **ESP32** — Use a dedicated classic ESP32 DevKit with 4 MB flash and USB serial. Flash MirrorLink-ESP32.bin at address 0x0 using Espressif's flash tool. This overwrites the existing firmware. Connect USB, select the detected COM port, enable the pointer and pair *MirrorLink HID* from the iPhone. Never select an unrelated USB serial device. The app requires a firmware handshake and both reports to be subscribed. Use only in a trusted pairing environment.

Click the screen to focus it. Android via ADB supports drag, swipe, hold, wheel, text and navigation keys. iOS provides experimental relative mouse and US keyboard input. Adjust horizontal and vertical travel to reach the opposite edge, and repeat after rotation. The crop button removes common portrait padding when needed. Acceleration, aspect ratio and app behavior can cause drift. There is no iOS touch injection or multitouch. XCTest/WebDriverAgent would require a Mac, Xcode, Developer Mode and a signed test runner, so they are outside the Windows runtime.

Drag the separator between two panels to resize them. Use the toolbar to rotate Android, expand a panel, take PNG screenshots or record silent WebM. Closing the window during a capture stops the recording and keeps the window open during saving. Close again after the save completes. Captures go under Pictures or Videos in MirrorLink. Recordings auto-stop around 240 MB. Settings apply on reconnect, with a maximum target of 1920 px on the longer edge and 60 fps. Frame rate and local receive-to-draw time vary by hardware. MirrorLink does not capture audio or support DRM-protected content or full Unicode keyboard input. Windows may play cast audio separately.

## Source build

Use Node 24, .NET 8 SDK, Windows x64, Python 3.12 and MSYS2 UCRT64. The [Windows workflow](.github/workflows/windows.yml) lists the exact packages and build steps. Run `npm ci`, `npm run check` and `npm run ui` with Chrome installed. Prepare the pinned Android tools with `node scripts/android.mjs`, run `dotnet publish native -c Release -o vendor/hid`, build UxPlay in UCRT64 with `bash scripts/uxplay.sh`, then run `node scripts/notices.mjs`. Use `npm start` for development and `npm run package` for NSIS. Build the bridge using PlatformIO with `pio run`, then `python scripts/firmware.py` and `node scripts/verify.mjs`.

Electron's sandboxed React renderer uses WebCodecs for H.264. The main process owns ADB tunnels, persistent scrcpy 5.2 control sockets, the PIN-gated UxPlay process, loopback RTP and optional HID. Session generations and active-panel checks isolate input. No accounts, telemetry or cloud service are required.

GPL-3.0-or-later. See [third-party notices](THIRD_PARTY.md).
