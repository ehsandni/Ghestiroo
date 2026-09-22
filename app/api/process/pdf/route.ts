import { NextResponse } from "next/server";
import { join } from "node:path";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { readOutput, runProcessor, withTemporaryFile } from "@/lib/python-runner";

const schema = z.object({ title: z.string().min(1).max(160), lines: z.array(z.string().max(300)).min(1).max(60) });

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await getCurrentUser()) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "اطلاعات گزارش معتبر نیست." }, { status: 400 });
  try {
    const pdf = await withTemporaryFile("json", JSON.stringify(parsed.data), async (payloadPath, directory) => {
      const outputPath = join(directory, "report.pdf");
      await runProcessor(["generate-pdf", payloadPath, outputPath]);
      return readOutput(outputPath);
    });
    return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=ghestiroo-report.pdf" } });
  } catch {
    return NextResponse.json({ error: "تولید PDF ناموفق بود." }, { status: 422 });
  }
}
