import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { SoloGame } from "@/games/fusion-world/ui/SoloGame";

export const metadata: Metadata = { title: "Solo Goldfish · Fusion World · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="fusion-world">
        <SoloGame />
      </CatalogGate>
    </ClientOnly>
  );
}
