import { z } from "zod";

export const firstNameSchema = z.string().trim().min(2, "نام را وارد کنید.").max(40)
  .regex(/^[^\u0000-\u001f\u007f]+$/, "نام معتبر وارد کنید.");
export const lastNameSchema = z.string().trim().min(2, "نام خانوادگی را وارد کنید.").max(40)
  .regex(/^[^\u0000-\u001f\u007f]+$/, "نام خانوادگی معتبر وارد کنید.");

/** Preserve each input's boundary, including multi-word Persian names. */
export function registrationNames(input: { firstName?: unknown; lastName?: unknown }) {
  const result = z.object({ firstName: firstNameSchema, lastName: lastNameSchema }).safeParse(input);
  if (!result.success) throw new Error("REGISTRATION_NAMES_REQUIRED");
  const { firstName, lastName } = result.data;
  return { firstName, lastName, name: `${firstName} ${lastName}` };
}
