import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { CurveLab } from "@/games/fusion-world/ui/CurveLab";

export const metadata: Metadata = { title: "Curve Lab · Fusion World · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="fusion-world">
        <CurveLab />
      </CatalogGate>
    </ClientOnly>
  );
}
