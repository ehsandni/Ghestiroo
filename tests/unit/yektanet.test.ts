import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const layout = readFileSync(new URL("../../app/layout.tsx", import.meta.url), "utf8");
const bootstrap = layout.match(/const yektanetBootstrap = String.raw`([\s\S]*?)`;/)![1];

function page(hostname = "ghestiroo.ir", pathname = "/home") {
  const scripts: Array<{ id?: string; src?: string; dataset: object }> = [];
  const context = {
    window: { location: { hostname, pathname } },
    document: {
      getElementById: (id: string) => scripts.find((script) => script.id === id),
      createElement: () => ({ dataset: {} }),
      getElementsByTagName: () => [{ parentNode: { insertBefore: (script: typeof scripts[number]) => scripts.push(script) } }]
    }
  };
  return { scripts, run: () => runInNewContext(bootstrap, context) };
}

describe("Yektanet account bootstrap", () => {
  it("loads the correct account once even when executed twice", () => {
    const p = page();
    p.run(); p.run();
    expect(p.scripts).toHaveLength(1);
    expect(p.scripts[0].src).toMatch(/^https:\/\/cdn.yektanet.com\/rg_woebegone\/scripts_v3\/LJ90SJYo\/rg.complete.js\?v=/);
  });
  it.each(["localhost", "niyayeshseir.ir", "jahanacademi.ir"])("does not run on %s", (host) => {
    const p = page(host); p.run(); expect(p.scripts).toHaveLength(0);
  });
  it.each(["/admin", "/dashboard", "/account", "/checkout/123", "/flights/123/passengers", "/login", "/register", "/reset-password"])("excludes private entry route %s", (path) => {
    const p = page("ghestiroo.ir", path); p.run(); expect(p.scripts).toHaveLength(0);
  });
  it("uses a normal script as the first declared head child", () => {
    expect(layout).toMatch(/<head>\s*<script id="yektanet-bootstrap-LJ90SJYo" dangerouslySetInnerHTML/);
  });
});
