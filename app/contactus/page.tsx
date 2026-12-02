import { RecruitmentForm } from "../contact/recruitment/form";

export const metadata = { title: "فرم استخدام قسطی‌رو" };

export default async function RecruitmentPage() {
  return <main dir="rtl" style={{ maxWidth: "56rem", margin: "2rem auto", padding: "0 1rem" }}>
    <h1>فرم درخواست همکاری</h1>
    <RecruitmentForm plans={await recruitmentPlans()} />
  </main>;
}

async function recruitmentPlans(): Promise<{id:string;title:string}[]> {
  try {
    const response = await fetch(new URL("/internal/recruitment/plans",process.env.ADMIN_API_ORIGIN),{cache:"no-store",signal:AbortSignal.timeout(10000)});
    if(response.ok) return (await response.json()).plans ?? [];
  } catch {}
  return [];
}