type Listener = (online: boolean) => void;

let lastOnline = true;
let probing = false;
const listeners = new Set<Listener>();

export function getIsOnline() {
  return lastOnline;
}

export function subscribeConnectivity(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setOnline(next: boolean) {
  if (next === lastOnline) return;
  lastOnline = next;
  listeners.forEach((listener) => listener(next));
}

/** Lightweight reachability probe — avoids adding NetInfo native dependency. */
export async function probeConnectivity(baseUrl: string): Promise<boolean> {
  if (probing) return lastOnline;
  probing = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    const online = response.ok;
    setOnline(online);
    return online;
  } catch {
    setOnline(false);
    return false;
  } finally {
    probing = false;
  }
}

export function markTransportFailure() {
  setOnline(false);
}

export function markTransportSuccess() {
  setOnline(true);
}
