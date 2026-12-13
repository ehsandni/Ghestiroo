import styles from "./buyer-contact-fields.module.css";

export type BuyerContact = { name: string; phone: string; address: string };

export function BuyerContactFields({ buyer, readOnly = false, errors }: { buyer: BuyerContact; readOnly?: boolean; errors?: Record<string, string> }) {
  const attributes = (name: string) => errors?.[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};
  const message = (name: string) => errors?.[name] && <small className={styles.error} id={`${name}-error`}>{errors[name]}</small>;
  return <fieldset className={styles.card}>
    <legend>اطلاعات خریدار</legend>
    <div className={styles.fields}>
      <label>نام کامل خریدار
        <input name="buyer_name" autoComplete="section-buyer name" maxLength={200} defaultValue={buyer.name} required={!readOnly} readOnly={readOnly} {...attributes("buyer_name")} />
        {message("buyer_name")}
      </label>
      <label>شماره همراه خریدار
        <input name="buyer_phone" type="tel" dir="ltr" autoComplete="section-buyer tel" pattern="\+?[0-9۰-۹٠-٩ ]{7,20}" maxLength={20} defaultValue={buyer.phone} required={!readOnly} readOnly={readOnly} {...attributes("buyer_phone")} />
        {message("buyer_phone")}
      </label>
      <label>نشانی
        <input name="buyer_address" autoComplete="section-buyer street-address" maxLength={500} defaultValue={buyer.address} required={!readOnly} readOnly={readOnly} {...attributes("buyer_address")} />
        {message("buyer_address")}
      </label>
    </div>
  </fieldset>;
}
