import map from "../services/admin/assets/nora-site-map.json";
export const presenceVersion = map.heartbeatVersion;

// Only the public page family leaves the browser; never send the URL or its IDs/query.
const routes = map.nodes.flatMap(node => node.paths.map(pattern => ({ section: node.id, expression: new RegExp(pattern) })));
export function presenceSection(pathname: string): string | null {
  if (/^\/(?:admin|api|internal)(?:\/|$)/.test(pathname)) return null;
  return routes.find(route => route.expression.test(pathname))?.section ?? "other";
}
