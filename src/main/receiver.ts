import { spawn } from "node:child_process";
import type { Sink } from "./sessions";

// The child writes a big-endian length followed by a complete access unit.
// A zero-length record is an ordered boundary between AirPlay senders.
export class Frames {
  private header = Buffer.alloc(4);
  private data?: Buffer;
  private used = 0;
  constructor(private emit: (bytes: Buffer) => void) {}
  feed(input: Buffer) {
    let offset = 0;
    while (offset < input.length) {
      const target = this.data ?? this.header;
      const n = Math.min(target.length - this.used, input.length - offset);
      input.copy(target, this.used, offset, offset + n);
      this.used += n;
      offset += n;
      if (this.used !== target.length) continue;
      this.used = 0;
      if (this.data) {
        this.data = undefined;
        this.emit(target);
      } else {
        const length = this.header.readUInt32BE();
        if (length > 16000000) throw Error("Oversized access unit");
        if (!length) this.emit(Buffer.alloc(0));
        else this.data = Buffer.allocUnsafe(length);
      }
    }
  }
}

// Only fixed messages and numeric status codes enter this memory-only log.
// Native output may contain phone names, IP addresses and pairing secrets.
const entries: string[] = [];
export function diagnostic(text: string) {
  entries.push(new Date().toISOString().slice(11, 19) + " " + text);
  if (entries.length > 24) entries.shift();
}
export const diagnostics = () => entries.slice();

export function receiver(
  name: string,
  executable: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  sink: Sink,
  onLine: (line: string, ready: () => void) => string | void,
  onFrame: (data: Buffer) => void,
  describe: (code: number | null) => string,
) {
  const child = spawn(executable, args, {
    env: { ...process.env, ...env },
    windowsHide: true,
    stdio: "pipe",
  });
  let closed = false,
    problem = "",
    tail = "";
  diagnostic(name + " starting");
  const timer = setTimeout(
    () => fail("No startup response. Check network and installation."),
    18000,
  );
  const ready = () => {
    clearTimeout(timer);
    diagnostic(name + " listening");
  };
  function fail(detail: string) {
    if (closed) return;
    diagnostic(name + " " + detail);
    sink.restart(name + ": " + detail, true);
  }
  function line(value: string) {
    if (closed) return;
    const reason = onLine(value.trim(), ready);
    if (reason) {
      problem = reason;
      diagnostic(name + " " + reason);
    }
  }
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    const lines = (tail + chunk).split("\n");
    tail = lines.pop()!.slice(-2048);
    for (const value of lines) line(value);
  });
  const frames = new Frames(onFrame);
  child.stdout.on("data", (b: Buffer) => {
    if (closed) return;
    try {
      frames.feed(b);
    } catch {
      fail("Invalid video from receiver. Retry.");
    }
  });
  child.on("error", () =>
    fail("Could not start the bundled helper. Check installation."),
  );
  for (const pipe of [child.stdin, child.stdout, child.stderr])
    pipe.on("error", () => fail("Receiver pipe closed unexpectedly."));
  child.once("close", (code, signal) => {
    if (closed) return;
    if (tail) line(tail);
    const exit =
      code === null
        ? signal || "unknown"
        : code > 65535 || code < 0
          ? "0x" + (code >>> 0).toString(16)
          : String(code);
    fail((problem || describe(code)) + " (exit " + exit + ")");
  });
  return {
    write(text: string) {
      if (!closed && child.stdin.writable) child.stdin.write(text + "\n");
    },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      child.stdin.end();
      if (child.exitCode === null && !child.signalCode) {
        if (name === "AirPlay") child.kill();
        else {
          const force = setTimeout(() => child.kill(), 1200);
          child.once("close", () => clearTimeout(force));
        }
      }
    },
  };
}
