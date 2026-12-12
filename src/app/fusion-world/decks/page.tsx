import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { DeckManager } from "@/games/fusion-world/ui/DeckManager";

export const metadata: Metadata = { title: "Decks · Fusion World · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="fusion-world">
        <DeckManager />
      </CatalogGate>
    </ClientOnly>
  );
}
