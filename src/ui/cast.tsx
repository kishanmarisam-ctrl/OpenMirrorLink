import { Cast } from "lucide-react";
export function CastWizard({ start }: { start: () => void }) {
  return (
    <div className="cast-guide">
      <p>
        Receive a view-only Android screen directly in a panel. Both devices
        need Wi-Fi and Miracast support.
      </p>
      <button className="primary" onClick={start}>
        <Cast /> Start Screen Cast
      </button>
      <div className="cast-steps">
        <p>
          <strong>Samsung</strong> · Swipe down twice and select{" "}
          <b>Smart View</b>.
        </p>
        <p>
          <strong>iQOO</strong> · Search for <b>Smart Mirroring</b> or{" "}
          <b>Screen mirroring</b>.
        </p>
        <p>Choose the PC shown in the panel and approve only your phone.</p>
      </div>
      <p>
        Windows must support receiving wireless displays. For direct input or
        Google Cast-only phones, use Android USB or Wi-Fi.
      </p>
    </div>
  );
}
