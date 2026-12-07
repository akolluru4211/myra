import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import styles from "./FigmaAuthLayout.module.css";

interface FigmaAuthLayoutProps {
  children: ReactNode;
  signupHref?: string;
  title: string;
  subtitle: string;
  activeTab: "login" | "signup" | "reset";
}

const tabs = [
  { id: "signup", label: "Sign up", href: "/signup" },
  { id: "login", label: "Sign in", href: "/login" },
] as const;

export default function FigmaAuthLayout({ children, title, subtitle, activeTab, signupHref }: FigmaAuthLayoutProps) {
  return (
    <main className="grid min-h-svh w-full items-start bg-background text-foreground">
      <div className="min-w-0">
        <div className="mx-auto max-w-[34rem] px-6 pt-4 pb-8 sm:px-10">
          <div className="mx-auto w-full max-w-md">
            <div className={styles.brand}>
              <Image src="/images/edworld-mark.png" width={36} height={36} alt="" />
              <span>EdWorld Co.</span>
            </div>

            <nav aria-label="Account access" className={styles.tabs}>
              {tabs.map(({ id, label, href }) => (
                <Link
                  key={id}
                  href={id === "signup" && signupHref ? signupHref : href}
                  aria-current={activeTab === id ? "page" : undefined}
                  className={styles.tab}
                >
                  {label}
                </Link>
              ))}
            </nav>

            <div key={activeTab} className={styles.formSlide}>
              <header className="mb-7 space-y-2">
                <h1 className="font-display text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-tight tracking-tight text-neutral-950">{title}</h1>
                <p className="max-w-prose text-sm leading-relaxed text-neutral-600">{subtitle}</p>
              </header>

              {children}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
