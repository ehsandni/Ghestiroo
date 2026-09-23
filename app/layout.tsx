import type { Metadata } from "next";
import "@fontsource-variable/estedad/wght.css";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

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
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <body>
        <a className="skip-link" href="#main-content">پرش به محتوای اصلی</a>
        <SiteHeader />
        <main id="main-content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
