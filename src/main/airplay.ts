import { execFile } from "node:child_process";
import { randomInt } from "node:crypto";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { presets, type Quality } from "../shared/model";
import type { Sink, Transport } from "./sessions";
import type { Hid } from "./hid";
import { diagnostic, receiver } from "./receiver";

export function networks(interfaces = networkInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([name, info]) =>
      (info ?? [])
        .filter(
          (i) =>
            !i.internal &&
            i.family === "IPv4" &&
            !i.address.startsWith("169.254."),
        )
        .map((i) => ({ name, address: i.address })),
    )
    .sort((a, b) => rank(a.name) - rank(b.name));
}
function rank(name: string) {
  if (/virtual|vpn|wsl|hyper-v|vethernet|docker|tun\d|tailscale/i.test(name))
    return 2;
  return /wi-?fi|wlan|wireless/i.test(name) ? 0 : 1;
}

export function airplayError(line: string) {
  if (
    /ML_DISCOVERY_FAILED|dnssd_register.*failed|mDNSResponder.*failed/i.test(
      line,
    )
  )
    return "Discovery failed. Check the LAN adapter and allow multicast UDP 5353 on the private network.";
  if (
    /ML_LISTEN_FAILED|initialising socket|Error listening to|bind failed/i.test(
      line,
    )
  )
    return "Cannot listen on the network. Check the private firewall rule for uxplay.exe.";
  if (
    /authentication failed|Invalid pair-|failed to generate random pin/i.test(
      line,
    )
  )
    return "Pairing failed. Stop Screen Mirroring and try again with the displayed PIN.";
  if (/unable to load|missing dll|failed to load/i.test(line))
    return "Receiver libraries unavailable. Repair the installation.";
}

// UxPlay's video callback supplies Annex B with parameter sets on stream
// changes. Keep a copy so a decoder can restart on a later IDR as well.
export class AirPlayVideo {
  private sps?: Buffer;
  private pps?: Buffer;
  private waiting = true;
  constructor(private emit: (b: Buffer, key: boolean) => void) {}
  reset() {
    this.waiting = true;
    this.sps = this.pps = undefined;
  }
  feed(data: Buffer) {
    let idr = false,
      picture = false,
      config = false;
    const start = Buffer.from([0, 0, 1]);
    for (let pos = data.indexOf(start); pos >= 0;) {
      const next = data.indexOf(start, pos + 3);
      const type = data[pos + 3] & 31;
      if (type === 7 || type === 8) {
        const end =
          next < 0
            ? data.length
            : next > 0 && data[next - 1] === 0
              ? next - 1
              : next;
        if (end - pos > 65536) throw Error("Invalid parameter set");
        const value = Buffer.from(data.subarray(pos, end));
        if (type === 7) this.sps = value;
        else this.pps = value;
        config = true;
      }
      if (type === 5) idr = true;
      if (type === 1 || type === 5) picture = true;
      pos = next;
    }
    if (!picture || (!idr && this.waiting)) return;
    if (idr) {
      if (!this.sps || !this.pps) return;
      if (!config) data = Buffer.concat([this.sps, this.pps, data]);
      this.waiting = false;
    }
    this.emit(data, idr);
  }
}

export function airplay(
  dir: string,
  q: Quality,
  sink: Sink,
  hid: Hid,
  adapter?: string,
): Transport {
  const interfaces = networks();
  const network = adapter
    ? interfaces.find((n) => n.address === adapter)
    : interfaces[0];
  if (!network)
    throw Error(
      "No active AirPlay network. Choose a connected Wi-Fi or Ethernet adapter.",
    );
  const pin = String(randomInt(1000, 10000));
  const [size, fps] = presets[q];
  let live = false,
    ready = false,
    closed = false;
  let firewall = "";
  const update = () => {
    if (closed || !ready) return;
    if (live)
      sink.status(hid.ready ? "Pointer Control" : "Mirroring", hid.message);
    else
      sink.status(
        "Disconnected",
        "Control Center → Screen Mirroring → MirrorLink" + firewall,
        pin,
      );
  };
  const video = new AirPlayVideo((b, key) => {
    if (!ready || closed) return;
    if (!live) {
      live = true;
      diagnostic("AirPlay video started");
      update();
    }
    sink.frame(b, key);
  });
  const proc = receiver(
    "AirPlay",
    join(dir, "airplay", "uxplay.exe"),
    [
      "-n",
      "MirrorLink",
      "-nh",
      "-fps",
      String(fps),
      "-s",
      size + "x" + Math.round((size * 9) / 16),
      "-reset",
      "20",
    ],
    {
      ML_RECEIVER: "1",
      ML_RECEIVER_PIN: pin,
      ML_RECEIVER_IPV4: network.address,
    },
    sink,
    (line, listening) => {
      if (/^ML_READY [1-9]\d{0,4}$/.test(line)) {
        ready = true;
        listening();
        update();
      }
      const reason = airplayError(line);
      if (reason && !live && ready) sink.status("Disconnected", reason, pin);
      return reason;
    },
    (b) => {
      if (b.length) video.feed(b);
      else {
        video.reset();
        if (live) {
          live = false;
          hid.disconnect();
          diagnostic("AirPlay sender disconnected");
          update();
        }
      }
    },
    (code) => {
      if (code === 74) return "PIN setup failed.";
      if (code === 75)
        return "Unsupported codec. Reconnect using Screen Mirroring.";
      if (code !== null && code >>> 0 === 0xc0000135)
        return "Receiver DLL missing. Repair the installation.";
      return "UxPlay stopped. Check network access and retry.";
    },
  );
  const check =
    process.platform === "win32"
      ? execFile(
          join(dir, "hid", "MirrorLinkHid.exe"),
          ["firewall"],
          { windowsHide: true, timeout: 6500, maxBuffer: 256 },
          (err, out) => {
            if (closed) return;
            switch (err ? "" : out.trim()) {
              case "BLOCK":
                firewall =
                  " · Windows has a blocking rule for uxplay.exe. Check private network permissions.";
                break;
              case "PUBLIC":
                firewall =
                  " · No private network detected. Connect to a trusted private network.";
                break;
              case "CHECK":
                firewall = " · Check private network access for uxplay.exe.";
                break;
              case "RULE":
                diagnostic("AirPlay inbound application rule detected");
                return;
              default:
                diagnostic("AirPlay firewall policy unavailable");
                return;
            }
            diagnostic("AirPlay" + firewall);
            if (!live) update();
          },
        )
      : undefined;
  const watch = setInterval(() => {
    if (closed) return;
    try {
      if (networks().some((n) => n.address === network.address)) return;
    } catch {
      return;
    }
    sink.restart(
      "AirPlay network disconnected. Restore the network and retry or select another adapter.",
      true,
    );
  }, 5000);
  hid.change = update;
  return {
    input: (i) => {
      if (live) hid.input(i);
    },
    close() {
      closed = true;
      clearInterval(watch);
      if (check && check.exitCode === null && !check.killed) check.kill();
      hid.change = () => {};
      hid.disconnect();
      proc.close();
    },
  };
}
