import { mixPeers, type VoicePort, type Transport, type Status } from "./protocol.ts";
import { audible, spatial, valid, type Listener, type Mode, type Position, type Signal } from "./protocol.ts";

type Peer = {
  sender?: RTCRtpSender; attached?: boolean;
  id: string; started: number; pc?: RTCPeerConnection; answered?: boolean;
  meter?: ReturnType<typeof meter>; gain?: GainNode; pan?: StereoPannerNode;
  element?: HTMLAudioElement; cancel?: () => void;
};

function meter(ctx: AudioContext, stream: MediaStream) {
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return {
    source,
    speaking() {
      analyser.getFloatTimeDomainData(samples);
      let power = 0;
      for (const sample of samples) power += sample * sample;
      return power > samples.length * 0.0004;
    },
    close() { source.disconnect(); analyser.disconnect(); },
  };
}

function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}

function gather(pc: RTCPeerConnection, peer: Peer) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timeout);
      pc.onicegatheringstatechange = null;
      peer.cancel = undefined;
      if (pc.iceGatheringState === "complete") resolve();
      else reject(new Error("ICE incomplete"));
    };
    const timeout = setTimeout(finish, 6000);
    peer.cancel = finish;
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") finish(); };
    if (pc.iceGatheringState === "complete") finish();
  });
}

// WebView2 shell v1 denies every permission. Future hosts must explicitly advertise
// a scoped prompt. Even then the player must opt in and the browser must grant it.
export function shellBlocksMic() {
  const environment = globalThis as typeof globalThis & {
    chrome?: { webview?: unknown };
    __veyrXbox?: { bridge?: unknown; microphone?: unknown };
  };
  const host = environment.__veyrXbox;
  // During WebView2 startup the pad script may be missing or still loading.
  if (!host) return !!environment.chrome?.webview;
  return !(host.bridge === 1 && host.microphone === "prompt");
}

export class ProximityVoice implements VoicePort {
  private room: Transport;
  private status: Status = "off";
  private mode: Mode = "mute";
  private resumable = false;
  private capture = true;
  private ctx?: AudioContext;
  private track?: MediaStreamTrack;
  private local?: ReturnType<typeof meter>;
  private permission?: PermissionStatus;
  private epoch = 0;
  private timer?: ReturnType<typeof setInterval>;
  private updated = -Infinity;
  private allowed = new Set<string>();
  private nearby = new Map<string, ReturnType<typeof spatial>>();
  private peers = new Map<string, Peer>();
  private failed = new Set<string>();
  private retry = new Map<string, { until: number; delay: number }>();
  private heard = new Set<string>(); // Peers whose voice has signalled us.
  private tried = new Map<string, number>(); // Last unanswered invitation.
  private device = ""; // The mic the player turned on with.

  private iceServers: RTCIceServer[];

  // Optional operator-approved STUN only. Never take a URL from a signal or room peer.
  constructor(room: Transport, stun?: string) {
    if (stun && !/^stun:[a-z0-9.-]+(:[0-9]{1,5})?$/i.test(stun)) throw new Error("Invalid STUN endpoint");
    this.room = room;
    this.iceServers = stun ? [{ urls: stun }] : [];
  }

  // Call directly from an explicit Join voice gesture. Never from room entry or a retry.
  join() { return this.start(true); }
  listen() { return this.start(false); }
  // A deliberate On may pick up whatever mic is now the default.
  forget() { this.device = ""; }

