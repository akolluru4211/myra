"use client";

import type { MouseEvent, ReactNode } from "react";
import { useRef } from "react";
import styles from "./events.module.css";

const dialogId = "edthon-team-registration";

export function RegistrationLink({children, problem}: {children: ReactNode; problem?: string}) {
  function open(event: MouseEvent<HTMLAnchorElement>) {
    const dialog = document.getElementById(dialogId);
    if (!(dialog instanceof HTMLDialogElement) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const choice = dialog.querySelector<HTMLSelectElement>('select[name="problem"]');
    if (choice && problem) choice.value = problem;
    dialog.showModal();
  }
  return <a href="#registration" onClick={open}>{children}</a>;
}

export default function RegistrationDialog({children}: {children: ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className={styles.action} aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>Register your team</button>
    <dialog ref={dialog} id={dialogId} aria-labelledby="team-registration-title" className={styles.registrationDialog}>
      <header><h2 id="team-registration-title">Team registration</h2>
        <button type="button" onClick={()=>dialog.current?.close()}>Close</button>
      </header>
      <div className={styles.work}>{children}</div>
    </dialog>
  </>;
}
