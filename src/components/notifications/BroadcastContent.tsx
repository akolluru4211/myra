import Image from "next/image";
import { broadcastArtwork, type StudentBroadcast } from "@/lib/student-broadcasts";

export default function BroadcastContent({ announcement }: {
  announcement: Pick<StudentBroadcast, "artwork" | "title" | "message">;
}) {
  const image = broadcastArtwork[announcement.artwork];
  return (
    <div className="flex items-start gap-3">
      {image.src && <Image src={image.src} alt="" width={64} height={64} className="size-16 shrink-0 rounded-xl bg-blue-50 object-cover" />}
      <div className="min-w-0">
        <p className="font-semibold text-slate-950 [overflow-wrap:anywhere]">{announcement.title}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{announcement.message}</p>
      </div>
    </div>
  );
}
