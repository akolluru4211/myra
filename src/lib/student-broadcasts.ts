export const broadcastArtwork = {
  myra: { label: "Myra teddy", src: "/images/myra-avatar.png" },
  interview: { label: "Myra interview practice", src: "/images/edworld-interview-practice.webp" },
  none: { label: "No image", src: null },
} as const;

export type BroadcastArtwork = keyof typeof broadcastArtwork;

export interface StudentBroadcast {
  id: string;
  title: string;
  message: string;
  artwork: BroadcastArtwork;
  popup: boolean;
  created_at: string;
  read: boolean;
}
