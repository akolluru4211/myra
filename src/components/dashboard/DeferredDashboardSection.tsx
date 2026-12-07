"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function DashboardSkeleton() {
  return (
    <div role="status" className="space-y-3 border-t border-blue-100 py-6">
      <span className="sr-only">Loading dashboard section</span>
      <div aria-hidden="true" className="h-5 w-1/3 rounded bg-blue-50 motion-safe:animate-pulse" />
      <div aria-hidden="true" className="h-16 w-full rounded bg-blue-50 motion-safe:animate-pulse" />
    </div>
  );
}

export default function DeferredDashboardSection({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!host.current || !("IntersectionObserver" in window)) {
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setReady(true);
        observer.disconnect();
      }
    }, { rootMargin: "350px" });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  return <div ref={host}>{ready ? children : <DashboardSkeleton />}</div>;
}
