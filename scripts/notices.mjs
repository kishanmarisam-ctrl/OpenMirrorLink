import { cpSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const target = "vendor/notices";
cpSync("build/licenses", target, { recursive: true });
cpSync("THIRD_PARTY.md", target + "/THIRD_PARTY.md");
let notices = "";
for (const [dir, info] of Object.entries(
  JSON.parse(readFileSync("package-lock.json", "utf8")).packages,
)) {
  if (!dir || info.dev || info.devOptional) continue;
  const file = readdirSync(dir).find((s) => /^license(\.|$)/i.test(s));
  notices +=
    dir.split("node_modules/").at(-1) +
    " " +
    info.version +
    " " +
    info.license +
    "\n";
  if (file) notices += readFileSync(join(dir, file), "utf8") + "\n\n";
}
writeFileSync(target + "/JavaScript.txt", notices);
const dotnet = join(
  process.env.NUGET_PACKAGES ||
    join(process.env.DOTNET_CLI_HOME || homedir(), ".nuget", "packages"),
  "microsoft.netcore.app.runtime.win-x64",
);
const latest = readdirSync(dotnet)
  .filter((s) => s.startsWith("8.0."))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  .at(-1);
for (const f of ["LICENSE.TXT", "THIRD-PARTY-NOTICES.TXT"])
  cpSync(join(dotnet, latest, f), target + "/dotnet-" + f);
