export function accountName(name: string) {
  const normalized = name.replace(/[\s\u200c]+/g, "");
  return /^(مسافر|کاربر)قسطیروو?$/.test(normalized) ? "" : name;
}
