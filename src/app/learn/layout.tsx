import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default function NonceLayout({ children }: { children: ReactNode }) {
  return children;
}
