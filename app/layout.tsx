import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ContactDetailsProvider } from "@/components/contact-details-provider";
import { SupportChat } from "@/components/support-chat";
import { PurchaseGuardProvider } from "@/components/purchase-guard";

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
    default: "قسطی روو | سفرهای دنیا، قسطی مال شما",
    template: "%s | قسطی روو"
  },
  description: "تورهای سفر با پرداخت شفاف و امکان خرید اقساطی.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html className={`${estedad.variable} ${inter.variable} ${interExtended.variable}`} lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">پرش به محتوای اصلی</a>
        <ContactDetailsProvider>
        <SiteHeader />
        <PurchaseGuardProvider><main id="main-content">{children}</main></PurchaseGuardProvider>
        <SiteFooter />
        <SupportChat />
        </ContactDetailsProvider>
      </body>
    </html>
  );
}
