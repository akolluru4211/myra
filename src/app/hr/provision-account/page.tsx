"use client";
import Link from "next/link";
import {useState} from "react";

export default function AssignEmployee(){
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 return <main className="max-w-xl mx-auto py-8 px-4 space-y-5">
 <Link href="/hr">← HR</Link>
 <h1 className="text-2xl font-semibold">Grant employee access</h1>
 <p>Choose an existing verified student account. This replaces student access with staff access, including the student directory and support tickets.</p>
 <form className="grid gap-5" onSubmit={async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const data=Object.fromEntries(new FormData(form));
  if(!confirm("Grant employee access to "+data.email+"?"))return;
  setBusy(true);
  try{
   const res=await fetch("/api/hr/provision-employee",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   const body=await res.json();
   setMessage(res.ok?"Employee access granted.":body.error);
   if(res.ok)form.reset();
  }catch{setMessage("Check the staff directory before retrying.")}
  finally{setBusy(false)}
 }}>
 {["email","department","designation"].map(k=><label key={k} className="capitalize">{k}<input type={k==="email"?"email":"text"} required maxLength={150} name={k} className="block w-full rounded-lg border p-3 bg-black"/></label>)}
 <button className="p-3 rounded-lg bg-amber-300 text-black" disabled={busy}>Grant employee access</button>
 <p role="status">{message}</p>
 </form></main>
}
