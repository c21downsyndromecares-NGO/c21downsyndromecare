import Image from "next/image";
import { c21Brand } from "@/lib/branding";

export function Brand({ compact = false }: { compact?: boolean }) {
  const size = compact ? "brand-logo brand-logo-compact" : "brand-logo";
  const sizes = compact ? "142px" : "190px";
  return (
    <>
      <Image src={c21Brand.logoPath} alt={c21Brand.name} width={4893} height={1824} priority className={`${size} brand-logo-light`} sizes={sizes} />
      <Image src={c21Brand.darkLogoPath} alt="" aria-hidden="true" width={4893} height={1824} className={`${size} brand-logo-dark`} sizes={sizes} />
    </>
  );
}
