import type { Metadata } from "next";
import { ClientOnly } from "@/components/ClientOnly";
import { DeckManager } from "@/games/one-piece/ui/DeckManager";

export const metadata: Metadata = { title: "Decks & Import · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <DeckManager />
    </ClientOnly>
  );
}
