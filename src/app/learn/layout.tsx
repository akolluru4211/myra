import type { ReactNode } from "react";

export default function LearnLayout({ children }: { children: ReactNode }) {
  return <div className="edlearn-content">{children}</div>;
}
