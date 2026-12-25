import type { MmaEvent } from "@/types";

export declare const BKFC_ORIGIN: string;
export declare const BKFC_STATS_ORIGIN: string;
export declare function parseBkfcListing(html: string, limit?: number): string[];
export declare function extractBkfcStatsUrl(html: string): string | null;
export declare function parseBkfcEventPage(
  html: string,
  url: string,
  statsJson?: Record<string, unknown> | null,
  now?: number
): MmaEvent | null;
