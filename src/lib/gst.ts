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
