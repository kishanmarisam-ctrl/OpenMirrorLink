import { createSocket } from "node:dgram";
import { spawn, type ChildProcess } from "node:child_process";
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { presets, type Quality } from "../shared/model";
import type { Sink, Transport } from "./sessions";
import type { Hid } from "./hid";

const prefix = Buffer.from([0, 0, 0, 1]);
// RFC 6184, packetization mode 1. Drop damaged access units until the next IDR.
export class H264Rtp {
  private seq = -1;
  private stamp = -1;
  private ssrc = -1;
  private nals: Buffer[] = [];
  private size = 0;
  private fragment = false;
  private needKey = true;
  private key = false;
  private picture = false;
  private params = new Map<number, Buffer>();
  constructor(private emit: (data: Buffer, key: boolean) => void) {}
  private clear(lost = false) {
    this.nals = [];
    this.fragment = false;
    this.size = 0;
    this.picture = this.key = false;
    if (lost) this.needKey = true;
  }
  private nal(b: Buffer) {
    const type = b[0] & 31;
    if (!type || type > 23) return false;
    if (type === 7 || type === 8) this.params.set(type, Buffer.from(b));
    else {
      this.nals.push(prefix, b);
      if (type === 5) this.key = true;
      if (type <= 5) this.picture = true;
    }
    return true;
  }
  feed(packet: Buffer) {
    if (packet.length < 13 || packet[0] >> 6 !== 2 || (packet[1] & 127) !== 96)
      return;
    const seq = packet.readUInt16BE(2),
      stamp = packet.readUInt32BE(4),
      ssrc = packet.readUInt32BE(8);
    if (this.ssrc !== ssrc) {
      this.params.clear();
      this.ssrc = ssrc;
      this.clear(true);
    }
    if (
      ((this.seq + 1) & 65535) !== seq ||
      (this.stamp !== stamp && this.nals.length)
    )
      this.clear(true);
    this.seq = seq;
    this.stamp = stamp;
    let pos = 12 + 4 * (packet[0] & 15);
    if (packet[0] & 16) {
      if (pos + 4 > packet.length) return this.clear(true);
      pos += 4 + packet.readUInt16BE(pos + 2) * 4;
    }
    const end = packet.length - (packet[0] & 32 ? packet.at(-1)! : 0);
    if (pos >= end || (this.size += packet.length) > 12000000)
      return this.clear(true);
    const b = packet.subarray(pos, end),
      type = b[0] & 31;
    if (type === 28) {
      if (b.length < 3) return this.clear(true);
      if (b[1] & 128) {
        if (
          this.fragment ||
          !this.nal(Buffer.from([(b[0] & 224) | (b[1] & 31)]))
        )
          return this.clear(true);
        this.fragment = true;
      }
      if (!this.fragment) return this.clear(true);
      this.nals.push(b.subarray(2));
      this.fragment = !(b[1] & 64);
    } else if (type === 24) {
      for (let i = 1; i < b.length;) {
        if (i + 2 > b.length) return this.clear(true);
        const len = b.readUInt16BE(i);
        i += 2;
        if (!len || i + len > b.length || !this.nal(b.subarray(i, i + len)))
          return this.clear(true);
        i += len;
      }
    } else if (this.fragment || !this.nal(b)) return this.clear(true);
    if (packet[1] & 128) {
      if (this.fragment) return this.clear(true);
      if (this.picture && (this.key || !this.needKey)) {
        if (this.key) {
          if (!this.params.has(7) || !this.params.has(8))
            return this.clear(true);
          this.nals.unshift(
            prefix,
            this.params.get(7)!,
            prefix,
            this.params.get(8)!,
          );
        }
        this.needKey = false;
        this.emit(Buffer.concat(this.nals), this.key);
      }
      this.clear();
    }
  }
}
export function airplay(
  dir: string,
  q: Quality,
  sink: Sink,
  hid: Hid,
): Transport {
  const udp = createSocket("udp4");
  let proc: ChildProcess | undefined,
    closed = false,
    live = false,
    watch: NodeJS.Timeout | undefined;
  const pin = String(randomInt(1000, 10000));
  const update = () => {
    if (closed) return;
    if (!live)
      sink.status(
        "Disconnected",
        "On iPhone, open Screen Mirroring and choose MirrorLink",
        pin,
      );
    else sink.status(hid.ready ? "Pointer Control" : "Mirroring", hid.message);
  };
  const offline = () => {
    if (live && !closed) {
      live = false;
      hid.disconnect();
      sink.reset();
      update();
    }
  };
  const stream = new H264Rtp((data, key) => {
    if (closed || (!key && !live)) return;
    if (!live) {
      live = true;
      update();
    }
    clearTimeout(watch);
    watch = setTimeout(offline, 30000);
    sink.frame(data, key);
  });
  const fail = () => {
    if (!closed) sink.restart("AirPlay stopped. Check UxPlay and GStreamer");
  };
  udp.on("error", fail);
  udp.on("message", (data) => stream.feed(data));
  udp.bind(0, "127.0.0.1", () => {
    if (closed) return;
    udp.setRecvBufferSize(4 * 1024 * 1024);
    const [size, fps] = presets[q];
    const bundled = join(dir, "airplay", "uxplay.exe");
    const exe = existsSync(bundled)
      ? bundled
      : "C:\\msys64\\ucrt64\\bin\\uxplay.exe";
    const rtp =
      "pt=96 config-interval=-1 ! udpsink host=127.0.0.1 port=" +
      udp.address().port +
      " sync=false async=false";
    const env = { ...process.env };
    if (exe === bundled) {
      env.GST_PLUGIN_SYSTEM_PATH_1_0 = join(dirname(exe), "plugins");
      env.GST_REGISTRY_FORK = "no";
    }
    proc = spawn(
      exe,
      [
        "-rc",
        join(dir, "empty.rc"),
        "-n",
        "MirrorLink",
        "-nh",
        "-pin",
        pin,
        "-as",
        "0",
        "-fps",
        String(fps),
        "-s",
        size + "x" + Math.round((size * 9) / 16),
        "-vrtp",
        rtp,
      ],
      { windowsHide: true, cwd: dirname(exe), env },
    );
    proc.on("error", fail).on("exit", fail);
    proc.stderr?.resume();
    proc.stdout?.on("data", (b) => {
      if (
        /lost connection|on_video_stop|ML_DISCONNECT|Stopping RAOP/.test(
          b.toString(),
        )
      )
        offline();
    });
    hid.change = update;
    update();
  });
  return {
    input: (i) => {
      if (live) hid.input(i);
    },
    close: () => {
      closed = true;
      clearTimeout(watch);
      hid.change = () => {};
      hid.disconnect();
      proc?.kill();
      udp.close();
    },
  };
}
