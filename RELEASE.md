## MirrorLink 1.2.0 for Windows 11 x64

Mirror Android and iOS screens side by side in one workspace. Each panel now has independent rotation, Fit, Fill and fullscreen. Screenshots and recordings keep the original orientation by default. Choose **Record with preview rotation** before recording to save a rotated clip.

- **Samsung and iQOO** — Choose **Screen Cast → Start Screen Cast**, select the PC in Smart View or Smart Mirroring and approve the sender. This view-only mode needs Miracast support on both devices. It no longer opens a separate player. Google Cast alone is incompatible.
- **Android control** — Use an authorized USB or Wi-Fi debugging connection. Mouse input follows the preview rotation and crop.
- **iPhone and iPad** — Start the AirPlay receiver on your private LAN. Choose **Control Center → Screen Mirroring → MirrorLink** and enter the panel PIN. If needed, check the selected adapter, private firewall access for uxplay.exe and **Stream settings → Receiver diagnostics**. Retry restarts the receiver.

Download **MirrorLink-Setup.exe** or **MirrorLink-Portable.exe**. Compare the PowerShell output of `Get-FileHash .\MirrorLink-Setup.exe` or the portable equivalent with **SHA256SUMS.txt**. These builds are unsigned and SmartScreen may warn. ESP32 firmware is optional for experimental Bluetooth input.

Automated checks cover simulated phone video and control, rotation, recording, recovery, local UxPlay information and PIN requests, Windows packaging and app startup. Physical device sessions, wireless driver compatibility, Bluetooth and camera recording remain unverified. Protected video may be black. Recordings are silent. [Setup and troubleshooting](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md)
