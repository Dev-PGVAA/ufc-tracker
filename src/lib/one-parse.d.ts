import type { MmaEvent } from "@/types";

export declare const ONE_ORIGIN: string;
export declare function parseOneListing(
  html: string,
  options?: { maxUpcoming?: number; maxPast?: number }
): string[];
export declare function parseOneEventPage(
  html: string,
  url: string,
  now?: number
): MmaEvent | null;
