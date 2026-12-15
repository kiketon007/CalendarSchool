/** Tramo de precio del comedor: desde `effectiveFrom` cada día cuesta `priceCents`. */
export interface PriceTier {
  effectiveFrom: string;
  priceCents: number;
}

/**
 * El precio de un día: el del tramo con el mayor `effectiveFrom` menor o igual que la fecha, o `null` si
 * todavía no ha empezado ningún tramo. Es la misma regla del servidor.
 */
export function priceOn(prices: readonly PriceTier[], date: string): number | null {
  let found: PriceTier | undefined;
  for (const tier of prices) {
    if (
      tier.effectiveFrom <= date &&
      (found === undefined || tier.effectiveFrom >= found.effectiveFrom)
    ) {
      found = tier;
    }
  }
  return found?.priceCents ?? null;
}
