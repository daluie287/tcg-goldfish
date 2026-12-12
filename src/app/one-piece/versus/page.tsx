import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { VersusGame } from "@/games/one-piece/ui/VersusGame";

export const metadata: Metadata = { title: "Play-vs-Self · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="one-piece">
        <VersusGame />
      </CatalogGate>
    </ClientOnly>
  );
}
