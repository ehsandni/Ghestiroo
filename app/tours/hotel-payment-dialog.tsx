"use client";
import { useEffect, useRef, type ReactNode } from "react";
import s from "./hotel-packages.module.css";

export function HotelPaymentDialog({title,children,onClose,busy=false}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className={s.dialog} aria-label={`خرید · ${title}`} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <header><div><small>خرید</small><h2>{title}</h2></div><button type="button" aria-label="بستن" disabled={busy} onClick={onClose}>×</button></header>
    <div className={s.body}>{children}</div>
  </dialog>;
}
