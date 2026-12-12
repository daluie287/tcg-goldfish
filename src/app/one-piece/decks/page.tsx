import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { DeckManager } from "@/games/one-piece/ui/DeckManager";

export const metadata: Metadata = { title: "Decks & Import · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="one-piece">
        <DeckManager />
      </CatalogGate>
    </ClientOnly>
  );
}
