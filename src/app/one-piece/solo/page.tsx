import type { Metadata } from "next";
import { ClientOnly } from "@/components/ClientOnly";
import { SoloGame } from "@/games/one-piece/ui/SoloGame";

export const metadata: Metadata = { title: "Solo Goldfish · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <SoloGame />
    </ClientOnly>
  );
}
