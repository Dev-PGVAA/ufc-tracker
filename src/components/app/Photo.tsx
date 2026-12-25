import { useState } from "react";
import type { Fighter } from "@/types";
import { initials } from "@/lib/format";

type Corner = "red" | "blue";

const RING: Record<Corner, string> = {
  red: "from-blood/90 to-blood-deep/20",
  blue: "from-sky-400/90 to-sky-700/20",
};

/**
 * Fighter headshot with a graceful monogram fallback when a promotion photo is
 * missing or fails to load.
 */
export function Photo({
  fighter,
  corner,
  size = "md",
  dim = false,
  glow = false,
}: {
  fighter: Fighter;
  corner: Corner;
  size?: "md" | "lg" | "xl";
  dim?: boolean;
  glow?: boolean;
}) {
  // Key error state by URL so swapping fighters resets fallback cleanly.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [failedFlagSrc, setFailedFlagSrc] = useState<string | null>(null);
  const dims = {
    md: "h-12 w-12 text-base",
    lg: "h-20 w-20 text-xl",
    xl: "h-28 w-28 text-3xl sm:h-32 sm:w-32",
  }[size];

  const hasPhoto = Boolean(fighter.photo) && failedSrc !== fighter.photo;
  const hasFlag = Boolean(fighter.flag) && failedFlagSrc !== fighter.flag;

  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${dims}`}>
      <span
        className={`absolute inset-0 rounded-full bg-gradient-to-br ${RING[corner]} ${
          dim ? "opacity-30 saturate-0" : "opacity-90"
        } ${glow ? "shadow-glow" : ""}`}
      />
      <span className="absolute inset-[2px] overflow-hidden rounded-full bg-ink-900">
        {hasPhoto && (
          <img
            src={fighter.photo}
            alt={fighter.name}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(fighter.photo ?? null)}
            className={`h-full w-full scale-110 object-cover object-top ${
              dim ? "opacity-50 grayscale" : ""
            }`}
          />
        )}
      </span>
      {!hasPhoto && (
        <span
          className={`relative font-display tracking-wide ${
            dim ? "text-white/40" : "text-white"
          }`}
        >
          {initials(fighter.name)}
        </span>
      )}
      {hasFlag && (
        <img
          src={fighter.flag}
          alt={fighter.country ?? ""}
          loading="lazy"
          decoding="async"
          width={22}
          height={16}
          onError={() => setFailedFlagSrc(fighter.flag ?? null)}
          className="absolute -bottom-1 right-0 h-4 w-[22px] rounded-[2px] object-cover ring-2 ring-ink-900"
        />
      )}
    </span>
  );
}
