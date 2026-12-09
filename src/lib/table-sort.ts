export type SortDirection = "asc" | "desc" | "";

export function compareSortValues(aVal: unknown, bVal: unknown, dir: "asc" | "desc"): number {
  const mult = dir === "asc" ? 1 : -1;
  const aEmpty = aVal === null || aVal === undefined || aVal === "";
  const bEmpty = bVal === null || bVal === undefined || bVal === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof aVal === "boolean" || typeof bVal === "boolean") {
    return (Number(Boolean(aVal)) - Number(Boolean(bVal))) * mult;
  }

  if (typeof aVal === "number" && typeof bVal === "number") {
    return (aVal - bVal) * mult;
  }

  const aStr = Array.isArray(aVal) ? aVal.join(", ") : String(aVal).trim();
  const bStr = Array.isArray(bVal) ? bVal.join(", ") : String(bVal).trim();

  // Numeric string check (handles plain numbers cleanly without matching phone/dates accidentally)
  if (/^-?\d+(\.\d+)?$/.test(aStr) && /^-?\d+(\.\d+)?$/.test(bStr)) {
    return (Number(aStr) - Number(bStr)) * mult;
  }

  // ISO date / datetime check
  if (
    /^\d{4}-\d{2}-\d{2}/.test(aStr) &&
    /^\d{4}-\d{2}-\d{2}/.test(bStr)
  ) {
    const tA = Date.parse(aStr);
    const tB = Date.parse(bStr);
    if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
      return (tA - tB) * mult;
    }
  }

  return aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: "base" }) * mult;
}

export function sortRecords<T extends object>(
  rows: readonly T[],
  sortBy: string,
  sortDir: SortDirection
): T[] {
  if (!sortBy || !sortDir) return [...rows];
  return [...rows].sort((a, b) =>
    compareSortValues(
      (a as Record<string, unknown>)[sortBy],
      (b as Record<string, unknown>)[sortBy],
      sortDir
    )
  );
}
