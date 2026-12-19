import type { ReactNode } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { PaymentEstimate } from "@/components/payment-choice";
import { appConfig } from "@/lib/config";
import styles from "@/app/flights/flights.module.css";

type Stop = { time?: string; city: string; station: string; note?: string };
type Props = {
  id: string;
  label: string;
  highlighted: boolean;
  carrier: { title: string; logo: string; details?: string };
  icon: ReactNode;
  status: string;
  departure: { date: string; label: string };
  origin: Stop;
  destination: Stop;
  duration: string;
  facts: string[];
  payment: { cash?: number; interestBps?: number; currency?: string; months: number; upfront: number; cashLabel?: string };
  action: { label: string; disabled: boolean; select: () => void; inquiryOnly?: boolean };
  details: { label: string; open: () => void };
};

function TicketStop({ stop }: { stop: Stop }) {
  return <div><strong dir="ltr">{stop.time || "—"}</strong><span>{stop.city}</span><small>{stop.station}</small>{stop.note && <small>{stop.note}</small>}</div>;
}

export function GroundTicketCard({ id, label, highlighted, carrier, icon, status, departure, origin, destination, duration, facts, payment, action, details }: Props) {
  return <article id={id} tabIndex={-1} data-highlighted={highlighted || undefined} className={styles.card} aria-label={label}>
    <div className={styles.cardMain}>
      <div data-ticket-journey className={styles.flightInfo}>
        <div className={styles.carrierRow}>
          <div className={styles.carrier}>
            <CompanyLogo src={carrier.logo} name={carrier.title} className={styles.carrierIcon} fallback={icon} />
            <div><h3>{carrier.title}</h3>{carrier.details && <span>{carrier.details}</span>}</div>
          </div>
          <span className={styles.tripBadge}>{status}</span>
        </div>
        <div className={styles.leg}>
          <div className={styles.legHeading}><span>مسیر سفر</span><time dateTime={departure.date}>{departure.label}</time></div>
          <div className={styles.route}>
            <TicketStop stop={origin} />
            <div className={styles.routePath} data-ground-route><small>{duration}</small><span aria-hidden="true"><i />{icon}<i /></span></div>
            <TicketStop stop={destination} />
          </div>
        </div>
        {facts.length > 0 && <div className={styles.flightFacts}>{facts.map((fact, index) => <span key={index}>{fact}</span>)}</div>}
      </div>
      <div className={styles.payment}>
        {payment.cashLabel && <small className={styles.cashFare}>{payment.cashLabel}</small>}
        <PaymentEstimate cash={payment.cash} interestBps={payment.interestBps} currency={payment.currency} months={payment.months} upfront={payment.upfront} variant="ticket"
          action={action.inquiryOnly
            ? <a className={styles.primary} href={"tel:" + appConfig.supportPhoneE164}>تماس برای استعلام</a>
            : <button type="button" className={styles.primary} disabled={action.disabled} onClick={action.select}>{action.label}</button>} />
      </div>
    </div>
    <button className={styles.cardDetails} type="button" aria-haspopup="dialog" onClick={details.open}>
      <span>{details.label}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
  </article>;
}
