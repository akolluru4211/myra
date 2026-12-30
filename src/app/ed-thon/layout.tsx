import type { ReactNode } from "react";
import "@/styles/edthon-controls.css";

export default function Layout({ children }: { children: ReactNode }) {
  return <div className="edthon-workspace">{children}</div>;
}
