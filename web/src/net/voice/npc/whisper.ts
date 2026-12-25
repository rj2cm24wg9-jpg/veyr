import type { LocalRecognizer } from "./index.ts";

/** The native host owns live input and a local whisper.cpp model. No PCM crosses
 * the WebView boundary. finish releases input synchronously before decoding.
 * Aborting the signal must also cancel a pending permission request or decode. */
export interface WhisperHost {
  listen(signal: AbortSignal): { finish(): Promise<string> };
}

export function localWhisper(host: WhisperHost): () => LocalRecognizer {
  return () => {
    const controller = new AbortController();
    let session: ReturnType<WhisperHost["listen"]> | undefined;
    const engine: LocalRecognizer = {
      onresult: null, onerror: null, onend: null,
      start() {
        session = host.listen(controller.signal);
      },
      stop() {
        const live = session;
        session = undefined;
        if (!live || controller.signal.aborted) return;
        void live.finish().then(transcript => {
          if (controller.signal.aborted) return;
          if (transcript.trim()) {
            engine.onresult?.({ results: [{ 0: { transcript }, length: 1, isFinal: true }] });
          } else {
            engine.onerror?.();
          }
        }, () => {
          if (!controller.signal.aborted) engine.onerror?.();
        }).finally(() => {
          controller.abort();
          engine.onend?.();
        });
      },
      abort() {
        controller.abort();
        session = undefined;
      },
    };
    return engine;
  };
}
