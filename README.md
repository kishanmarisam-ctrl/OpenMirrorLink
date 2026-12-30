# OpenMirrorLink

**[Privacy Policy](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/PRIVACY.md)** · **[Support](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md)** · [Microsoft Store publishing guide](docs/microsoft-store.md)

OpenMirrorLink is the open-source home of MirrorLink, a Windows x64 app for mirroring Android and iOS screens side by side. It uses USB, local Wi-Fi and optional Bluetooth, with no cloud relay.

**[Download MirrorLink 1.2.0 for Windows 11 x64](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/tag/v1.2.0)** · [Installer](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.2.0/MirrorLink-Setup.exe) · [Portable EXE](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.2.0/MirrorLink-Portable.exe) · [SHA-256 checksums](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/download/v1.2.0/SHA256SUMS.txt)

Automated checks use simulated phones and a real UxPlay receiver with local protocol requests. Physical casting, camera recording, Bluetooth pairing and input accuracy still need hardware validation.

![MirrorLink workspace captured by the UI integration test with simulated Android discovery](docs/workspace.png)

## Mirror Android without debugging

1. Turn on Wi-Fi on both devices. Choose **Screen Cast → Start Screen Cast** in MirrorLink. Wait for the PC name to appear in its panel.
2. On Samsung, swipe down twice and tap **Smart View**. On iQOO, look for **Smart Mirroring**, **Screen mirroring** or **Cast**. Select the PC shown in the panel.
3. Approve only your own device and enter the PIN if requested. The video appears in the workspace. End the session on your phone or disconnect the panel.

Screen Cast is view only. It requires Miracast reception on the Windows PC and Miracast transmission on the phone. Google Cast alone is incompatible. If needed, install the Windows Wireless Display optional feature. Keep other receivers closed. Use Android USB or Wi-Fi with ADB for direct input.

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
- **Advanced Android control** — Choose **Android → Android Wi-Fi · ADB**. On Android 11+ enable Wireless debugging. On the same private LAN enter the pairing address, port and code. Next connect with the debugging address and port. Choose the device after it appears. Only private IPv4 addresses are accepted. Re-pair if the address or trust changes.
- **iOS AirPlay** — On a trusted private network choose **AirPlay receiver**. Select the Wi-Fi or Ethernet adapter shared with the phone if automatic selection is wrong. Start the receiver and allow uxplay.exe through the private firewall. Use **Control Center → Screen Mirroring → MirrorLink** and enter the panel PIN. No phone app is needed. Discovery uses mDNS and streaming uses dynamic ports.
- **Optional iOS input** — Enable Settings → Accessibility → Touch → AssistiveTouch. Open the panel pointer tool. Try Windows Bluetooth and pair this PC from the phone. Windows must permit the HID GATT service and the adapter must support peripheral mode. If unavailable, use the ESP32 below. The two transports cannot establish that the Bluetooth peer is the AirPlay sender. Pair only the intended phone and disconnect HID before switching devices.
- **ESP32** — Use a dedicated classic ESP32 DevKit with 4 MB flash and USB serial. Flash MirrorLink-ESP32.bin at address 0x0 using Espressif's flash tool. This overwrites the existing firmware. Connect USB, select the detected COM port, enable the pointer and pair *MirrorLink HID* from the iPhone. Never select an unrelated USB serial device. The app requires a firmware handshake and both reports to be subscribed. Use only in a trusted pairing environment.

Click the screen to focus it. Android via ADB supports drag, swipe, hold, wheel, text and navigation keys. iOS provides experimental relative mouse and US keyboard input. Adjust horizontal and vertical travel to reach the opposite edge, and repeat after rotation. The crop button removes common portrait padding when needed. Acceleration, aspect ratio and app behavior can cause drift. There is no iOS touch injection or multitouch. XCTest/WebDriverAgent would require a Mac, Xcode, Developer Mode and a signed test runner, so they are outside the Windows runtime.

Drag the separator to resize two panels. **Auto** follows the incoming picture. **0°**, **90°**, **180°** and **270°** apply a clockwise offset to that panel. **Fit** keeps the whole image. **Fill** crops the sides or top and bottom. Use fullscreen for a single shot. The separate Android rotate command changes the device orientation.

PNG screenshots and silent WebM recordings use the original video orientation. Check **Record with preview rotation** before starting to lock the current offset for a clip. Changing the preview during recording leaves the saved angle alone. The full frame is saved, including areas hidden by Fill. Files go to MirrorLink in Pictures or Videos. Recordings stop around 240 MB. If you close during recording, wait for saving and close again.

ADB and AirPlay can request up to 1920 px on the long edge and 60 fps. Miracast previews are limited to 30 fps, or 24 in Creator mode. Actual performance varies. Panel timing measures local receipt to draw. Protected content, audio capture and full Unicode keyboard input are unsupported.

## Source build

Use Node 24, .NET 8 SDK, Windows x64, Python 3.12 and MSYS2 UCRT64. The [Windows workflow](.github/workflows/windows.yml) lists the exact packages and build steps. Run `npm ci`, `npm run check` and `npm run ui` with Chrome installed. Prepare the pinned Android tools with `node scripts/android.mjs`, run `dotnet publish native -c Release -o vendor/hid`, build UxPlay in UCRT64 with `bash scripts/uxplay.sh`, then run `node scripts/notices.mjs`. Use `npm start` for development and `npm run package` for NSIS. Build the bridge using PlatformIO with `pio run`, then `python scripts/firmware.py` and `node scripts/verify.mjs`.

The sandboxed React renderer decodes H.264 with WebCodecs. Electron manages ADB, persistent scrcpy 5.2 control sockets and optional HID. Headless UxPlay passes H.264 access units through a private pipe. The Windows Miracast receiver serves JPEG frames from a Direct3D surface after approval. No separate player or desktop capture is needed. Session generations and active-panel checks isolate input. No accounts, telemetry or cloud service are required.

GPL-3.0-or-later. See [third-party notices](THIRD_PARTY.md).
