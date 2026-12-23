# Checking a MirrorLink download on Windows

Microsoft Defender SmartScreen may warn about an unrecognized download. Cancel the launch while checking it. Keep SmartScreen enabled. A warning alone cannot establish whether the program is safe.

In PowerShell, open the folder containing the file and run these read-only commands. Substitute the actual filename if the browser added a number or you chose the portable version.

```powershell
$file = '.\MirrorLink-Setup.exe'
Get-FileHash -Algorithm SHA256 -LiteralPath $file
Get-AuthenticodeSignature -LiteralPath $file |
  Format-List Status,StatusMessage,SignerCertificate,TimeStamperCertificate
```

Compare the entire hash with the checksum file from the same [official release](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases). If it differs, discard the file. A matching checksum confirms that the bytes match that release. It cannot authenticate the publisher.

The [1.0.0 downloads](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/releases/tag/v1.0.0) are unsigned. Windows should report `NotSigned`. If you need a verified publisher, wait for a signed release. On a signed release, check for `Valid` and compare the signer with the publisher in the release notes. A valid signature can still trigger [SmartScreen reputation checks](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation).

## Release configuration

The Windows workflow uses Electron Builder and Microsoft Artifact Signing for both the installer and the portable EXE. Release tags require a verified publisher. Local and pull request test builds do not authenticate to Azure.

1. Set up a [Microsoft Artifact Signing account](https://learn.microsoft.com/azure/artifact-signing/overview) with a **Public Trust** certificate profile and complete publisher verification. Check regional eligibility and pricing first.
2. Create a dedicated Microsoft Entra application. Grant it only [Artifact Signing Certificate Profile Signer](https://learn.microsoft.com/azure/trusted-signing/tutorial-assign-roles) on that profile. Protect release tags in GitHub so only trusted maintainers can create them.
3. Configure [GitHub OIDC federation](https://learn.microsoft.com/azure/developer/github/connect-from-azure-openid-connect) for the exact upcoming tag. For example, with the default GitHub subject format, use issuer `https://token.actions.githubusercontent.com`, audience `api://AzureADTokenExchange`, and subject `repo:kishanmarisam-ctrl/OpenMirrorLink:ref:refs/tags/v1.0.1`. Match the actual subject for your repository. Do not trust pull request subjects. Update the tag binding for each release.
4. Define these [GitHub Actions variables](https://github.com/kishanmarisam-ctrl/OpenMirrorLink/settings/variables/actions). No private key, PFX or client password goes in GitHub or the source tree.

| Variable | Value |
| --- | --- |
| `AZURE_CLIENT_ID` | Entra application client ID |
| `AZURE_TENANT_ID` | Directory tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Subscription containing the signing account |
| `SIGNING_ENDPOINT` | Regional account endpoint, e.g. `https://eus.codesigning.azure.net` |
| `SIGNING_ACCOUNT` | Artifact Signing account name |
| `SIGNING_PROFILE` | Public Trust certificate profile name |
| `SIGNING_PUBLISHER` | Exact common name on the signing certificate |

5. Update the package and lockfile version, download links and release notes. Include the verified publisher name. Push the reviewed commit to main and tag that commit with the matching new version. Keep earlier releases intact.

The workflow requests SHA-256 signatures and timestamps during packaging. It verifies the publisher, Windows trust status and timestamp of the app, installer and portable EXE before calculating checksums. Missing credentials, unexpected publishers and invalid signatures stop the release. The NSIS archive check accounts for certificate alignment and checks the archive independently of Windows signature validation.
