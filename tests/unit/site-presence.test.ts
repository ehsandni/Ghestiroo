import { describe, it, expect } from "vitest";
import { presenceSection } from "@/lib/site-presence";
import map from "@/services/admin/assets/nora-site-map.json";
import { readdirSync } from "node:fs";

describe("the actual public site map", () => {
  it("covers every actual main page family without exploding detail pages into separate nodes", () => {
    const pages = readdirSync("app", { recursive: true }).filter(name => typeof name === "string" && name.replaceAll("\\", "/").endsWith("page.tsx")) as string[];
    for (const file of pages) {
      const path = "/" + file.replaceAll("\\", "/").replace(/\/?page\.tsx$/, "").replace(/\[step\]/g, "payment").replace(/\[[^\]]+\]/g, "example-id");
      if (/^\/(concept|search-box-preview)(\/|$)/.test(path)) continue;
      expect(presenceSection(path), path).not.toBe("other");
      expect(presenceSection(path), path).not.toBeNull();
    }
    expect(map.nodes.length).toBeLessThanOrEqual(20);
  });
  it.each([
    ["/", "home"], ["/home", "home"], ["/destinations", "destinations"],
    ["/visas", "visas"], ["/trains", "trains"], ["/buses", "buses"],
    ["/tours/a-tour", "tours"], ["/hotels/a-hotel", "hotels"],
    ["/flights", "flights"], ["/flights/flight-id/passengers", "travelers"],
    ["/trains/passengers", "travelers"], ["/checkout/private-id/travelers", "travelers"],
    ["/checkout/private-id/payment", "checkout"], ["/checkout/private-id/documents", "checkout"],
    ["/checkout/private-id", "checkout"], ["/dashboard/requests", "requests"],
    ["/dashboard/security", "account"], ["/register", "account"],
    ["/articles", "guide"], ["/installments", "guide"], ["/faq", "guide"],
    ["/contact", "contact"], ["/privacy", "about"], ["/services", "services"],
    ["/buses-fake", "other"], ["/admin/nora", null], ["/api/private", null],
  ])("classifies %s without sending its URL or ID", (path, expected) => {
    expect(presenceSection(path)).toBe(expected);
  });
  it("keeps real Home navigation and booking steps without inventing a cart page", () => {
    const ids = new Set(map.nodes.map(node => node.id));
    expect(ids.has("cart")).toBe(false);
    for (const id of ["destinations", "visas", "trains", "buses"])
      expect(map.edges.some(edge => edge.from === "home" && edge.to === id)).toBe(true);
    expect(map.edges.some(edge => edge.from === "destinations" && edge.to === "tours")).toBe(true);
    expect(map.edges.every(edge => ids.has(edge.from) && ids.has(edge.to))).toBe(true);
    expect(new Set(map.nodes.map(node => node.id)).size).toBe(map.nodes.length);
  });
});
