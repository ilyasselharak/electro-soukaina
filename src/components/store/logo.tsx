import Image from "next/image";
import { cn } from "@/lib/utils";
import type { ImageAsset } from "@/lib/cloudinary";

/** Brand wordmark. Uses the uploaded logo from store settings when present. */
export function Logo({ logo, className, inverted }: { logo?: ImageAsset | null; className?: string; inverted?: boolean }) {
  if (logo?.url) {
    return (
      <Image
        src={logo.url}
        alt="Electro Soukaina"
        width={logo.width ?? 180}
        height={logo.height ?? 48}
        className={cn("h-9 w-auto object-contain", className)}
        priority
      />
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)} dir="ltr">
      {/* An "S" drawn as one current path between two terminals. */}
      <svg viewBox="0 0 40 40" className="size-8 shrink-0 sm:size-10" aria-hidden>
        <rect width="40" height="40" rx="13" className="fill-primary" />
        <path d="M27 12.5c-1.6-2.4-4.2-3.5-7.2-3.5-4 0-7 2.1-7 5.4 0 7.4 14.4 3.6 14.4 11.1 0 3.4-3.1 5.5-7.2 5.5-3.200 0-6-1.200-7.600-3.700" fill="none" stroke="#fff" strokeWidth="3.600" strokeLinecap="round" />
        <circle cx="27" cy="12.500" r="2.600" fill="#7cc4ff" />
        <circle cx="12.400" cy="27.300" r="2.600" fill="#7cc4ff" />
      </svg>
      <span className={cn("whitespace-nowrap text-[0.95rem] sm:text-[1.15rem] font-bold tracking-[-0.03em]", inverted ? "text-white" : "text-navy")}>
        Electro <span className="text-primary">Soukaina</span>
      </span>
    </span>
  );
}
