import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await Promise.all(
  ["main", "preload"].map((name) =>
    build({
      entryPoints: ["src/main/" + name + ".ts"],
      outfile: "dist/" + name + ".cjs",
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["electron", "serialport"],
    }),
  ),
);
await build({
  entryPoints: ["src/ui/app.tsx"],
  outfile: "dist/app.js",
  bundle: true,
  minify: true,
  target: "chrome140",
  define: { "process.env.NODE_ENV": '"production"' },
});
await copyFile("src/ui/index.html", "dist/index.html");
