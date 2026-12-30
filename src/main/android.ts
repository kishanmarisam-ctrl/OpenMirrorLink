import { spawn, execFile, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { join } from "node:path";
import { isIPv4, createConnection, type Socket } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { type Device, presets, type Quality } from "../shared/model";
import type { Sink, Transport } from "./sessions";
import { AndroidControl, ScrcpyStream } from "./protocol";
export function devices(output: string): Device[] {
  return output.split(/\r?\n/).flatMap((line) => {
    const m = /^([\w.:-]{1,180})\s+(device|unauthorized|offline)\b/.exec(line);
    if (!m || m[1].startsWith("-")) return [];
    return [
      {
        id: m[1],
        name:
          line.match(/\bmodel:(\S+)/)?.[1].replaceAll("_", " ") || "Android",
        state: m[2],
      },
    ];
  });
}
export function localAddress(addr: string) {
  const [ip, port, ...rest] = addr.split(":");
  return (
    !rest.length &&
    isIPv4(ip) &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) &&
    /^\d{1,5}$/.test(port) &&
    +port > 0 &&
    +port <= 65535
  );
}
export class Android {
  private adb: string;
  constructor(private dir: string) {
    this.adb = join(dir, "adb.exe");
  }
  private call(args: string[], stdin?: string) {
    return new Promise<string>((resolve, reject) => {
      const p = execFile(
        this.adb,
        args,
        { windowsHide: true, timeout: 12000 },
        (err, result) =>
          err
            ? reject(
                Error(
                  "ADB failed. Check the USB driver, authorization and network.",
                ),
              )
            : resolve(result.trim()),
      );
      p?.stdin?.on("error", () => {});
      p?.stdin?.end(stdin);
    });
  }
  async list() {
    return devices(await this.call(["devices", "-l"]));
  }
  async wifi(addr: string, code?: string) {
    if (typeof addr !== "string" || !localAddress(addr))
      throw Error("Use a private IPv4 address and port");
    if (code !== undefined) {
      if (typeof code !== "string" || !/^\d{6}$/.test(code))
        throw Error("Enter six digits");
      if (
        !/successfully paired/i.test(
          await this.call(["pair", addr], code + "\n"),
        )
      )
        throw Error("Pairing failed");
      return "Paired. Now use the debugging port.";
    }
    if (!/^(already )?connected to/i.test(await this.call(["connect", addr])))
      throw Error("Could not connect. Check the debugging port.");
    return "Connected";
  }
  open(id: string, q: Quality, sink: Sink): Transport {
    const monitor = q === "creator";
    let stopped = false,
      port = 0,
      child: ChildProcess | undefined,
      video: Socket | undefined,
      control: Socket | undefined;
    const serial = ["-s", id],
      scid = randomInt(1, 0x7fffffff).toString(16).padStart(8, "0");
    const remote = "/data/local/tmp/mirrorlink-" + scid + ".jar";
    const remove = () => {
      if (port) {
        void this.call([...serial, "forward", "--remove", "tcp:" + port]).catch(
          () => {},
        );
        port = 0;
      }
    };
    const keys = new AndroidControl((data) => {
      if (control?.writable) control.write(data);
    });
    const timeout = setTimeout(
      () => sink.restart("No video from scrcpy"),
      25000,
    );
    const parser = new ScrcpyStream(
      (w, h) => {
        keys.resize(w, h);
        sink.reset();
        sink.status("Disconnected", "Waiting for video");
      },
      (data, key) => {
        if (key) {
          clearTimeout(timeout);
          sink.status(
            monitor ? "Mirroring" : "Direct Control",
            "scrcpy · H.264",
          );
        }
        sink.frame(data, key);
      },
    );
    async function handshake(port: number) {
      for (let tries = 0; tries < 60 && !stopped; tries++) {
        const sock = (video = createConnection(port, "127.0.0.1"));
        const ready = await new Promise<boolean>((resolve) => {
          sock.setTimeout(1500, () => sock.destroy());
          sock.on("error", () => sock.destroy());
          sock.once("close", () => resolve(false));
          sock.once("data", (data) => {
            sock.pause();
            sock.setTimeout(0);
            if (data.length > 1) sock.unshift(data.subarray(1));
            resolve(data[0] === 0);
          });
        });
        if (ready) return sock;
        sock.destroy();
        await wait(100);
      }
      throw Error("Handshake failed");
    }
    const start = async () => {
      if (
        localAddress(id) &&
        !(await this.list()).some((d) => d.id === id && d.state === "device")
      )
        await this.wifi(id);
      if (stopped) return;
      await this.call([
        ...serial,
        "push",
        join(this.dir, "scrcpy-server"),
        remote,
      ]);
      if (stopped) return;
      port = Number(
        await this.call([
          ...serial,
          "forward",
          "tcp:0",
          "localabstract:scrcpy_" + scid,
        ]),
      );
      if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw Error("Forward failed");
      if (stopped) {
        remove();
        return;
      }
      const [size, fps, rate] = presets[q];
      child = spawn(
        this.adb,
        [
          ...serial,
          "shell",
          "CLASSPATH=" + remote,
          "app_process",
          "/",
          "com.genymobile.scrcpy.Server",
          "5.2",
          "scid=" + scid,
          "audio=false",
          ...(monitor ? ["control=false", "video_source=display"] : []),
          "tunnel_forward=true",
          "send_device_meta=false",
          "clipboard_autosync=false",
          "max_size=" + size,
          "max_fps=" + fps,
          "video_bit_rate=" + rate,
        ],
        { windowsHide: true, stdio: "ignore" },
      );
      const fail = () => {
        if (!stopped) sink.restart("Android disconnected");
      };
      child.on("error", fail).on("exit", fail);
      const socket = await handshake(port);
      if (stopped) {
        socket.destroy();
        return;
      }
      if (!monitor) {
        control = createConnection(port, "127.0.0.1");
        control.setNoDelay(true).on("error", fail).on("close", fail).resume();
      }
      socket
        .on("close", fail)
        .on("data", (chunk) => {
          try {
            parser.feed(chunk);
          } catch {
            fail();
          }
        })
        .resume();
    };
    void start().catch(() => {
      if (!stopped) sink.restart("Check Android authorization and ADB");
    });
    return {
      input: (i) => keys.input(i),
      close: () => {
        stopped = true;
        clearTimeout(timeout);
        keys.input({ type: "release" });
        control?.end();
        control?.destroySoon();
        video?.destroy();
        child?.kill();
        remove();
      },
    };
  }
}
