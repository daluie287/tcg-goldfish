import type { Metadata } from "next";
import { ClientOnly } from "@/components/ClientOnly";
import { CurveLab } from "@/games/one-piece/ui/CurveLab";

export const metadata: Metadata = { title: "Opening Hand & Curve Lab · One Piece · TCG Goldfish" };

export default function Page() {
  return (
    <ClientOnly>
      <CurveLab />
    </ClientOnly>
  );
}
