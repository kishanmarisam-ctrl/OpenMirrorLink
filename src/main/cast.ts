import { join } from "node:path";
import type { Sink, Transport } from "./sessions";
import { presets, type Quality } from "../shared/model";
import { receiver } from "./receiver";

export function castError(code: number | null) {
  switch (code) {
    case 2:
      return "Miracast unavailable. Check Wi-Fi, display drivers and the Windows Wireless Display feature.";
    case 4:
      return "Projection denied by Windows. Check permissions and device policy.";
    case 5:
      return "Another receiver is connected. Disconnect it and retry.";
    case 7:
      return "Windows could not decode this display. Reconnect the phone.";
    default:
      return "Windows Miracast unavailable. Check Wi-Fi and Wireless Display support, or use Android USB or Wi-Fi.";
  }
}
export function cast(dir: string, q: Quality, sink: Sink): Transport {
  let pending = 0,
    accepted = false,
    live = false,
    pc = "this PC";
  const waiting = () =>
    sink.status(
      "Disconnected",
      "Choose " + pc + " in Smart View or Screen mirroring.",
    );
  const proc = receiver(
    "Screen Cast",
    join(dir, "hid", "MirrorLinkHid.exe"),
    ["cast-receive"],
    {
      ML_SIZE: String(presets[q][0]),
      ML_CREATOR: q === "creator" ? "1" : "0",
    },
    sink,
    (line, ready) => {
      if (line === "READY" || line.startsWith("READY ")) {
        pc = line.slice(6, 70) || pc;
        ready();
        if (!pending && !accepted) waiting();
      } else if (line === "OFFLINE") {
        pending = 0;
        accepted = live = false;
        waiting();
      } else if (line === "ACCEPTED") {
        accepted = true;
        pending = 0;
        sink.status("Disconnected", "Connecting to wireless display…");
      } else if (/^ERROR [A-F0-9]{8}$/.test(line)) {
        return castError(9) + " (" + line.slice(6) + ")";
      } else {
        const m = /^REQUEST (\d{1,9}) (\d{0,12})\|(.{0,64})$/.exec(line);
        if (!m) return;
        pending = Number(m[1]);
        sink.status(
          "Disconnected",
          "Allow screen sharing from " + (m[3] || "this phone") + "?",
          m[2] || undefined,
          pending,
        );
      }
    },
    (data) => {
      if (!accepted || data.length < 4 || data[0] !== 255 || data[1] !== 216)
        return;
      if (!live) {
        live = true;
        sink.status("Mirroring", "Miracast · View only");
      }
      sink.frame(data, true);
    },
    castError,
  );
  return {
    input() {},
    respond(request, allow) {
      if (pending && pending === request) {
        pending = 0;
        proc.write((allow ? "ALLOW " : "DENY ") + request);
      }
    },
    close: proc.close,
  };
}
