// Suppress only stand-alone placeholders, never explanatory sentences or numeric values.
export function displayValue(text?: string | null) {
  const value = text?.trim() || "";
  return /^(?:[-–—]+|نامشخص|(?:اعلام|ثبت|مشخص)\s*نشده(?: است)?[.؟]?|n\/?a|null)$/i.test(value.replaceAll("\u200c"," ")) ? "" : value;
}
