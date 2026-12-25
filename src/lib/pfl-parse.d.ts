import type { MmaEvent } from "@/types";

export declare const PFL_ORIGIN: string;
export declare function parsePflListing(html: string, limit?: number): string[];
export declare function parsePflEventPage(
  html: string,
  url: string,
  now?: number
): MmaEvent | null;
export declare function enrichPflEvent(
  event: MmaEvent | null,
  smtBouts?: unknown[],
  fightCardHtml?: string
): MmaEvent | null;
