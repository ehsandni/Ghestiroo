// Account and manual tag IDs verified in the ghestiroo.ir Yektanet panel.
export const yektanetAccount = "LJ90SJYo";
// Bump when publishing changed manual-tag configuration. The CDN caches the
// hourly vendor URL for three hours; a page reload can otherwise retain old tags.
export const yektanetTagRevision = "20261103-manual-tags";
export const yektanetTags = {
  contact: "e6ceaf72-788d-4f38-87a9-219eec6faa9b",
  registration: "0b070276-371f-4f05-9a36-698ae6add0ac",
} as const;

type Tracker = ((...args: unknown[]) => void) & { q?: unknown[][]; event?: (id: string) => void };
type YektanetWindow = Window & {
  yektanet?: Tracker;
  yektanetAnalyticsObject?: string;
  yektanetManualTags?: string[];
};

const sentRegistrations = new Set<string>();
const privatePath = /^\/(admin|account|dashboard|checkout|login|register|forgot-password|reset-password|search-box-preview)(\/|$)|\/(passengers|payment)(\/|$)/;

function supportedHost() {
  return typeof window !== "undefined" && ["ghestiroo.ir", "www.ghestiroo.ir"].includes(window.location.hostname);
}

// Opt-in, local DOM diagnostics only: no user fields or extra vendor events.
export function updateYektanetDiagnostics(phase: string) {
  try {
    if (!supportedHost() || new URLSearchParams(window.location.search).get("yn_debug") !== "1") return;
    const target = window as YektanetWindow;
    const data = document.documentElement.dataset;
    data.ynPhase = phase;
    data.ynApi = typeof target.yektanet?.event === "function" ? "ready" : "waiting";
    data.ynQueue = String(target.yektanetManualTags?.length || 0);
  } catch { /* Diagnostics must not affect the page. */ }
}

export function initializeYektanet(registrationCompleted = false): boolean {
  if (!supportedHost() || (!registrationCompleted && privatePath.test(window.location.pathname))) return false;
  const target = window as YektanetWindow;
  if (document.getElementById(`ua-script-${yektanetAccount}`)) return true;
  const tracker: Tracker = target.yektanet || Object.assign((...args: unknown[]) => {
    tracker.q!.push(args);
  }, { q: [] as unknown[][] });
  target.yektanetAnalyticsObject = "yektanet";
  target.yektanet = tracker;
  const script = document.createElement("script");
  script.id = `ua-script-${yektanetAccount}`;
  script.dataset.analyticsobject = "yektanet";
  script.async = true;
  const now = new Date();
  const version = `${now.getFullYear()}0${now.getMonth()}0${now.getDate()}0${now.getHours()}`;
  script.src = `https://cdn.yektanet.com/rg_woebegone/scripts_v3/${yektanetAccount}/rg.complete.js?v=${version}&ghestiroo_rev=${yektanetTagRevision}`;
  document.head.appendChild(script);
  return true;
}

function sendTag(id: string, registrationCompleted = false): boolean {
  try {
    if (!initializeYektanet(registrationCompleted)) return false;
    const target = window as YektanetWindow;
    // The bootstrap function exists before its .event method is downloaded.
    // Use the panel's documented queue until that method is ready.
    if (typeof target.yektanet?.event === "function") {
      target.yektanet.event(id);
      updateYektanetDiagnostics("vendor-api-called");
    } else {
      (target.yektanetManualTags ||= []).push(id);
      updateYektanetDiagnostics("queued");
    }
    return true;
  } catch {
    updateYektanetDiagnostics("vendor-error");
    // Advertising failures must never break authentication or telephone links.
    return false;
  }
}

export function trackPrimaryPhoneClick(href: string) {
  if (href.replace(/[\s()-]/g, "") === "tel:+982172075000") {
    if (supportedHost() && new URLSearchParams(window.location.search).get("yn_debug") === "1") {
      const data = document.documentElement.dataset;
      data.ynPhoneClicks = String(Number(data.ynPhoneClicks || 0) + 1);
    }
    return sendTag(yektanetTags.contact);
  }
  return false;
}

export function trackRegistrationResult(result: { ok?: boolean }, purpose: string, challengeId: string) {
  if (result.ok !== true || purpose !== "register" || !challengeId || !supportedHost()) return false;
  const key = `ghestiroo:yn-registration:${challengeId}`;
  if (sentRegistrations.has(key)) return false;
  try { if (window.sessionStorage.getItem(key)) return false; } catch { /* Storage may be disabled. */ }
  if (!sendTag(yektanetTags.registration, true)) return false;
  sentRegistrations.add(key);
  try { window.sessionStorage.setItem(key, "1"); } catch { /* In-memory deduplication still works. */ }
  return true;
}
