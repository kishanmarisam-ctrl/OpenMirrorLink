$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($env:SIGNING_PUBLISHER)) {
    throw 'Set SIGNING_PUBLISHER to the verified publisher common name.'
}

foreach ($file in @(
    'out/win-unpacked/MirrorLink.exe',
    'out/MirrorLink-Setup.exe',
    'out/MirrorLink-Portable.exe'
)) {
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode') {
        throw "Missing or invalid Authenticode signature on $file ($($signature.Status))"
    }
    if (!$signature.TimeStamperCertificate) {
        throw "Missing trusted timestamp on $file"
    }
    $publisher = $signature.SignerCertificate.GetNameInfo(
        [System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false
    )
    if ($publisher -cne $env:SIGNING_PUBLISHER.Trim()) {
        throw "Unexpected publisher on $file ($publisher)"
    }
    Write-Host "Verified $file signed by $publisher"
}
