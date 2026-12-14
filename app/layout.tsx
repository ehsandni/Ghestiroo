import type { Metadata } from "next";
import { siteOrigin } from "@/lib/seo";
import localFont from "next/font/local";
import "./globals.css";
import "./mobile.css";
import "./loading-feedback.css";
import { NavigationFeedback } from "@/components/navigation-feedback";
import { MobileTravelNav } from "@/components/mobile-travel-nav";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ContactDetailsProvider } from "@/components/contact-details-provider";
import { SupportChat } from "@/components/support-chat";
import { PurchaseGuardProvider } from "@/components/purchase-guard";
import { SitePresenceHeartbeat } from "@/components/site-presence";
import { YektanetTracking } from "@/components/yektanet-tracking";
import { GoogleAnalytics } from "@/components/google-analytics";

// The account bootstrap runs immediately; private entry routes and other hosts are excluded.
const yektanetBootstrap = String.raw`(function () {
  if (!['ghestiroo.ir', 'www.ghestiroo.ir'].includes(window.location.hostname)) return;
  if (/^\/(admin|account|dashboard|checkout|login|register|forgot-password|reset-password|search-box-preview)(\/|$)/.test(window.location.pathname) || /\/(passengers|payment)(\/|$)/.test(window.location.pathname)) return;
  if (document.getElementById('ua-script-LJ90SJYo')) return;
!function (t, e, n) {
        t.yektanetAnalyticsObject = n, t[n] = t[n] || function () {
            t[n].q.push(arguments)
        }, t[n].q = t[n].q || [];
        var a = new Date, r = a.getFullYear().toString() + "0" + a.getMonth() + "0" + a.getDate() + "0" + a.getHours(),
            c = e.getElementsByTagName("script")[0], s = e.createElement("script");
        s.id = "ua-script-LJ90SJYo"; s.dataset.analyticsobject = n;
        s.async = 1; s.type = "text/javascript";
        s.src = "https://cdn.yektanet.com/rg_woebegone/scripts_v3/LJ90SJYo/rg.complete.js?v=" + r + "&ghestiroo_rev=20261103-manual-tags", c.parentNode.insertBefore(s, c)
    }(window, document, "yektanet");
})();`;

const estedad = localFont({
  src: "../node_modules/@fontsource-variable/estedad/files/estedad-arabic-wght-normal.woff2",
  variable: "--font-estedad",
  display: "swap",
  weight: "100 900",
  style: "normal",
  preload: true
});

const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  adjustFontFallback: false,
  display: "swap",
  weight: "100 900",
  style: "normal",
  preload: true
});

const interExtended = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2",
  variable: "--font-inter-ext",
  adjustFontFallback: false,
  display: "swap",
  weight: "100 900",
  style: "normal",
  preload: true
});

export const metadata: Metadata = {
  title: {
    default: "قسطی رو | سفرهای دنیا، قسطی مال شما",
    template: "%s | قسطی رو"
  },
  description: "تورهای سفر با پرداخت شفاف و امکان خرید اقساطی.",
  metadataBase: new URL(siteOrigin())
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html className={`${estedad.variable} ${inter.variable} ${interExtended.variable}`} lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <head>
        <script id="yektanet-bootstrap-LJ90SJYo" dangerouslySetInnerHTML={{ __html: yektanetBootstrap }} />
      </head>
      <body>
        <NavigationFeedback />
        <YektanetTracking />
        <GoogleAnalytics />
        <SitePresenceHeartbeat />
        <a className="skip-link" href="#main-content">پرش به محتوای اصلی</a>
        <ContactDetailsProvider>
        <SiteHeader />
        <PurchaseGuardProvider><main id="main-content">{children}</main></PurchaseGuardProvider>
        <SiteFooter />
        <MobileTravelNav />
        <SupportChat />
        </ContactDetailsProvider>
      </body>
    </html>
  );
}
