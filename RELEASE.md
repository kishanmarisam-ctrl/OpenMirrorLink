## MirrorLink 1.0.0 for Windows 11 x64

Mirror Android over USB or Wi-Fi and iPhone or iPad over AirPlay. This release includes side-by-side previews, Android controls, PNG screenshots, silent WebM recording and optional experimental Bluetooth input for iOS.

**Creator mode** lets you monitor two Android phones or one Android phone and one iPhone side by side. Turn it on before connecting. Start and stop recording in each phone’s Camera app. The originals and their sound stay on the phones. The optional PC recording saves a silent WebM of the screen.

- Requests a lower-load display preview at 960 px and 24 fps, with remote input disabled.
- Warns if a preview stops updating. Test both cameras before a shoot. Some devices hide previews or limit simultaneous video encoding.
- Fixes AirPlay cropping, prevents disconnected sessions from starting late and keeps the window open during capture saves.

## Downloads

Choose **MirrorLink-Setup.exe** to install or **MirrorLink-Portable.exe** to run without installing. Both builds are unsigned and Windows SmartScreen may warn. Compare the output of `Get-FileHash .\MirrorLink-Setup.exe` or `Get-FileHash .\MirrorLink-Portable.exe` with **SHA256SUMS.txt**.

**MirrorLink-ESP32.bin** is optional firmware for a dedicated ESP32 DevKit. Creator mode does not need it.

Automated tests use simulated phones. Physical camera compatibility and Bluetooth input accuracy remain unverified. Only one AirPlay sender is supported at a time. See the [setup guide](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/v1.0.0/README.md) and [camera checks](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/v1.0.0/docs/camera-checks.md).
