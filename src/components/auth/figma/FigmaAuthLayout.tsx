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
    <main className="grid min-h-svh w-full content-start bg-white lg:content-stretch text-neutral-950 selection:bg-neutral-900 selection:text-white lg:h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="relative hidden min-w-0 items-center justify-center overflow-hidden bg-[#edf4ff] lg:flex lg:h-svh lg:px-10">
        <div className="relative aspect-[8/9] w-20 overflow-hidden sm:w-28 lg:w-[min(86%,65svh,30rem)]">
          <div className="relative h-full w-[200%]">
            <Image
              src="/images/myra-auth.png"
              alt="Myra, the EdWorld bear, wearing a green hat and black hoodie"
              fill
              sizes="(min-width: 1024px) 840px, 1px"
              className="object-contain"
            />
          </div>
        </div>
      </aside>

      <div className="min-w-0 lg:h-svh lg:overflow-y-auto lg:overscroll-contain">
        <div className="mx-auto grid min-h-full max-w-[34rem] items-center px-5 py-5 sm:px-10 lg:py-12">
          <div className="mx-auto w-full max-w-md">

            <nav aria-label="Account access" className="mb-4 grid grid-cols-2 lg:mb-6 gap-1 rounded-xl border border-blue-100 bg-blue-50 p-1">
              {tabs.map(({ id, label, href }) => (
                <Link
                  key={id}
                  href={id === "signup" && signupHref ? signupHref : href}
                  aria-current={activeTab === id ? "page" : undefined}
                  className="flex min-h-12 items-center justify-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 aria-[current=page]:bg-blue-700 aria-[current=page]:text-white"
                >
                  {label}
                </Link>
              ))}
            </nav>

            <div key={activeTab} className={styles.formSlide}>
              <header className="mb-6 space-y-2">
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
