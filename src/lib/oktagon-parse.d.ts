import type { MmaEvent } from "@/types";

export declare const OKTAGON_ORIGIN: string;
export declare function parseOktagonListing(
  html: string,
  options?: { maxUpcoming?: number; maxPast?: number }
): string[];
export declare function parseOktagonEventPage(
  html: string,
  url: string,
  now?: number
): MmaEvent | null;
