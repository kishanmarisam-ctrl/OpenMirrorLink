## MirrorLink 1.1.0 for Windows 11 x64

**Android Screen Cast** is now the first connection option. On compatible phones it mirrors without developer options, USB debugging or wireless debugging.

1. Turn on Wi-Fi on both devices. Select **Screen Cast → Open Wireless Display**. If needed, add **Wireless Display** under Windows Optional features and launch it from Start.
2. On **Samsung**, swipe down twice and tap **Smart View**. On **iQOO**, search Settings for **Smart Mirroring**, **Screen mirroring** or **Cast**. Select the PC name shown in Wireless Display and approve the connection.
3. Watch in Wireless Display or keep that window open and select **Show in MirrorLink** for a view-only panel. To stop casting, disconnect on the phone. Closing the preview only stops the PC capture.

Both devices need Miracast support. Google Cast-only devices are incompatible. Protected content or minimized windows may show a blank preview. For mouse and keyboard control choose **Android USB** or its **Advanced · ADB over Wi-Fi** option. AirPlay, Creator mode and local screenshots and recordings remain available. Stream settings now links to the privacy policy and support page.

**Download** the installer (MirrorLink-Setup.exe) or standalone version (MirrorLink-Portable.exe). These builds are unsigned and Windows SmartScreen may warn. Compare the SHA-256 from PowerShell `Get-FileHash .\MirrorLink-Setup.exe` or `Get-FileHash .\MirrorLink-Portable.exe` with SHA256SUMS.txt. The ESP32 firmware is optional and supports experimental iOS input.

Automated tests cover simulated receiver video, resizing, preview cleanup and input isolation. The Windows workflow checks packaging, native window lookup and startup. Physical Samsung, iQOO and Bluetooth connections have not been verified. See [Support](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md) for help.
