// Retry a transient read once, keeping the initial loading state. Requests from
// an old service or search must never be retried after the visitor switches tabs.
export async function fetchHomeResults(path: `/api/home/${string}`, signal: AbortSignal) {
  async function read() {
    signal.throwIfAborted();
    return fetch(path, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  }
  try {
    const response = await read();
    if (response.status < 500) return response;
    await response.body?.cancel();
  } catch (error) {
    if (signal.aborted || !(error instanceof TypeError || error instanceof Error && error.name === "TimeoutError")) throw error;
  }
  return read();
}
