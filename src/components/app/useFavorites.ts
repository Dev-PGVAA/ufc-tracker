import { useSyncExternalStore } from "react";
import { getFavorites, subscribeFavorites } from "@/lib/favorites";

/** Reactive view of the followed-fighters set (shared across all components). */
export function useFavorites(): ReadonlySet<string> {
  return useSyncExternalStore(subscribeFavorites, getFavorites, getFavorites);
}
