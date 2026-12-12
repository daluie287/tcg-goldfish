import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { VersusGame } from "@/games/fusion-world/ui/VersusGame";

export const metadata: Metadata = { title: "Two-Sided Self-Test · Fusion World · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="fusion-world">
        <VersusGame />
      </CatalogGate>
    </ClientOnly>
  );
}
