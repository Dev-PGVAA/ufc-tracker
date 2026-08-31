import type { MmaEvent } from "@/types";

export declare const UFC_ORIGIN: string;

/** Append the Drupal param that pins ufc.com content to English. */
export declare function englishUrl(url: string): string;

export interface UfcListingEntry {
  url: string;
  /** Card headline from /events, e.g. "Chimaev vs Strickland". */
  headline: string;
  /** Main-card unix timestamp (seconds), when the listing provides one. */
  timestamp?: number;
}

export declare function parseEventsListing(html: string): UfcListingEntry[];

export declare function parseUfcEventPage(
  html: string,
  url: string,
  listing?: Partial<UfcListingEntry>
): MmaEvent | null;
