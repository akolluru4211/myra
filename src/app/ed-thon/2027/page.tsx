import EdThonPage from "../page";
import { eventUrl, eventDescription } from "../january";

export const dynamic = "force-dynamic";
const title = "EdThon 2027 | Free online hackathon";
const images = ["https://www.edworld.co.in/edthon-jan-2027.png"];
export const metadata = {
  title, description: eventDescription, alternates: { canonical: eventUrl },
  openGraph: { title, description: eventDescription, url: eventUrl, images },
  twitter: { card: "summary_large_image", title, description: eventDescription, images },
};

export default function JanuaryEvent({searchParams}:{searchParams:{invite?:string;status?:string}}) {
  return <EdThonPage searchParams={{...searchParams,event:"2027"}}/>;
}
