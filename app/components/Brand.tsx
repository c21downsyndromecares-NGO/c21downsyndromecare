import Image from "next/image";
import { c21Brand } from "@/lib/branding";

export function Brand({ compact = false, footer = false, onDark = footer }: { compact?: boolean; footer?: boolean; onDark?: boolean }) {
  const width = footer ? "w-[185px]" : compact ? "w-[142px]" : "w-[190px] max-[1024px]:w-40 max-[768px]:w-[142px] max-[381px]:w-[120px]";
  const sizes = footer ? "185px" : compact ? "142px" : "190px";
  const base = `h-auto ${width}`;
  // Any blue/dark surface (the footer today) uses the transparent blue-wordmark logo in every theme; pass onDark there.
  if (onDark) return <Image src={c21Brand.darkLogoPath} alt={c21Brand.name} width={4893} height={1824} className={`brand-logo brand-logo-dark block ${base} bg-transparent!`} sizes={sizes} />;
  return (
    <>
      <Image src={c21Brand.logoPath} alt={c21Brand.name} width={4893} height={1824} priority className={`brand-logo brand-logo-light block ${base} [[data-theme=dark]_&]:hidden`} sizes={sizes} />
      <Image src={c21Brand.darkLogoPath} alt="" aria-hidden="true" width={4893} height={1824} className={`brand-logo brand-logo-dark hidden ${base} bg-transparent! [[data-theme=dark]_&]:block`} sizes={sizes} />
    </>
  );
}
