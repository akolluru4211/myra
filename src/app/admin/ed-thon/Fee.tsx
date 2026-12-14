"use client";

import { useState } from "react";

export default function Fee() {
  const [paid, setPaid] = useState(false);
  return <fieldset className="space-y-2">
    <legend className="text-sm font-medium">Entry fee</legend>
    <div className="flex gap-6">
      {["Free", "Paid"].map(option => <label key={option} className="flex min-h-11 items-center gap-2">
        <input type="radio" name="entry" value={option} checked={paid === (option === "Paid")}
          onChange={() => setPaid(option === "Paid")} />{option}
      </label>)}
    </div>
    {paid && <label className="block text-sm">Fee per student (₹)
      <input name="price" type="number" min="1" max="100000" step="0.01" required
        className="my-2 block w-full rounded-lg border bg-black px-3 py-2" />
      Each student gets a personal Razorpay link at registration.
    </label>}
  </fieldset>;
}
