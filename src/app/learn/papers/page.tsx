import { HOSTED_RESEARCH_PAPERS } from "@/lib/learn/research-papers";
import ResearchLibraryPage from "./ResearchLibrary";

export default function ResearchPaperLibraryPage() {
  const papers = HOSTED_RESEARCH_PAPERS.map(({ url, ...paper }) => paper);
  return <ResearchLibraryPage papers={papers} />;
}
