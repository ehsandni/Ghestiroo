import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { initializeYektanet, trackPrimaryPhoneClick, trackRegistrationResult, updateYektanetDiagnostics, yektanetTagRevision, yektanetTags } from "../../lib/yektanet";

let scripts: Map<string, { id: string; src: string; dataset: Record<string, string> }>;
let diagnosticData: Record<string, string>;
let browser: { location: { hostname: string; pathname: string; search?: string }; sessionStorage: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void }; yektanet?: { event?: ReturnType<typeof vi.fn> }; yektanetManualTags?: string[] };

beforeEach(() => {
  scripts = new Map();
  diagnosticData = {};
  const storage = new Map<string, string>();
  browser = { location: { hostname: "ghestiroo.ir", pathname: "/home" }, sessionStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => { storage.set(key, value); } } };
  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", {
    documentElement: { dataset: diagnosticData },
    getElementById: (id: string) => scripts.get(id),
    createElement: () => ({ id: "", src: "", dataset: {} }),
    head: { appendChild: (script: { id: string; src: string; dataset: Record<string, string> }) => { scripts.set(script.id, script); } },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("verified Ghestiroo Yektanet events", () => {
  it("initializes once across navigation, including an existing bootstrap", () => {
    expect(initializeYektanet()).toBe(true);
    browser.location.pathname = "/contact";
    initializeYektanet();
    expect(scripts.size).toBe(1);
    expect([...scripts.values()][0].src).toContain("/LJ90SJYo/rg.complete.js");
    expect([...scripts.values()][0].src).toContain(`ghestiroo_rev=${yektanetTagRevision}`);
  });
  it("does not initialize on another host or a private entry route", () => {
    browser.location.hostname = "jahanacademi.ir";
    expect(initializeYektanet()).toBe(false);
    expect(trackPrimaryPhoneClick("tel:+982172075000")).toBe(false);
    browser.location.hostname = "ghestiroo.ir";
    browser.location.pathname = "/register";
    expect(initializeYektanet()).toBe(false);
    expect(scripts.size).toBe(0);
  });
  it("queues independent phone clicks while the bootstrap method is not ready", () => {
    trackPrimaryPhoneClick("tel:+982172075000");
    trackPrimaryPhoneClick("tel:+982172075000");
    expect(browser.yektanetManualTags).toEqual([yektanetTags.contact, yektanetTags.contact]);
    expect(trackPrimaryPhoneClick("/contact")).toBe(false);
    expect(trackPrimaryPhoneClick("tel:+989000000000")).toBe(false);
  });
  it("uses the documented event method once ready", () => {
    const event = vi.fn();
    browser.yektanet = { event };
    trackPrimaryPhoneClick("tel:+982172075000");
    expect(event).toHaveBeenCalledExactlyOnceWith(yektanetTags.contact);
  });
  it("ignores failures, login, reset and missing registration confirmation", () => {
    for (const purpose of ["login", "reset"]) expect(trackRegistrationResult({ ok: true }, purpose, "ignored")).toBe(false);
    expect(trackRegistrationResult({ ok: false }, "register", "failed")).toBe(false);
    expect(trackRegistrationResult({}, "register", "missing-result")).toBe(false);
    expect(trackRegistrationResult({ ok: true }, "register", "")).toBe(false);
    expect(scripts.size).toBe(0);
    expect(browser.yektanetManualTags).toBeUndefined();
  });
  it("initializes after confirmed registration and suppresses only the same completion", () => {
    browser.location.pathname = "/register";
    expect(trackRegistrationResult({ ok: true }, "register", "success-a")).toBe(true);
    expect(trackRegistrationResult({ ok: true }, "register", "success-a")).toBe(false);
    expect(trackRegistrationResult({ ok: true }, "register", "success-b")).toBe(true);
    expect(browser.yektanetManualTags).toEqual([yektanetTags.registration, yektanetTags.registration]);
    expect(scripts.size).toBe(1);
  });
  it("isolates tracker errors from the site's main operations", () => {
    browser.yektanet = { event: vi.fn(() => { throw new Error("vendor unavailable"); }) };
    expect(() => trackPrimaryPhoneClick("tel:+982172075000")).not.toThrow();
    expect(trackPrimaryPhoneClick("tel:+982172075000")).toBe(false);
  });
  it("exposes opt-in local diagnostics without creating a conversion", () => {
    updateYektanetDiagnostics("mounted");
    expect(diagnosticData).toEqual({});
    browser.location.search = "?yn_debug=1";
    updateYektanetDiagnostics("mounted");
    expect(diagnosticData).toEqual({ ynPhase: "mounted", ynApi: "waiting", ynQueue: "0" });
    expect(browser.yektanetManualTags).toBeUndefined();
    expect(scripts.size).toBe(0);
    browser.yektanet = { event: vi.fn() };
    updateYektanetDiagnostics("readiness-check");
    expect(diagnosticData.ynApi).toBe("ready");
    expect(browser.yektanet.event).not.toHaveBeenCalled();
  });
});
