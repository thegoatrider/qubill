export interface GstBreakdown {
  subtotalPaise: number;
  gstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
  isIntraState: boolean;
}

/**
 * Calculates Indian GST (CGST + SGST for intra-state, IGST for inter-state)
 * in integer paise to avoid floating-point rounding drift.
 */
export function calculateGstPaise(
  subtotalInMajorUnits: number,
  gstRatePercent: number = 18,
  sellerStateCode: string = "29",
  buyerStateCode: string = "29"
): GstBreakdown {
  const subtotalPaise = Math.max(0, Math.round(subtotalInMajorUnits * 100));
  const safeRate = Number.isFinite(gstRatePercent) && gstRatePercent >= 0 ? gstRatePercent : 18;
  const taxPaise = Math.round((subtotalPaise * safeRate) / 100);

  const normalizedSeller = sellerStateCode.trim();
  const normalizedBuyer = buyerStateCode.trim() || normalizedSeller;
  const isIntraState =
    normalizedSeller.length > 0 && normalizedSeller === normalizedBuyer;

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (isIntraState) {
    cgstPaise = Math.floor(taxPaise / 2);
    sgstPaise = taxPaise - cgstPaise;
  } else {
    igstPaise = taxPaise;
  }

  return {
    subtotalPaise,
    gstRatePercent: safeRate,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxPaise,
    totalPaise: subtotalPaise + taxPaise,
    isIntraState,
  };
}

export function generateInvoiceNumber(now: Date = new Date(), suffix?: string): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const randomPart =
    suffix ||
    String(Math.floor(100000 + Math.random() * 900000));
  return `INV-${year}${month}-${randomPart}`;
}

export function formatPaise(paise: number, currency: string = "INR"): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export const INDIAN_GST_STATES: ReadonlyArray<{ code: string; name: string }> = [
  { code: "01", name: "Jammu & Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra & Nagar Haveli and Daman & Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman & Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
];

export function getIndianStateName(code: string): string {
  const match = INDIAN_GST_STATES.find((s) => s.code === code.trim());
  return match ? `${match.name} (${match.code})` : code || "—";
}

export function isValidGstin(gstin: string): boolean {
  const cleaned = gstin.trim().toUpperCase();
  if (!cleaned) return true;
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleaned);
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num <= 0) return "Zero";
  let n = Math.floor(num);
  const parts: string[] = [];

  const crore = Math.floor(n / 10_000_000);
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} Crore`);
    n %= 10_000_000;
  }
  const lakh = Math.floor(n / 100_000);
  if (lakh > 0) {
    parts.push(`${twoDigitWords(lakh)} Lakh`);
    n %= 100_000;
  }
  const thousand = Math.floor(n / 1_000);
  if (thousand > 0) {
    parts.push(`${twoDigitWords(thousand)} Thousand`);
    n %= 1_000;
  }
  const hundred = Math.floor(n / 100);
  if (hundred > 0) {
    parts.push(`${ONES[hundred]} Hundred`);
    n %= 100;
  }
  if (n > 0) {
    parts.push(twoDigitWords(n));
  }

  return parts.join(" ");
}

export function paiseToIndianWords(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const rupees = Math.floor(safe / 100);
  const remPaise = safe % 100;
  const rupeePart = `Rupees ${integerToIndianWords(rupees)}`;
  if (remPaise === 0) {
    return `${rupeePart} Only`;
  }
  return `${rupeePart} and ${twoDigitWords(remPaise)} Paise Only`;
}
