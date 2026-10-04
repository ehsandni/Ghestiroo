type IconName = "phone" | "clock" | "pin" | "arrow" | "arrow-down" | "external" | "copy" | "check" | "mail" | "whatsapp" | "instagram" | "building" | "navigation";

export function ContactIcon({ name }: { name: IconName }) {
  const paths = {
    phone: <path d="m8 3 2 5-2.5 2a15 15 0 0 0 6.5 6.5l2-2.5 5 2v3a2 2 0 0 1-2.2 2C9.6 20.3 3.7 14.4 3 5.2A2 2 0 0 1 5 3Z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    arrow: <path d="M20 12H4m6-6-6 6 6 6" />,
    "arrow-down": <path d="M12 4v16m-6-6 6 6 6-6" />,
    external: <path d="M7 17 17 7M7 7h10v10" />,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3 7 9 6 9-6" /></>,
    whatsapp: <><path d="M21 11.5a9 9 0 0 1-13.2 8L3 21l1.5-4.8A9 9 0 1 1 21 11.5Z" /><path d="m8.5 7 1.3 3-1.3 1a9 9 0 0 0 4.5 4l1-1.5 3 1.3c-.5 2-2 2.2-3.5 1.7A10 10 0 0 1 7.5 10C7 8.5 7.2 7.5 8.5 7Z" /></>,
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" /></>,
    building: <><path d="M4 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M2 21h20M9 21v-5h4v5M8 7h1m4 0h1M8 11h1m4 0h1" /></>,
    navigation: <path d="m21 3-7 18-3.5-7.5L3 10Z" />
  };

  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}