  private async start(capture: boolean) {
    if (this.status === "ready" || this.status === "listening" || this.status === "requesting") return;
    if (capture && shellBlocksMic()) { this.status = "policy-blocked"; return; }
    if (!globalThis.isSecureContext || (capture && !globalThis.navigator?.mediaDevices?.getUserMedia) ||
        !globalThis.AudioContext || !globalThis.RTCPeerConnection || !globalThis.StereoPannerNode) {
      this.status = "unsupported";
      return;
    }
    const policy = (document as Document & { permissionsPolicy?: { allowsFeature(name: string): boolean } }).permissionsPolicy
      ?? (document as Document & { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy;
    if (capture && policy && !policy.allowsFeature("microphone")) { this.status = "policy-blocked"; return; }
    const epoch = ++this.epoch;
    this.status = "requesting";
    this.capture = capture;
    // A native permission prompt can blur the page. Watch actual suspension immediately.
    window.addEventListener("pagehide", this.suspend);
    document.addEventListener("visibilitychange", this.visibility);
    if (document.hidden) { this.suspend(); return; }
    try {
      const ctx = this.ctx = new AudioContext();
      const resume = ctx.resume().then(() => true, () => false);
      const stream = capture ? await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true }, video: false,
      }) : null;
      const [track, ...extra] = stream?.getTracks() ?? [];
      extra.forEach(t => t.stop());
      if (epoch !== this.epoch) { track?.stop(); return; }
      if (capture && !track) throw new Error("No input");
      if (track) {
        // An automatic rejoin must never open a different mic from the one the player turned on.
        const device = `${track.getSettings?.().deviceId ?? ""}|${track.label ?? ""}`;
        if (this.device && device !== this.device) {
          track.stop();
          this.interrupt();
          return;
        }
        this.device = device;
        this.track = track;
        track.enabled = false;
        track.onended = this.interrupt;
        track.onmute = this.interrupt;
        navigator.mediaDevices.addEventListener?.("devicechange", this.interrupt);
      }
      // Some embedded browsers leave resume pending after a permission prompt.
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const running = await Promise.race([resume, new Promise<boolean>(resolve => {
        timeout = setTimeout(() => resolve(false), 3000);
      })]);
      clearTimeout(timeout);
      if (!running || ctx.state !== "running" || (track && (track.readyState !== "live" || track.muted))) throw new Error("Audio unavailable");
      if (epoch !== this.epoch) return;
      if (stream) this.local = meter(ctx, stream);
      this.status = capture ? "ready" : "listening";
      window.addEventListener("blur", this.suspend);
      if (capture) void this.watchPermission(epoch);
      ctx.onstatechange = () => { if (ctx.state !== "running") this.suspend(); };
      this.timer = setInterval(() => { if (!this.fresh()) this.silence(); }, 250);
      if (document.hidden) this.suspend();
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.leave();
      const name = (error as Error)?.name;
      this.status = name === "NotAllowedError" || name === "SecurityError" ? "denied" :
        name === "NotFoundError" ? "no-input" : name === "NotReadableError" ? "device-busy" :
        name === "NotSupportedError" ? "unsupported" : "unavailable";
    }
  }

  private async watchPermission(epoch: number) {
    // Some WebViews support getUserMedia without the microphone Permissions descriptor.
    try {
      const permission = await navigator.permissions?.query({ name: "microphone" as PermissionName });
      if (!permission || epoch !== this.epoch) return;
      this.permission = permission;
      permission.addEventListener("change", this.permissionChange);
      if (permission.state === "denied") this.interrupt();
    } catch { /* Track mute, device change and ended remain active. */ }
  }
  private permissionChange = () => {
    if (this.permission && this.permission.state !== "granted") this.interrupt();
  };
  private interrupt = () => { this.leave(); this.status = "interrupted"; };
  private suspend = () => { this.interrupt(); this.resumable = true; };
  private visibility = () => { if (document.hidden) this.suspend(); };
  resume() {
    if (this.status !== "interrupted" || !this.resumable || document.hidden || document.hasFocus?.() === false) return;
    this.resumable = false;
    void this.start(this.capture);
  }
  private fresh() {
    return this.room.status === "connected" && performance.now() - this.updated < 1500;
  }
  private sync() {
    if (this.track) this.track.enabled = audible(this.mode,
      this.fresh() && [...this.peers.values()].some(p => p.pc?.connectionState === "connected"));
    for (const [cid,p] of this.peers) {
      const attach = !!this.track?.enabled && p.pc?.connectionState === "connected";
      if (!p.sender || p.attached === attach) continue;
      p.attached = attach;
      void p.sender.replaceTrack(attach ? this.track! : null).catch(() => this.fail(cid,p));
    }
  }
  setMode(mode: Mode) {
    this.mode = this.status === "ready" ? mode : "mute";
    this.sync();
  }
  // Deny is a two-way block. No peer is approved by default.
  allow(cid: string, yes: boolean) {
    if (yes && cid !== this.room.cid && (this.status === "ready" || this.status === "listening") && this.room.live().some(p => p.cid === cid)) this.allowed.add(cid);
    else {
      this.allowed.delete(cid);
      this.nearby.delete(cid);
      this.retry.delete(cid);
      this.failed.delete(cid);
      this.heard.delete(cid);
      this.tried.delete(cid);
      this.drop(cid);
    }
  }
  snapshot() {
    return { status: this.status, mode: this.mode, transmitting: !!this.track?.enabled,
      speaking: !!this.track?.enabled && !!this.local?.speaking(),
      peers: [...this.allowed].map(cid => {
        const p = this.peers.get(cid);
        return { cid, state: p?.pc?.connectionState ?? (this.failed.has(cid) ? "unreachable" :
          this.nearby.has(cid) ? "waiting" : "away"), speaking: !!p?.meter?.speaking() };
      }) };
  }

  // Supply fresh remote positions only, 5–10 Hz. No per-frame renderer work.
  update(listener: Listener, positions: ReadonlyMap<string, Position>) {
    if (this.status !== "ready" && this.status !== "listening") return;
    if (this.room.status !== "connected") { this.silence(); return; }
    const now = this.updated = performance.now();
    this.nearby = mixPeers(this.room.cid, listener, positions, this.allowed, this.room.live(),
      this.peers, this.heard, this.tried);
    for (const [cid, p] of this.peers) {
      const mix = this.nearby.get(cid);
      if (!mix) { this.drop(cid); continue; }
      // An unanswered invitation usually means their voice is still off. Ask again,
      // with a fresh ID, so turning it on connects in seconds. Not a failed route.
      if (!p.pc && now - p.started > 8000) {
        this.heard.delete(cid);
        this.tried.set(cid, now);
        this.drop(cid, false);
        continue;
      }
      if (p.pc?.connectionState !== "connected" && now - p.started > 15000) {
        this.fail(cid, p);
        continue;
      }
      if (p.gain && p.pan) {
        p.gain.gain.setTargetAtTime(mix.gain, this.ctx!.currentTime, 0.04);
        p.pan.pan.setTargetAtTime(mix.pan, this.ctx!.currentTime, 0.04);
      }
    }
    for (const cid of this.nearby.keys()) {
      if (this.room.cid < cid || this.peers.has(cid) || now < (this.retry.get(cid)?.until ?? 0)) continue;
      const id = token();
      this.peers.set(cid, { id, started: now });
      this.send(cid, id, "hello");
    }
    this.sync();
  }

  private send(to: string, id: string, op: Signal["op"], sdp?: string) {
    if (this.room.status === "connected") this.room.event({ k: "voice1", to, id, op, sdp });
  }
  receive(cid: string, e: unknown) {
    if (!this.fresh() || !this.allowed.has(cid) || !valid(e, this.room.cid) ||
        !this.room.live().some(p => p.cid === cid)) return;
    // Note who has voice on even before they hold a slot: the next update ranks them by distance.
    if (e.op === "bye") this.heard.delete(cid);
    else this.heard.add(cid);
    if (!this.nearby.has(cid)) return;
    let p = this.peers.get(cid);
    if (e.op === "bye") {
      if (p?.id === e.id) {
        this.drop(cid, false);
        if (!this.peers.size) this.setMode("mute");
      }
      return;
    }
    // Higher cid invites, lower offers. A random invitation binds all subsequent signals.
    if (e.op === "hello") {
      // The inviter owns the invitation. A new one replaces a half-made attempt.
      if (p && p.id !== e.id && this.room.cid < cid && p.pc?.connectionState !== "connected") {
        this.drop(cid, false);
        p = undefined;
      }
      if (p || this.room.cid >= cid || performance.now() < (this.retry.get(cid)?.until ?? 0)) return;
      p = { id: e.id, started: performance.now() };
      this.peers.set(cid, p);
    } else if (!p || e.id !== p.id) return;
    if (e.op === "answer") {
      if (!p.pc || p.pc.signalingState !== "have-local-offer" || p.answered) return;
      p.answered = true;
      const current = p;
      void p.pc.setRemoteDescription({ type: "answer", sdp: e.sdp }).catch(() => this.fail(cid, current));
    } else if (!p.pc && (e.op === "hello" || this.room.cid > cid)) {
      const current = p;
      void this.connect(cid, current, e.sdp).catch(() => this.fail(cid, current));
    }
  }

  private async connect(cid: string, p: Peer, offer?: string) {
    const pc = p.pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const current = () => this.peers.get(cid) === p;
    pc.onconnectionstatechange = () => {
      if (!current()) return;
      if (["failed", "disconnected", "closed"].includes(pc.connectionState)) this.fail(cid, p);
      else {
        if (pc.connectionState === "connected") {
          this.failed.delete(cid);
          this.retry.delete(cid);
        }
        this.sync();
      }
    };
    pc.ontrack = ({ track }) => {
      if (!current() || p.meter || track.kind !== "audio") { track.stop(); return; }
      try {
        const stream = new MediaStream([track]);
        // Chromium needs an attached media sink for WebRTC -> Web Audio. Never play dry audio.
        const element = p.element = new Audio();
        element.muted = true;
        element.autoplay = true;
        element.srcObject = stream;
        void element.play?.().catch(() => {});
        const ctx = this.ctx!;
        p.meter = meter(ctx, stream);
        p.gain = ctx.createGain();
        p.gain.gain.value = 0;
        p.pan = ctx.createStereoPanner();
        p.meter.source.connect(p.gain).connect(p.pan).connect(ctx.destination);
        track.onended = () => this.fail(cid, p);
      } catch { this.fail(cid, p); }
    };
    // Do not rely on track.enabled alone. Negotiate with the sender detached.
    if (this.track) {
      p.sender = pc.addTrack(this.track);
      if (p.sender) await p.sender.replaceTrack(null);
    } else if (!offer) {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    p.attached = false;
    if (offer) {
      await pc.setRemoteDescription({ type: "offer", sdp: offer });
      if (this.status === "listening" && current()) pc.getTransceivers()[0].direction = "recvonly";
    }
    await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer());
    if (!current()) return;
    await gather(pc, p);
    if (current() && this.fresh()) this.send(cid, p.id, offer ? "answer" : "offer", pc.localDescription!.sdp);
  }

  private fail(cid: string, p: Peer) {
    if (this.peers.get(cid) !== p) return;
    this.failed.add(cid);
    // No relay is provisioned. Bound repeat offers on networks with no direct route.
    const delay = Math.min(60000, (this.retry.get(cid)?.delay ?? 2500) * 2);
    this.retry.set(cid, {until:performance.now() + delay, delay});
    // A reconnect must not transmit a previously held button or an old open mic.
    if (![...this.peers.values()].some(other => other !== p && other.pc?.connectionState === "connected")) {
      this.setMode("mute");
    }
    this.drop(cid);
  }
  private drop(cid: string, notify = true) {
    const p = this.peers.get(cid);
    if (!p) return;
    this.peers.delete(cid);
    p.cancel?.();
    p.meter?.close();
    p.gain?.disconnect();
    p.pan?.disconnect();
    if (p.element) p.element.srcObject = null;
    if (p.pc) {
      p.pc.onconnectionstatechange = p.pc.ontrack = null;
      for (const { track } of p.pc.getReceivers()) { track.onended = null; track.stop(); }
      p.pc.close();
    }
    this.sync();
    if (notify) this.send(cid, p.id, "bye");
  }
  silence() {
    this.updated = -Infinity;
    this.nearby.clear();
    this.sync();
    for (const cid of this.peers.keys()) this.drop(cid);
  }
  leave() {
    ++this.epoch;
    this.resumable = false;
    this.silence();
    this.allowed.clear();
    this.failed.clear();
    this.retry.clear();
    this.heard.clear();
    this.tried.clear();
    clearInterval(this.timer);
    this.permission?.removeEventListener("change", this.permissionChange);
    this.permission = undefined;
    globalThis.navigator?.mediaDevices?.removeEventListener?.("devicechange", this.interrupt);
    if (this.track) { this.track.onmute = this.track.onended = null; this.track.stop(); }
    this.track = undefined;
    this.local?.close();
    this.local = undefined;
    if (this.ctx) {
      this.ctx.onstatechange = null;
      void this.ctx.close().catch(() => {});
      this.ctx = undefined;
    }
    globalThis.window?.removeEventListener("blur", this.suspend);
    globalThis.window?.removeEventListener("pagehide", this.suspend);
    globalThis.document?.removeEventListener("visibilitychange", this.visibility);
    this.mode = "mute";
    this.status = "off";
  }
}
