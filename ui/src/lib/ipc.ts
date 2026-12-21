export function sendIpc(cmd: string, arg?: unknown): void {
  try {
    window.ipc?.postMessage(JSON.stringify({ cmd, arg }));
  } catch {
    // Ignore outside WebView2
  }
}

export function sendAudio(patch: Record<string, unknown>): void {
  sendIpc('sound', patch);
}
