// Structural match for Claude's roomTap.join (sharp-fermat-gjchrd, voice/tap.ts).
// Only lifecycle crosses the public Room. No public event can grant access,
// refresh a position, negotiate WebRTC or deliver a message to this session.
import type { Bundle } from "../room.ts";
import { createPrivate } from "./bridge.ts";

type RoomIdentity = { readonly cid: string };
type Socket = Pick<WebSocket, "addEventListener" | "removeEventListener" | "send" |
  "readyState" | "bufferedAmount" | "close">;
type Binding = {
  // Supplied by the multiplayer host after authentication, unique to this room.
  socket: Socket;
  right(): { x: number; z: number };
};
type Link = ReturnType<typeof createPrivate>;
type Controls = Omit<Link, "poll" | "accept" | "dispose" | "disconnect">;

export function privateTap(
  bind: (room: RoomIdentity) => Binding | undefined,
  display: (controls: Controls, state: unknown, messages: readonly unknown[]) => void,
  clear: () => void,
) {
  let active: (() => void) | undefined;
  return (room: RoomIdentity, solo: boolean) => {
    active?.();
    const heard = (bundle: Bundle): Bundle => {
      if (!Array.isArray(bundle.ev)) return bundle;
      // Old clients may still announce "vc". Never pass it to a public fallback.
      const ev = bundle.ev.filter(e => !["vc","voice1","chat1","chat2"].includes(e?.k));
      return ev.length === bundle.ev.length ? bundle : { ...bundle, ev };
    };
    const inert = { sent(_b: Bundle) {}, heard, left() {} };
    if (solo || !/^[a-zA-Z0-9_-]{1,96}$/.test(room.cid)) return inert;
    const binding = bind(room);
    if (!binding) return inert;
    const { socket } = binding;
    if (socket.readyState !== 1) { socket.close(); return inert; }
    const { poll, accept, dispose, disconnect: _disconnect, ...controls } = createPrivate(room.cid);
    let timer: ReturnType<typeof setInterval>;
    function left() {
      if (active !== left) return;
      active = undefined;
      clearInterval(timer);
      socket.removeEventListener("message", receive);
      socket.removeEventListener("close", left);
      socket.removeEventListener("error", left);
      dispose();
      socket.close();
      clear();
    }
    function receive(event: MessageEvent) {
      if (active !== left) return;
      if (typeof event.data !== "string" || event.data.length > 65536) { left(); return; }
      const right = binding!.right();
      accept(event.data, right.x, right.z);
    }
    // Independent from game frame rate. Late/paused tabs fail closed inside the bridge.
    function tick() {
      if (active !== left) return;
      if (socket.readyState !== 1 || socket.bufferedAmount > 65536) { left(); return; }
      const { state, messages, direct } = JSON.parse(poll());
      try {
        for (const e of direct) socket.send(JSON.stringify(e));
      } catch { left(); return; }
      display(controls,state,messages);
    }
    active = left;
    socket.addEventListener("message", receive);
    socket.addEventListener("close", left);
    socket.addEventListener("error", left);
    timer = setInterval(tick,100);
    return { ...inert, left };
  };
}
