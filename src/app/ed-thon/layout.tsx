import type { ReactNode } from "react";
import Image from "next/image";
import "@/styles/edthon-controls.css";

const features = [
  ["EdLearn", "/learn"],
  ["EdBuild", "/edbuild"],
  ["Career Passport", "/ed-thon/career"],
  ["Résumé builder", "/resumes"],
  ["Mock interviews", "/interviews"],
  ["Jobs", "/jobs"],
];

export default function Layout({ children }: { children: ReactNode }) {
  return <div className="edthon-workspace">
    {children}
    <footer className="edthon-footer">
      <a className="edthon-footer-brand" href="https://www.edworld.co.in">
        <Image src="/logo.png" width={40} height={40} alt="" />
        <span>EdWorld Co.</span>
      </a>
      <nav aria-labelledby="edthon-footer-features">
        <h2 id="edthon-footer-features">Student features</h2>
        <ul>{features.map(([label, path]) =>
          <li key={path}><a href={"https://www.edworld.co.in" + path}>{label}</a></li>
        )}</ul>
      </nav>
    </footer>
  </div>;
}
