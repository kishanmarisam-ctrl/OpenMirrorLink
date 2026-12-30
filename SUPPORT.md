# Support for Open Phone View - Mirror & Control

The Windows application is called **MirrorLink**. Its open-source project is [OpenMirrorLink](https://github.com/kishanmarisam-ctrl/OpenMirrorLink).

**[Get help or report a problem on GitHub Issues](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/issues)** · [Privacy Policy](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/PRIVACY.md)

**Issues are public.** Search existing reports first. To post, sign in to GitHub and select **New issue**. Include your app and Windows versions, phone OS version, connection type, steps, expected result and what happened. Use a short, redacted error message. Never post personal or contact details, screen captures, raw logs, serial numbers, network addresses, PINs, pairing codes, passwords or keys. For a private concern, request a private follow-up without including the details.

## Install or remove

1. Use a Windows 11 x64 PC. Download **MirrorLink-Setup.exe** or **MirrorLink-Portable.exe** and **SHA256SUMS.txt** from the same [GitHub release](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/latest).
2. In PowerShell in the download folder, run `Get-FileHash .\MirrorLink-Setup.exe -Algorithm SHA256` or substitute the portable filename. Compare the entire hash with the matching entry. Stop if it differs. The GitHub builds are unsigned and may trigger SmartScreen. Keep security protections enabled and run only software you trust.
3. Run Setup and open **MirrorLink** from Start, or run the verified portable EXE directly. Device drivers and Windows media features may be needed. The Windows builds bundle the mirroring tools.
4. To remove the installed version, close it and use **Settings → Apps → Installed apps → MirrorLink → Uninstall**. For portable use, close the app and delete the executable. Remove captures and revoke device trust separately as described in the privacy policy.

## Android Screen Cast without debugging

Use [MirrorLink 1.1.0](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/tag/v1.1.0) or later. If you only see USB and wireless debugging options, check that you launched the updated app.

1. Turn on Wi-Fi on both devices. Select **Screen Cast → Open Wireless Display**. If the Windows app is missing, open **Optional features**, add **Wireless Display**, then launch it from Start or **Settings → System → Projecting to this PC**.
2. On Samsung, swipe down twice and select **Smart View**. On iQOO, search Settings for **Smart Mirroring**, **Screen mirroring** or **Cast**. Names and support depend on the model and OS version.
3. Select the PC name shown in Wireless Display and approve only the intended sender. Once connected, watch in that window or return to MirrorLink and choose **Show in MirrorLink**. This adds a view-only panel. Its contents can include prompts and other senders. The panel cannot tell whether a phone is connected.
4. To stop, disconnect casting on the phone and close Wireless Display. **Close preview** ends only MirrorLink's capture.

**If the PC is missing**, check projection settings, Wi-Fi and graphics drivers. Both devices must support Miracast. A Google Cast-only menu cannot see a Miracast receiver. **If the preview is missing or black**, keep exactly one Wireless Display window open and unminimized. Try reopening the preview. Windows or protected content may block window capture. Watch directly in Wireless Display if needed.

## Android control and iOS mirroring

| Device | Setup and features |
| --- | --- |
| Android via USB | Enable Developer options and USB debugging. Use a data cable, unlock the phone, check and approve the PC's authorization prompt and choose the phone under **Available**. ADB grants broad access. Trust only your own PC. |
| Android control via Wi-Fi | On Android 11 or later enable Wireless debugging on a trusted private LAN. Choose **Android USB → Advanced · ADB over Wi-Fi**. Enter the pairing IP address and port with the six-digit code and select **Pair**. Then use the main debugging IP address and port with the code field empty and select **Connect**. Select the detected device. Only private IPv4 addresses are accepted. |
| iPhone or iPad | Connect both devices to the same trusted network. Choose **AirPlay receiver → Start receiver**. In Control Center select **Screen Mirroring → MirrorLink** and enter the panel PIN. AirPlay provides video. You can have one AirPlay sender alongside multiple Android panels. |
| Optional iOS input | Enable **Settings → Accessibility → Touch → AssistiveTouch**. In the panel choose **Bluetooth pointer**, select Windows Bluetooth, enable the pointer and pair the intended phone. This needs a compatible adapter and Windows permission to advertise a Bluetooth HID service. A dedicated [ESP32 USB bridge](https://github.com/kishanmarisam-ctrl/OpenMirrorLink#installation-and-use) is an optional alternative. |

Click the intended panel to focus it. **Direct Control** on Android supports taps, holds, drags, swipes, scrolling, keyboard input, navigation and rotation. **Mirroring** is view only. **Pointer Control** is experimental relative mouse and US keyboard input. AirPlay and Bluetooth can connect to different phones. Check the paired device and disconnect HID before switching. There is no direct iOS touch injection or multitouch.

To monitor a shoot, close all panels, select **Creator mode** and reconnect. Start and stop camera recordings on the phones. This mode disables remote input. A moving preview cannot confirm that a phone is recording. Test a short take on each phone before filming.

## Troubleshooting

- **Missing or unauthorized Android device.** Check the ADB status in **Stream settings**, try a data cable and another USB port, check the manufacturer's Windows driver, unlock the phone and refresh. Revoke stale debugging authorizations and approve the correct PC again. Some phones need separate permission for simulated input.
- **Wireless ADB connection fails.** Pairing and debugging often use different ports. Recheck both after a network change. Avoid guest networks that isolate devices. Disconnect a retrying panel before pairing again.
- **AirPlay receiver missing or disconnected.** Allow UxPlay on trusted private networks only. Check local multicast discovery (mDNS), client isolation and firewall rules. Restart the receiver and select MirrorLink again on the phone. Use the current panel PIN.
- **Pointer missing or drifting.** Confirm AssistiveTouch and both Bluetooth mouse and keyboard connections. Recalibrate horizontal and vertical travel after rotating. Try the portrait crop tool for padding. Pointer acceleration and app behavior can affect accuracy. If using an ESP32, select only its known USB serial port.
- **Black, frozen or slow video.** Check Windows media features and graphics drivers. Try USB or lower quality in **Stream settings** and reconnect. Protected content and some camera apps can hide video. A stale frame warning can indicate an idle screen or interrupted stream. Actual resolution, frame rate and delay vary.
- **Missing capture or sound.** Look under **Pictures → MirrorLink** for PNG screenshots and **Videos → MirrorLink** for silent WebM recordings. Check free space and folder permissions. Recording stops around 240 MB. Wait for saving to finish before closing again. MirrorLink captures no audio. Windows may play cast audio. Full Unicode keyboard input is unsupported.

Automated tests simulate devices. Physical phone compatibility, camera recording while mirroring and Bluetooth input accuracy require testing on your hardware.
