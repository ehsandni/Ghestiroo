// Next calls this inside the route transition, including imperative navigation.
export function onRouterTransitionStart(href: string, type: "push" | "replace" | "traverse") {
  const target = new URL(href, location.href);
  if (target.origin !== location.origin) return;
  if (type !== "traverse" && target.pathname === location.pathname && target.search === location.search) return;
  window.dispatchEvent(new Event("ghestiroo:navigating"));
}
