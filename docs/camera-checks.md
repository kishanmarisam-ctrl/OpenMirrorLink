# Camera recording checks for Windows 11 x64

Use a private test scene and a trusted local network. Record the build commit, Windows version, device models, OS versions, Camera app versions, resolution, frame rate, HDR setting and connection types. Keep pairing codes, serial numbers and footage private.

| Pair | Baseline | Intended shoot settings |
| --- | --- | --- |
| Android USB + iPhone AirPlay | Untested | Untested |
| Android Wi-Fi + iPhone AirPlay | Untested | Untested |
| Android USB + Android USB | Untested | Untested |

For each pair, start with 1080p at 30 fps in SDR. Repeat with the actual lenses and camera settings planned for the shoot.

1. Enable Creator mode before connecting. Verify both previews update independently in portrait and landscape. Rotate one panel 90° and the other 270°. Switch Fit, Fill and fullscreen and check that the other preview and phone orientations stay unchanged. Save one source and one rotated preview and check their orientation during playback. Confirm Android navigation and Bluetooth pointer controls are absent.
2. Open both Camera apps, then start recording on the first phone and the second. Check both timers on the phones and move a different object in front of each lens. Verify both panels show movement, including after focus changes between panels. Mouse and keyboard actions on a preview must leave the phones untouched.
3. Record for at least a minute. Clap near the start and end. Check for black images, freezes, warning messages, thermal warnings and dropped connections. Stop one phone. Check the other is still recording and previewing.
4. Play both original files on the phones. Confirm the expected durations, visible movement and audible claps. Check resolution and frame rate in file details. Repeat with the opposite recording order.
5. In a separate test take, disconnect one panel during recording. Verify both Camera apps keep recording, the other preview stays live, and reconnecting restores the lost preview. Test an optional PC preview capture and close the window while saving. Verify that the WebM plays and that both originals still contain audio.

Mark a combination as passed only if both original files and both simultaneous previews work. Record failures separately for the camera app, display sharing, transport, and PC capture. A visible Camera toolbar over a black viewfinder counts as a failed preview.
