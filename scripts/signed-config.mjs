// Keep credentials out of the builder configuration. The release runner signs
// through its Azure CLI session, authenticated with GitHub OIDC.
function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw Error("Missing signing setting: " + name);
  return value;
}

export default function signedConfig() {
  const endpoint = required("SIGNING_ENDPOINT");
  if (!/^https:\/\/[a-z0-9-]+\.codesigning\.azure\.net\/?$/i.test(endpoint))
    throw Error("Expected the regional Microsoft Artifact Signing endpoint");
  return {
    extends: "./electron-builder.yml",
    forceCodeSigning: true,
    win: {
      azureSignOptions: {
        endpoint,
        codeSigningAccountName: required("SIGNING_ACCOUNT"),
        certificateProfileName: required("SIGNING_PROFILE"),
        publisherName: required("SIGNING_PUBLISHER"),
        fileDigest: "SHA256",
        timestampDigest: "SHA256",
        timestampRfc3161: "http://timestamp.acs.microsoft.com",
      },
    },
  };
}
