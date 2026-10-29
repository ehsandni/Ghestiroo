import { expect, it } from "vitest";
import { readFinanceResponse, validateFinanceFiles } from "@/lib/finance-response";
import { storedISODate, calendarDate } from "@/app/account/birth-date-calendar";

it("turns an HTML 413 into a useful upload message", async () => {
  await expect(readFinanceResponse(new Response("<html>413</html>", {status:413}))).rejects.toThrow("۱۰ مگابایت");
});
it("never exposes proxy HTML or JSON syntax errors", async () => {
  await expect(readFinanceResponse(new Response("<html>Bad gateway</html>", {status:502}))).rejects.toThrow("پاسخ معتبر");
  await expect(readFinanceResponse(new Response("null"))).rejects.toThrow("پاسخ معتبر");
});
it("preserves expired-session handling even for a non-JSON response", async () => {
  await expect(readFinanceResponse(new Response("login", {status:401}))).resolves.toHaveProperty("detail");
});
it("accepts a two MiB document and rejects individual/combined limits before upload", () => {
  const body = new FormData();
  body.set("document_0", new Blob([new Uint8Array(2*1024*1024)]), "test.pdf");
  expect(() => validateFinanceFiles(body)).not.toThrow();
  body.set("document_1",new Blob([new Uint8Array(9*1024*1024)]),"large.pdf");
  expect(() => validateFinanceFiles(body)).toThrow("۸ مگابایت");
  body.set("document_1",new Blob([new Uint8Array(7*1024*1024)]),"second.pdf");
  body.set("document_2",new Blob([new Uint8Array(2*1024*1024)]),"third.pdf");
  expect(() => validateFinanceFiles(body)).toThrow("۱۰ مگابایت");
});
it("round-trips ISO dates without interpreting a Persian year as Gregorian", () => {
  expect(calendarDate(storedISODate("1990-01-01")!,"persian")).toEqual({year:1368,month:10,day:11});
  expect(storedISODate("2032-02-29")?.toISOString().slice(0,10)).toBe("2032-02-29");
  expect(storedISODate("2031-02-29")).toBeNull();
  expect(storedISODate("1368/10/11")).toBeNull();
});
