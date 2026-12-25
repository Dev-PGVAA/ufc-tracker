import type { MmaEvent } from "../types";

export declare const RAF_ORIGIN: string;
export declare function parseRafSitemap(xml: string): string[];
export declare function parseRafDate(raw: string): string | undefined;
export declare function parseRafEventPage(html: string, url: string, now?: number): MmaEvent | null;
