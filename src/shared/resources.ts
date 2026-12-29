const repository = "https://github.com/kishanmarisam-ctrl/OpenMirrorLink";
export const resources = {
  privacy: {
    label: "Privacy Policy",
    url: `${repository}/blob/main/PRIVACY.md`,
  },
  support: { label: "Support", url: `${repository}/blob/main/SUPPORT.md` },
} as const;
export type Resource = keyof typeof resources;

// IPC arguments are untrusted. Only the main process chooses the browser URL.
export function resourceUrl(id: unknown) {
  if (id !== "privacy" && id !== "support") throw Error("Unknown resource");
  return resources[id].url;
}
