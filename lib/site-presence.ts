import map from "../services/admin/assets/nora-site-map.json";
export const presenceVersion = map.heartbeatVersion;

// getRandomValues also works on ordinary LAN HTTP, where randomUUID is absent.
// Analytics must quietly opt out when storage or browser crypto is unavailable.
export function presenceNavigationId(): string | null {
  try { return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2,"0")).join(""); }
  catch { return null; }
}

// Only the public page family leaves the browser; never send the URL or its IDs/query.
const routes = map.nodes.flatMap(node => node.paths.map(pattern => ({ section: node.id, expression: new RegExp(pattern) })));
export function presenceSection(pathname: string): string | null {
  if (/^\/(?:admin|api|internal)(?:\/|$)/.test(pathname)) return null;
  return routes.find(route => route.expression.test(pathname))?.section ?? "other";
}
