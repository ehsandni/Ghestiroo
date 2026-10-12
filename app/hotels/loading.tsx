import styles from "./hotels.module.css";
export default function Loading() { return <div className={`${styles.page} ${styles.container}`}><div className={styles.empty} role="status"><h1>در حال دریافت هتل‌ها…</h1><p>قیمت‌ها و شرایط اقامت را آماده می‌کنیم.</p></div></div>; }
