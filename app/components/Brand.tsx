import Image from "next/image";
import { c21Brand } from "@/lib/branding";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Image
      src={c21Brand.logoPath}
      alt={c21Brand.name}
      width={4893}
      height={1824}
      priority
      className={compact ? "brand-logo brand-logo-compact" : "brand-logo"}
      sizes={compact ? "142px" : "190px"}
    />
  );
}
