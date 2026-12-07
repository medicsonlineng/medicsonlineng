export interface PrimaryCurrencyInfo {
  id: number;
  currency_name: string;
  currency_symbol: string;
  symbol?: string;
  currency_code: string;
  currency_position: string;
  no_of_decimal: number;
  thousand_separator: string;
  decimal_separator: string;
}

export const DEFAULT_NGN_CURRENCY: PrimaryCurrencyInfo = {
  id: 2,
  currency_name: "Nigerian Naira",
  currency_symbol: "₦",
  symbol: "₦",
  currency_code: "NGN",
  currency_position: "left",
  no_of_decimal: 2,
  thousand_separator: ",",
  decimal_separator: ".",
};

export function formatCurrencyAmount(
  amount: number | string | null | undefined,
  currency?: Pick<
    PrimaryCurrencyInfo,
    "currency_symbol" | "currency_position" | "no_of_decimal" | "thousand_separator" | "decimal_separator"
  > | null
): string {
  const cur = currency || DEFAULT_NGN_CURRENCY;
  const num = Number(amount || 0);
  const decimals = Number(cur.no_of_decimal ?? 2);
  const fixed = num.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const formattedInt = intPart.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    cur.thousand_separator || ","
  );
  const numberStr =
    decPart !== undefined
      ? `${formattedInt}${cur.decimal_separator || "."}${decPart}`
      : formattedInt;

  const sym = cur.currency_symbol || "₦";
  switch (cur.currency_position) {
    case "right":
      return `${numberStr}${sym}`;
    case "left_with_space":
      return `${sym} ${numberStr}`;
    case "right_with_space":
      return `${numberStr} ${sym}`;
    default:
      return `${sym}${numberStr}`;
  }
}
