import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { readAuthBody, authError } from "@/lib/auth-request";
import { firstNameSchema, lastNameSchema } from "@/lib/person-name";
import { fileUserRepository } from "@/lib/user-repository";

const schema = z.object({ expectedUserId: z.string(), firstName: firstNameSchema, lastName: lastNameSchema });

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: "دوباره وارد حساب شوید." }, { status: 401 });
    const parsed = schema.safeParse(await readAuthBody(request));
    if (!parsed.success) return Response.json({ error: "نام و نام خانوادگی باید هر کدام بین ۲ تا ۴۰ نویسه باشند." }, { status: 400 });
    const { expectedUserId, firstName, lastName } = parsed.data;
    if (expectedUserId !== user.id || !await fileUserRepository.updateName(user.id, user.sessionVersion ?? 0, firstName, lastName))
      return Response.json({ error: "حساب فعال تغییر کرده است. صفحه را تازه‌سازی کنید." }, { status: 409 });
    return Response.json({ firstName, lastName });
  } catch (error) {
    const failure = authError(error);
    return Response.json({ error: failure.message }, { status: failure.status });
  }
}
