/** Financial endpoints must never surface proxy HTML or a JSON parser error to customers. */
export async function readFinanceResponse<T>(response: Response): Promise<T> {
  if (response.status === 413) throw new Error("حجم مدارک بیش از حد مجاز است؛ هر فایل حداکثر ۸ و مجموع ارسال حداکثر ۱۰ مگابایت باشد.");
  if (response.status === 401) return { detail: "نشست شما پایان یافته است؛ دوباره وارد حساب شوید." } as T;
  try {
    const result: unknown = await response.json();
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error();
    return result as T;
  } catch {
    throw new Error("پاسخ معتبر از بخش خرید دریافت نشد؛ اطلاعات فرم حفظ شده است. دوباره تلاش کنید.");
  }
}

export function validateFinanceFiles(body: FormData): void {
  let size = 0;
  for (const value of body.values()) {
    if (typeof value === "string") { size += new TextEncoder().encode(value).byteLength; continue; }
    if (value.size > 8 * 1024 * 1024) throw new Error("حجم هر فایل مدرک باید حداکثر ۸ مگابایت باشد.");
    size += value.size;
  }
  if (size > 10 * 1024 * 1024) throw new Error("مجموع مدارک این ارسال باید حداکثر ۱۰ مگابایت باشد.");
}
