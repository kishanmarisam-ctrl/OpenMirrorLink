import { diagnostic } from "./receiver";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { SerialPort } from "serialport";
import type { Input, Calibration, Point, Bridge } from "../shared/model";

const named: Record<string, number> = {
  Enter: 40,
  Escape: 41,
  Backspace: 42,
  Tab: 43,
  Delete: 76,
  ArrowRight: 79,
  ArrowLeft: 80,
  ArrowDown: 81,
  ArrowUp: 82,
};
export function usage(key: string) {
  if (Object.hasOwn(named, key)) return [named[key], 0];
  const plain =
    "abcdefghijklmnopqrstuvwxyz1234567890    " + " " + "-=[]\\#;'\u0060,./";
  const shift = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!@#$%^&*()     _+{}|~:"~<>?';
  if (key === " ") return [44, 0];
  if (key === "~") return [53, 2];
  const code = plain.indexOf(key),
    upper = shift.indexOf(key);
  if (code >= 0 && key !== "#") return [code + 4, 0];
  if (upper >= 0) return [upper + 4, 2];
}
export class RelativeMouse {
  private pos?: Point;
  private held = false;
  constructor(
    private send: (line: string) => void,
    private scale: Calibration,
  ) {}
  private report(x = 0, y = 0, w = 0) {
    this.send(["M", x, y, w, +this.held].join(" "));
  }
  input(i: Input) {
    if (i.type === "release") {
      this.held = false;
      this.pos = undefined;
      this.report();
      return;
    }
    if (i.type === "key") {
      const k = usage(i.key);
      if (k) this.send("K " + k.join(" "));
      return;
    }
    if (!("x" in i)) return;
    // Home against both edges on every new gesture. Integrate rounded targets, not rounded deltas.
    if (!this.pos || (i.type === "down" && !this.held)) {
      for (
        let n = 0;
        n < Math.ceil(Math.max(this.scale.x, this.scale.y) / 110) + 2;
        n++
      )
        this.report(-127, -127);
      this.pos = { x: 0, y: 0 };
    }
    const x = Math.round(i.x * this.scale.x),
      y = Math.round(i.y * this.scale.y);
    let dx = x - this.pos.x,
      dy = y - this.pos.y;
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 100);
    for (let n = steps; n; n--) {
      const a = Math.round(dx / n),
        b = Math.round(dy / n);
      this.report(a, b);
      dx -= a;
      dy -= b;
    }
    this.pos = { x, y };
    if (i.type === "scroll")
      this.report(
        0,
        0,
        Math.sign(i.wheel!) * Math.max(1, Math.round(Math.abs(i.wheel!))),
      );
    if (i.type === "down" || i.type === "up") {
      this.held = i.type === "down";
      this.report();
    }
  }
}
export class Hid {
  ready = false;
  message = "AirPlay · video only";
  change = () => {};
  private stop?: () => void;
  private mouse?: RelativeMouse;
  constructor(private dir: string) {}
  async list(): Promise<Bridge[]> {
    const ports = await SerialPort.list().catch(() => []);
    return [
      { id: "native", label: "Windows Bluetooth (experimental)" },
      ...ports
        .filter(
          (p) =>
            /^COM\d{1,3}$/.test(p.path) &&
            /^(10c4|1a86|303a|0403)$/i.test(p.vendorId || ""),
        )
        .map((p) => ({ id: p.path, label: "ESP32 candidate · " + p.path })),
    ];
  }
  input(i: Input) {
    if (this.ready) this.mouse?.input(i);
  }
  disconnect() {
    this.input({ type: "release" });
    this.stop?.();
    this.stop = undefined;
    this.mouse = undefined;
    this.ready = false;
    this.message = "AirPlay · video only";
    this.change();
  }
  attach(id: string, scale: Calibration) {
    this.disconnect();
    if (!id) return;
    let active = true,
      buffer = "",
      last = Date.now(),
      identified = false;
    const native = id === "native";
    const proc = native
      ? spawn(join(this.dir, "hid", "MirrorLinkHid.exe"), [], {
          windowsHide: true,
        })
      : undefined;
    const port = native
      ? undefined
      : new SerialPort({ path: id, baudRate: 115200 });
    const reader = proc?.stdout ?? port!,
      writer = proc?.stdin ?? port!;
    proc?.stderr.resume();
    const fail = () => {
      if (active) {
        this.disconnect();
        this.message = native
          ? "Windows HID unavailable · try ESP32"
          : "Bridge offline · check firmware";
        this.change();
      }
    };
    proc
      ?.on("error", () => {
        diagnostic("Windows HID launch failed");
        fail();
      })
      .on("exit", (code) => {
        if (active) diagnostic("Windows HID exit " + code);
        fail();
      });
    reader.on("error", fail).on("close", fail);
    writer.on("error", fail);
    const send = (s: string) => {
      if (active && writer.writable) writer.write(s + "\n");
    };
    const keep = setInterval(() => {
      if (Date.now() - last > 5500) fail();
      else send(identified ? "PING" : "ML?");
    }, 1000);
    this.stop = () => {
      active = false;
      clearInterval(keep);
      if (port?.isOpen) port.close();
      proc?.stdin.end();
      if (proc && proc.exitCode === null) {
        const force = setTimeout(() => proc.kill(), 1200);
        proc.once("exit", () => clearTimeout(force));
      }
    };
    this.mouse = new RelativeMouse(send, scale);
    this.message = "Checking Bluetooth HID…";
    this.change();
    port?.on("open", () => {
      if (!active) port.close();
    });
    reader.on("data", (chunk: Buffer) => {
      if (!active) return;
      buffer += chunk.toString();
      if (buffer.length > 2048) {
        buffer = "";
        return;
      }
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const l of lines) {
        const line = l.trim();
        if (!/^MLHID1 (READY|WAIT)$/.test(line)) continue;
        last = Date.now();
        identified = true;
        const ready = line.endsWith("READY");
        if (this.ready && !ready) {
          this.disconnect();
          return;
        }
        this.ready = ready;
        this.message = ready
          ? "Bluetooth HID · relative pointer"
          : "Pair " +
            (native ? "this PC" : "MirrorLink HID") +
            " on your iPhone";
        this.change();
      }
    });
  }
}
