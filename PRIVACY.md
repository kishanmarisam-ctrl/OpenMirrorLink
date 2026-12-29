# Privacy Policy for Open Phone View - Mirror & Control

This policy covers the Windows desktop app named **MirrorLink** in the [OpenMirrorLink project](https://github.com/kishanmarisam-ctrl/OpenMirrorLink). Last updated 29 December 2026.

**MirrorLink accesses your phone's screen. The picture may contain personal information about you or others**, including messages, photos, camera previews, notifications, account details and one-time codes. Anyone who can see the PC display or a saved capture may see that information. Only mirror devices you have permission to use. Hide sensitive content and notifications before connecting, recording or sharing your PC screen.

The app works locally without a MirrorLink account. It has no telemetry, analytics, advertising, automatic crash reporting or cloud relay. The project maintainers do not receive your mirrored content, input, device list, pairing credentials or captures through the app. We do not sell this data or use it for profiling.

## What the app accesses and why

- **Discovery and diagnostics.** While open, MirrorLink checks Android Debug Bridge (ADB) for devices about every four seconds, even before you select one. This may start the local ADB server. Device models, serial numbers or network addresses, connection and authorization states help you select a device. Connection errors, frame rates and local rendering times help diagnose problems on the PC.
- **Android over USB or Wi-Fi.** When you choose a device, the app uses the computer's ADB authorization to copy and run a temporary scrcpy server on the phone. The server sends screen video to the PC. The app sends supported pointer, keyboard and navigation actions to the selected device. Wireless debugging uses a local IP address and port and may require a pairing code. ADB gives a trusted PC extensive access to the phone. Approve only your own trusted PC.
- **iPhone or iPad over local Wi-Fi.** Starting the AirPlay receiver advertises MirrorLink on the network using mDNS. Nearby network participants may see the receiver name, address and service details. UxPlay processes sender identifiers, network addresses, a receiver PIN and screen video to establish and display the session. Keep the PIN private. Local helper processes pass video to the app through the PC's loopback interface.
- **Optional Bluetooth control.** Opening pointer setup checks serial port names and USB vendor identifiers for compatible adapters. If enabled, Windows Bluetooth or a USB-connected ESP32 sends mouse and keyboard reports to the paired device. Bluetooth carries input only. The Bluetooth peer can differ from the AirPlay sender. Check the pairing before typing. Text or actions sent to an app on the phone are subject to that app's data practices.
- **Creator mode and captures.** Creator mode disables remote input. The phone's camera app handles any original filming and sound. MirrorLink displays what is visible on the phone screen and does not request the PC camera or microphone. PC screenshots and recordings include visible screen content. They do not include audio. Automatic clipboard synchronization is disabled.

## Storage, retention and your controls

| Data | Where it goes and what you can do |
| --- | --- |
| Live video, input and connection details | The app processes frames, input, addresses, codes, calibration and status in memory. It does not keep a session or keystroke history. Panels may reconnect. Use **Disconnect** to end a panel, stop Screen Mirroring on iOS and close the app to end discovery and clear session state. |
| Screenshots and recordings | Only a capture you start is saved. PNG files go to **Pictures → MirrorLink** and silent WebM files to **Videos → MirrorLink** under your Windows folders. Recordings buffer in memory and save when stopped, including at the size limit or when closing during a recording. These are ordinary files without separate app encryption. Use File Explorer to review, copy or delete them. They remain until removed and can survive uninstall. Empty the Recycle Bin and check backups and synced copies as needed. |
| Pairing and trust | ADB can remain running after exit and keep keys in your Windows profile, typically under `%USERPROFILE%\.android`. Windows, the phones and an optional bridge may retain pairing or trust records until revoked. On Android revoke USB debugging authorizations, forget wireless debugging pairings and disable debugging. Use **Disconnect HID**, forget Bluetooth pairings on both devices and clear bridge bonds before handing hardware to someone else. Review saved AirPlay connections on the sender. ADB keys can be shared with other tools. |
| Preferences and runtime files | The theme stays in the app's local browser storage. Electron and device helpers may keep local caches or diagnostic files. After quitting, you can clear MirrorLink's own profile under `%APPDATA%` to reset preferences. Check the folder name before deleting anything. |

Protect your Windows account, use disk encryption where appropriate and use a trusted private network. Allow receiver access only on private networks. Local connections and files are not all encrypted by MirrorLink. Other software with access to the PC, including backup or folder-sync services such as OneDrive, may copy files separately. Windows, app stores, device operating systems and browsers have their own privacy and diagnostic settings.

## External sites and privacy enquiries

Selecting **Privacy Policy** or **Support** in Stream settings opens GitHub in your default browser. These fixed links include no session or device data. GitHub receives normal web request information such as your IP address, browser details and any GitHub cookies. Its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) covers these visits and your GitHub account.

For privacy questions or requests to access, correct or delete information shared with the maintainers, use [GitHub Issues](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/issues). **Issues are public.** Post only a general question or request a private way to follow up. Never post personal details, captures, logs, codes or device identifiers. Posting requires a GitHub account. Your username and public posts may remain visible or be copied. You can edit your contributions on GitHub and contact GitHub about account data. Maintainers can respond to posts but cannot retrieve or erase local device data or backups for you.

We will update this page and its date when data practices change. See [Support](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md) for connection and removal help.
