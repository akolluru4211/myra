const RETRY_DELAYS_MS = [350, 900];
const REQUEST_TIMEOUT_MS = 7000;

function waitForRetry(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, delay);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function requestVerifiedSession(signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const request = new AbortController();
    const cancel = () => request.abort(signal.reason);
    const timeout = setTimeout(() => request.abort(), REQUEST_TIMEOUT_MS);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store", signal: request.signal });
      if (response.status === 401 || response.status === 403) return null;
      if (response.status !== 408 && response.status < 500 && !response.ok) return Promise.reject(new Error("Session verification unavailable"));
      if (!response.ok) throw new Error("Session verification unavailable");
      return await response.json();
    } catch (error) {
      if (signal.aborted || attempt >= RETRY_DELAYS_MS.length) throw error;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", cancel);
    }
    await waitForRetry(RETRY_DELAYS_MS[attempt], signal);
  }
}
