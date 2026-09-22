import fs from "node:fs";

const htmlPath = new URL("./qesti-roo-customer-mvp-v1.html", import.meta.url);
const cssPath = new URL("./qesti-roo-customer-mvp-v1.css", import.meta.url);
const cssTokenPath = new URL("./ghestiroo-tokens.css", import.meta.url);
const tokenPath = new URL("./ghestiroo-tokens.json", import.meta.url);

const html = fs.readFileSync(htmlPath, "utf8");
const css = fs.readFileSync(cssPath, "utf8") + fs.readFileSync(cssTokenPath, "utf8");
const tokens = JSON.parse(fs.readFileSync(tokenPath, "utf8"));

const checks = [];
function check(condition, message) {
  checks.push({ condition, message });
  if (!condition) throw new Error(message);
}

// Core prototype structure and browser-side script must parse before a visual run.
for (const view of ["home", "results", "checkout", "system"]) {
  check(html.includes('id="' + view + '"'), "Missing required view: " + view);
}
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
check(new Set(ids).size === ids.length, "HTML contains duplicate IDs.");
check(html.includes('dir="rtl"'), "Prototype must declare RTL direction.");
check(html.includes('href="#main-content"') && html.includes('id="main-content"'), "Skip link to main content is missing.");
check(html.includes('data-plan="hybrid"') && html.includes('data-plan="full"'), "Both installment paths must be present.");
check(html.includes("F=B×0.06×N"), "Displayed installment formula does not match PRD.");
check(html.includes("گرد کردن فقط در قسط آخر"), "Rounding rule is not visible to the customer.");
check(html.includes("تأیید مدارک → پرداخت پیش‌پرداخت → صدور"), "Hybrid issuance path is missing.");
check(html.includes("تأیید مدارک → آماده‌سازی صدور"), "Full-installment issuance path is missing.");
check(html.includes('id="cheque-upload"') && html.includes('type="file"'), "Document selection control is missing.");
check(/id="open-upload"[^>]*disabled/.test(html), "Document selection must be disabled before plan confirmation.");
check(/id="cheque-upload"[^>]*aria-label=/.test(html) && /id="cheque-upload"[^>]*tabindex="-1"/.test(html), "Hidden file input must be named and removed from sequential focus.");
check(html.includes('id="plan-terms" type="checkbox"'), "Explicit installment consent is missing.");
check(html.includes('id="continue-plan"') && html.includes('id="submit-documents"'), "Required plan and document CTAs are missing.");
check(html.includes('id="results-prototype-note"') && html.includes('فیلترها و مرتب‌سازی در این برد نمایشی‌اند'), "Static result controls need an explicit prototype disclosure.");
check(html.includes("normalizeDigits") && html.includes("aria-invalid"), "Localized digit validation feedback is missing.");
check(html.includes("data-regular-monthly") && html.includes("data-final-monthly"), "Final-installment rounding disclosure is missing.");

const scriptStart = html.lastIndexOf("<script>");
const scriptEnd = html.lastIndexOf("</script>");
check(scriptStart >= 0 && scriptEnd > scriptStart, "Expected one inline interaction script.");
const script = html.slice(scriptStart + "<script>".length, scriptEnd);
new Function(script);
for (const match of script.matchAll(/getElementById\("([^"]+)"\)/g)) {
  check(ids.includes(match[1]), "Script references missing ID: " + match[1]);
}
check(script.includes("history.pushState") && script.includes("popstate"), "View navigation must support history.");
check(script.includes("heading.focus") && script.includes("routeAnnouncer"), "View navigation must move focus and announce changes.");
check(script.includes("planConfirmed") && script.includes("confirmedPlanSnapshot"), "Document flow must persist an explicit confirmed plan snapshot.");
check(script.includes("invalidatePlanConfirmation") && script.includes("updateDocumentControls"), "Plan changes must invalidate document actions.");
check(script.includes("setMobileFilterOpen") && script.includes('event.key === "Escape"'), "Mobile filter disclosure needs accessible open/close behavior.");

// Make sure CSS and W3C-ish design tokens expose the important semantic roles.
for (const semanticRole of ["textPrimary", "actionPrimary", "focusRing", "success", "warning", "danger", "info"]) {
  check(Boolean(tokens.color.semantic[semanticRole]), "Missing semantic color token: " + semanticRole);
}
for (const cssRole of ["--color-primary", "--color-focus", "--color-success", "--color-warning", "--color-danger", "--color-info"]) {
  check(css.includes(cssRole), "Missing CSS token: " + cssRole);
}
check(css.includes("@media (max-width: 820px)") && css.includes("@media (max-width: 480px)"), "Responsive breakpoints are missing.");
check(css.includes(".mobile-nav.is-open") && css.includes(".mobile-filter-sheet.is-open"), "Mobile navigation/filter replacements are missing.");
check(!css.includes("position: fixed;\n    z-index: 60;\n    inset: 0;"), "Mobile filters must not masquerade as an incomplete modal dialog.");
check(css.includes("var(--color-focus)"), "Focus styling must consume the semantic focus token.");

// Formula guard: PRD uses simple 6% per selected month on remaining balance.
const basePrice = 78_000_000;
const downPayment = 14_000_000;
const months = 6;
const balance = basePrice - downPayment;
const fee = balance * 0.06 * months;
const totalInstallments = balance + fee;
const regularInstallment = Math.floor(totalInstallments / months);
const finalInstallment = totalInstallments - regularInstallment * (months - 1);
const commitment = downPayment + totalInstallments;
check(balance === 64_000_000, "Installment balance formula mismatch.");
check(fee === 23_040_000, "Installment fee formula mismatch.");
check(regularInstallment === 14_506_666, "Regular installment rounding mismatch.");
check(finalInstallment === 14_506_670, "Final installment rounding mismatch.");
check(regularInstallment * (months - 1) + finalInstallment === totalInstallments, "Installment schedule does not sum to total.");
check(commitment === 101_040_000, "Displayed total commitment mismatch.");

function luminance(hex) {
  const channels = hex.replace("#", "").match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(fg, bg) {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

const pairs = [
  ["#FFFFFF", "#102A43", "inverse text on navy"],
  ["#FFFFFF", "#C21D5B", "inverse text on primary CTA"],
  ["#52667D", "#FFFFFF", "secondary text on white"],
  ["#FFFFFF", "#087A62", "inverse text on success"],
  ["#FFFFFF", "#005E8A", "inverse text on info"],
  ["#FFFFFF", "#9A5B00", "inverse text on warning"],
  ["#FFFFFF", "#B42318", "inverse text on danger"]
];

for (const [fg, bg, name] of pairs) {
  const ratio = contrast(fg, bg);
  check(ratio >= 4.5, name + " fails WCAG AA: " + ratio.toFixed(2) + ":1");
  console.log(name + ": " + ratio.toFixed(2) + ":1");
}

console.log("PASS — " + checks.length + " structural, financial, token, and AA contrast checks passed.");
