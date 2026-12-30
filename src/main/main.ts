import {
  app,
  BrowserWindow,
  ipcMain,
  session,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Android } from "./android";
import { castAction, CastPermission, receiver } from "./cast";
import { Hid } from "./hid";
import { airplay } from "./airplay";
import { Sessions } from "./sessions";
import { presets, type Quality, type Calibration } from "../shared/model";
import { resourceUrl } from "../shared/resources";
const dir = join(
  app.isPackaged ? process.resourcesPath : app.getAppPath(),
  "vendor",
);
const android = new Android(join(dir, "android")),
  hid = new Hid(dir);
const page = join(__dirname, "index.html");
const smoke = process.argv.includes("--smoke");
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(async () => {
      const win = new BrowserWindow({
        width: 1280,
        height: 840,
        minWidth: 780,
        minHeight: 530,
        backgroundColor: "#0e1015",
        autoHideMenuBar: true,
        show: !smoke,
        webPreferences: {
          preload: join(__dirname, "preload.cjs"),
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webviewTag: false,
        },
      });
      const wc = win.webContents;
      app.on("second-instance", () => {
        if (win.isMinimized()) win.restore();
        win.focus();
      });
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      wc.on("will-navigate", (e) => e.preventDefault());
      const cast = new CastPermission();
      const trusted = () =>
        !wc.isDestroyed() &&
        win.isFocused() &&
        wc.mainFrame.url === pathToFileURL(page).href;
      session.defaultSession.setPermissionRequestHandler(
        (sender, permission, cb, details) =>
          cb(
            permission === "display-capture" &&
              sender === wc &&
              trusted() &&
              details.isMainFrame &&
              "mediaTypes" in details &&
              cast.approve(details.mediaTypes),
          ),
      );
      session.defaultSession.setDisplayMediaRequestHandler((request, cb) => {
        const source = cast.take(
          request.userGesture,
          request.videoRequested,
          request.audioRequested,
        );
        cb(trusted() && request.frame === wc.mainFrame ? source : null);
      });
      session.defaultSession.setPermissionCheckHandler(() => false);
      const valid = (e: IpcMainEvent | IpcMainInvokeEvent) =>
        e.sender === wc &&
        e.senderFrame === wc.mainFrame &&
        e.senderFrame.url === pathToFileURL(page).href;
      const send = (name: string, arg: unknown) => {
        if (!wc.isDestroyed()) wc.send(name, arg);
      };
      let bridgeRequest = 0;
      const sessions = new Sessions(
        (id, q, sink) =>
          id === "ios" ? airplay(dir, q, sink, hid) : android.open(id, q, sink),
        (s) => send("status", s),
        (f) => send("frame", f),
      );
      let castRequest = 0;
      const cancelCastRequest = () => {
        castRequest++;
        cast.clear();
      };
      const cleanup = () => {
        cancelCastRequest();
        sessions.close();
        hid.disconnect();
        bridgeRequest++;
      };
      win.on("blur", () => {
        cancelCastRequest();
        sessions.release();
      });
      wc.on("did-start-loading", cleanup);
      wc.on("render-process-gone", cleanup);
      win.on("closed", () => {
        cleanup();
        app.quit();
      });
      const handle = <T extends unknown[]>(
        name: string,
        fn: (...args: T) => unknown,
      ) =>
        ipcMain.handle(name, (e, ...args) => {
          if (!valid(e)) throw Error("Unknown sender");
          return fn(...(args as T));
        });
      handle("open-resource", (id: unknown) =>
        shell.openExternal(resourceUrl(id)),
      );
      handle("cast", async (action: unknown) => {
        cancelCastRequest();
        const request = castRequest;
        const command = castAction(action);
        if (
          command === "ms-settings:project" ||
          command === "ms-settings:optionalfeatures"
        )
          return shell.openExternal(command);
        const hwnd = await receiver(dir, command);
        if (command === "cast-window" && request === castRequest && trusted())
          cast.prepare(hwnd);
      });
      handle("list", () => android.list());
      handle("connect", (addr: string, code?: string) =>
        android.wifi(addr, code),
      );
      handle("start", async (id: string, q: Quality) => {
        if (typeof q !== "string" || !Object.hasOwn(presets, q))
          throw Error("Invalid quality");
        if (id === "ios") {
          if (
            !existsSync(join(dir, "airplay", "uxplay.exe")) &&
            !existsSync("C:\\msys64\\ucrt64\\bin\\uxplay.exe")
          )
            throw Error("UxPlay receiver is missing");
          return sessions.start(id, q);
        }
        return sessions.start(id, q, async () =>
          (await android.list()).some(
            (d) => d.id === id && d.state === "device",
          ),
        );
      });
      handle("stop", (id: string) => {
        sessions.stop(id);
      });
      handle("bridges", () => hid.list());
      handle("bridge", async (id: string, s: Calibration) => {
        const request = ++bridgeRequest;
        if (!id) {
          hid.disconnect();
          return;
        }
        const generation = sessions.inputGeneration("ios");
        if (
          generation === undefined ||
          ![s.x, s.y].every(
            (n) => Number.isInteger(n) && n >= 100 && n <= 3000,
          ) ||
          !(await hid.list()).some((d) => d.id === id) ||
          request !== bridgeRequest ||
          sessions.inputGeneration("ios") !== generation
        )
          throw Error("Start mirroring and check Bluetooth settings first");
        hid.attach(id, s);
      });
      ipcMain.on("select", (e, id) => {
        if (valid(e)) sessions.select(id);
      });
      ipcMain.on("input", (e, id, g, i) => {
        if (valid(e) && win.isFocused()) sessions.input(id, g, i);
      });
      handle("save", async (ext: string, data: Uint8Array) => {
        if (
          !(data instanceof Uint8Array) ||
          !data.length ||
          data.length > 300 * 1024 ** 2 ||
          !(ext === "png" || ext === "webm")
        )
          throw Error("Invalid capture");
        const dest = join(
          app.getPath(ext === "png" ? "pictures" : "videos"),
          "MirrorLink",
        );
        await mkdir(dest, { recursive: true });
        const file = join(
          dest,
          new Date().toISOString().replace(/[:.]/g, "-") +
            "-" +
            randomUUID().slice(0, 6) +
            "." +
            ext,
        );
        await writeFile(file, data, { flag: "wx" });
        return file;
      });
      if (smoke) setTimeout(() => app.exit(2), 20000);
      await win.loadFile(page);
      if (smoke) {
        const ok = await wc.executeJavaScript(
          `(async()=>!!document.querySelector('main')&&!!window.mirror&&(await VideoDecoder.isConfigSupported({codec:'avc1.42E01F'})).supported)()`,
        );
        app.exit(ok ? 0 : 1);
      }
    })
    .catch(() => app.exit(1));
