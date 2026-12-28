// Prices and distances in the chosen language. Pass the t() from useT().

export function formatPrice(t, { price_min, price_max, currency, barter } = {}) {
  if (barter) return t("price.barter");
  const cur = currency || "EUR";
  if (price_min == null && price_max == null) return t("price.tbd");
  if (price_min != null && price_max != null) return t("price.range", { min: price_min, max: price_max, cur });
  if (price_min != null) return t("price.from", { min: price_min, cur });
  return t("price.upTo", { max: price_max, cur });
}

export function formatAway(t, km) {
  if (km == null) return null;
  if (km < 1) return t("dist.under1");
  return t("dist.km", { km: km < 10 ? km.toFixed(1) : Math.round(km) });
}

export function statusLabel(t, status) {
  const s = status || "open";
  const key = `status.${s}`;
  const text = t(key);
  return text === key ? s : text;
}
