let onlineState = true;

export function getIsOnline(): boolean {
  return onlineState;
}

export function markTransportSuccess(): void {
  onlineState = true;
}

export function markTransportFailure(): void {
  onlineState = false;
}

export async function probeConnectivity(baseUrl: string): Promise<boolean> {
  const base = baseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(`${base}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    onlineState = response.ok;
    return onlineState;
  } catch {
    onlineState = false;
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
