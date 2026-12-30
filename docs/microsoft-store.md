# Microsoft Store publishing guide

Use the reserved Store name **Open Phone View - Mirror & Control**. The installed Windows app, Start menu entry and AirPlay receiver use **MirrorLink**. The source project is **OpenMirrorLink**. Keep the installed name clear in the listing and certification notes. Microsoft recommends consistent names. Any change to the project or installed name needs the owner's approval.

## Partner Center fields

| Field | Value |
| --- | --- |
| Product name | Open Phone View - Mirror & Control |
| Recommended category | Utilities + tools |
| Website URL | https://github.com/kishanmarisam-ctrl/OpenMirrorLink |
| Privacy policy URL | https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/PRIVACY.md |
| Support contact URL | https://github.com/kishanmarisam-ctrl/OpenMirrorLink/blob/main/SUPPORT.md |
| Accesses, collects or transmits personal information | **Yes**. Mirrored screens, typed input, device identifiers, connection details and saved captures can contain personal information. |
| Product and platform | Windows desktop app, EXE, PC, x64, English. Target Windows 11 x64. |

Use the public URLs above in [Properties and support info](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/support-info). Check all three while signed out. Retain the public files on `main`, keep Issues enabled and review the policy whenever data handling changes. Enter any required business or regulatory contact information directly in Partner Center. Keep personal details out of this repository.

## English listing draft

> Requires a Windows 11 x64 PC and a compatible Android phone or AirPlay device. Android Screen Cast requires Miracast support and compatible Windows wireless display drivers. Android remote control requires debugging. USB drivers or Windows media features may be required. Wireless connections need a trusted local network.
>
> Open Phone View - Mirror & Control installs as MirrorLink. View multiple Android screens and one AirPlay screen side by side. Screen Cast is view only. Use your mouse and keyboard with authorized Android debugging connections. Save screenshots or silent recordings on your PC. Creator mode lets you monitor a shoot while recording on each phone.
>
> Mirroring works locally without an account or cloud relay. Only connect devices you have permission to use. Optional iOS mouse and keyboard control is experimental and requires AssistiveTouch and compatible Bluetooth hardware or a dedicated ESP32 bridge. Direct iOS touch control, protected content and audio capture are unsupported.

**Listing images** include a [square logo](store/logo.png) exported from the project icon and four 1920 × 1080 screenshots of the built interface. The [workspace](store/workspace.png), [Screen Cast](store/screen-cast.png), [AirPlay setup](store/airplay.png) and [Stream settings](store/settings.png) were captured in Chromium with an empty simulated device list. They show no physical phone sessions. Compare them with the final Windows build and replace any outdated views. Supply at least one accurate PC screenshot and a square logo. Review [Microsoft's image requirements](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/screenshots-and-images).

## Before submitting an EXE

**Do not submit unsigned GitHub builds.** Version 1.0.0 also predates Screen Cast and the in-app policy and support links. A new signed build and publication require separate approval. Leave existing release assets intact.

1. In the verified developer account, check the reservation and publisher identity. Set availability, markets and pricing, complete the age ratings questionnaire and review licensing, third-party notices and source availability. Complete applicable [product declarations](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/product-declarations). Disclose any dependency on non-Microsoft drivers or services in certification notes and check eligibility under policy 10.2.4. Bluetooth is optional. Avoid untested accessibility or hardware claims.
2. Recheck the [Store policies](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies), especially 10.2.9 and 10.5. Review consent, transport and storage security on the actual build, including sensitive screen content, local debugging and unencrypted capture files. Keep the privacy policy accurate for every market.
3. Build from a tested commit including these changes. For the Win32 EXE route, digitally sign and timestamp the standalone offline installer and verify signatures on **all** embedded portable executable files, including helpers, DLLs, native modules and the uninstaller. Check the certificate chains to a CA in the Microsoft Trusted Root Program. Use a protected signing service or key store. Never commit signing material. A passing unsigned CI build does not meet this requirement.
4. On a clean Windows 11 x64 VM, verify the final installer and extracted files with SignTool. Test the NSIS silent switch `/S` with `Start-Process .\MirrorLink-Setup.exe -ArgumentList '/S' -Wait -PassThru`. Confirm no installer UI except possible UAC, correct exit codes, launch, upgrade and clean uninstall. Validate both Settings links, local capture, phone permissions and reconnect with real devices. Record the results and limitations.
5. After approval, use a new, immutable, version-specific public HTTPS download URL for that signed **Setup** EXE. Keep the file available without login or an expiring link. Verify the downloaded hash and signature. Avoid portable builds, release pages and moving latest links. In [Packages](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/upload-app-packages) enter the URL, architecture, language, tested silent switch and installer return-code handling. Submit a new URL with each update.
6. Use the [submission checklist](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/create-app-submission) and [listing guidance](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/add-and-edit-store-listing-info). Preview the listing and verify that the screenshots and feature claims match the tested package. Check publishing controls and obtain approval before submitting for certification or releasing publicly.

## Suggested certification notes

> Launch MirrorLink from Start. No app account is needed. Open Stream settings to check the privacy policy and support links in the default browser. To test Screen Cast on Miracast hardware, select Start Screen Cast in MirrorLink and choose the PC from the phone’s Smart View or Screen mirroring menu. Approve the sender in the panel. Verify rotation, Fit, Fill and fullscreen. Stop casting on the phone. For Android control, enable USB debugging, connect by data cable, approve the PC and select the phone. A manufacturer USB driver may be needed. Test a tap, Back and a screenshot. For iOS, allow UxPlay on the private network, start the AirPlay receiver and select MirrorLink in Screen Mirroring. Enter the PIN shown on the PC. Discovery uses mDNS. Bluetooth is optional and separate. Creator mode disables input. Captures save under Pictures or Videos in MirrorLink. Disconnect panels and revoke device authorizations after testing. Uninstall from Windows Settings.
