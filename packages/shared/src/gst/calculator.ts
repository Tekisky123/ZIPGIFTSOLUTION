export interface GstLineInput {
  unitPrice: number;
  quantity: number;
  discountAmount?: number;
  gstRatePercent: number;
  isTaxInclusive: boolean;
  originStateCode: string;
  destinationStateCode: string;
}

export interface GstLineBreakdown {
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  lineTotal: number;
  isIntraState: boolean;
}

/**
 * Computes Indian GST breakdown using integer paise arithmetic
 * to eliminate IEEE-754 floating-point drift on monetary totals.
 */
export function calculateGstLine(input: GstLineInput): GstLineBreakdown {
  const toPaise = (rupees: number) => Math.round(rupees * 100);
  const toRupees = (paise: number) => Math.round(paise) / 100;

  const grossPaise = Math.round(toPaise(input.unitPrice) * input.quantity);
  const discountPaise = Math.min(toPaise(input.discountAmount ?? 0), grossPaise);
  const netPaise = grossPaise - discountPaise;
  const rate = input.gstRatePercent;
  const isIntraState = input.originStateCode === input.destinationStateCode;

  let taxablePaise: number;
  let totalTaxPaise: number;
  let lineTotalPaise: number;

  if (input.isTaxInclusive) {
    taxablePaise = Math.round((netPaise * 100) / (100 + rate));
    totalTaxPaise = netPaise - taxablePaise;
    lineTotalPaise = netPaise;
  } else {
    taxablePaise = netPaise;
    totalTaxPaise = Math.round((taxablePaise * rate) / 100);
    lineTotalPaise = taxablePaise + totalTaxPaise;
  }

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (isIntraState) {
    cgstPaise = Math.floor(totalTaxPaise / 2);
    sgstPaise = totalTaxPaise - cgstPaise;
  } else {
    igstPaise = totalTaxPaise;
  }

  return {
    grossAmount: toRupees(grossPaise),
    discountAmount: toRupees(discountPaise),
    taxableAmount: toRupees(taxablePaise),
    cgstAmount: toRupees(cgstPaise),
    sgstAmount: toRupees(sgstPaise),
    igstAmount: toRupees(igstPaise),
    totalTaxAmount: toRupees(totalTaxPaise),
    lineTotal: toRupees(lineTotalPaise),
    isIntraState,
  };
}
