import type { Metadata } from "next";
import { ClientOnly } from "@/components/ClientOnly";
import { CurveLab } from "@/games/fusion-world/ui/CurveLab";

export const metadata: Metadata = { title: "Curve Lab · Fusion World · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CurveLab />
    </ClientOnly>
  );
}
