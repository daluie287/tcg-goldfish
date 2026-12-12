import type { Metadata } from "next";
import { CatalogGate } from "@/components/CatalogGate";
import { ClientOnly } from "@/components/ClientOnly";
import { CurveLab } from "@/games/one-piece/ui/CurveLab";

export const metadata: Metadata = { title: "Opening Hand & Curve Lab · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CatalogGate game="one-piece">
        <CurveLab />
      </CatalogGate>
    </ClientOnly>
  );
}
