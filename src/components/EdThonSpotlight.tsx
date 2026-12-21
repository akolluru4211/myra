"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import styles from "./EdThonSpotlight.module.css";

type Event = {title:string; poster:string; deadline:string};
const href = "/ed-thon/2027";
const key = "edthon-2027-seen";
const day = 86_400_000;

export default function EdThonSpotlight({popup=false,inline=true}:{popup?:boolean;inline?:boolean}) {
  const [event,setEvent]=useState<Event|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/edthon/featured",{signal:controller.signal})
      .then(r=>r.ok ? r.json() : null)
      .then(data=>{
        if(data?.poster && Date.parse(data.deadline)>Date.now()) setEvent(data);
      }).catch(()=>{/* The rest of the page remains usable offline. */});
    return ()=>controller.abort();
  },[]);

  useEffect(()=>{
    if(!event || !popup) return;
    const modal=dialog.current;
    const timer=window.setTimeout(()=>{
      if(!modal?.showModal || document.hidden || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') ||
        document.activeElement?.matches("input,textarea,[contenteditable=true]")) return;
      try {
        if(Date.now()-Number(localStorage.getItem(key))<day) return;
        modal.showModal();
        localStorage.setItem(key,String(Date.now()));
      } catch { /* The inline link is available even if storage is disabled. */ }
    },1200);
    return ()=>{window.clearTimeout(timer);modal?.close()};
  },[popup,event]);

  if(!event) return null;
  const poster=<Image width={1600} height={1200} unoptimized src={event.poster}
    alt="EdThon 2027 · 23–24 January · Online hackathon" />;
  return <>
    {inline && <Link className={styles.banner} href={href}>
      {poster}
      <span className={styles.copy}>
        <strong>{event.title}</strong>
        <span>23–24 Jan · 6 PM IST · Online</span>
        <span>₹49 per team · Teams of 1–4</span>
        <span className={styles.cta}>View event <ArrowUpRight size={18}/></span>
      </span>
    </Link>}
    {popup && <dialog ref={dialog} aria-label={event.title} className={styles.modal}
      onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close()}}>
      <div>
        <button type="button" className={styles.close} aria-label="Close EdThon announcement" onClick={()=>dialog.current?.close()}><X size={22}/></button>
        <Link href={href} onClick={()=>dialog.current?.close()}>
          {poster}
          <span className={styles.cta}>View event and register <ArrowUpRight size={18}/></span>
        </Link>
      </div>
    </dialog>}
  </>;
}
