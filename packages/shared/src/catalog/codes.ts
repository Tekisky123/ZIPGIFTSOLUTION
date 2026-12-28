export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function generateSku(parts: {
  categoryCode?: string;
  productName: string;
  color?: string | null;
  size?: string | null;
  suffix?: string;
}): string {
  const clean = (s: string | null | undefined, len: number) =>
    (s ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, len);

  const cat = clean(parts.categoryCode, 3) || 'GFT';
  const prod = clean(parts.productName, 4) || 'ITEM';
  const col = clean(parts.color, 3);
  const siz = clean(parts.size, 3);
  const rand = parts.suffix ?? Math.random().toString(36).slice(2, 6).toUpperCase();

  return [cat, prod, col, siz, rand].filter(Boolean).join('-');
}

export function computeEan13CheckDigit(first12Digits: string): string {
  if (!/^\d{12}$/.test(first12Digits)) {
    throw new Error('EAN-13 base must be exactly 12 numeric digits');
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(first12Digits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

export function generateEan13(seedNumber?: number): string {
  // '890' is the GS1 India prefix
  const body = seedNumber !== undefined
    ? String(seedNumber).padStart(9, '0').slice(-9)
    : String(Math.floor(100000000 + Math.random() * 900000000));
  const base12 = `890${body}`;
  return `${base12}${computeEan13CheckDigit(base12)}`;
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  return computeEan13CheckDigit(code.slice(0, 12)) === code[12];
}

/**
 * Formats an atomic sequence number as a permanent Gift Solution SKU, e.g. GS-000001.
 */
export function formatSequentialGsSku(sequenceNumber: number): string {
  const safeNum = Math.max(1, Math.floor(sequenceNumber));
  return `GS-${String(safeNum).padStart(6, '0')}`;
}
