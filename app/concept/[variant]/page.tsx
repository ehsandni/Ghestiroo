import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConceptHome, type HomeVisualVariant } from "@/components/concept-home";

const variants: HomeVisualVariant[] = ["premium-vibrant", "luxury-minimal"];

export function generateStaticParams() {
  return variants.map((variant) => ({ variant }));
}

export async function generateMetadata({ params }: { params: Promise<{ variant: string }> }): Promise<Metadata> {
  const { variant } = await params;
  return { title: variant === "premium-vibrant" ? "کانسپت پرمیوم و زنده" : "کانسپت لوکس و مینیمال" };
}

export default async function ConceptVariantPage({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (!variants.includes(variant as HomeVisualVariant)) notFound();
  return <ConceptHome variant={variant as HomeVisualVariant} />;
}
