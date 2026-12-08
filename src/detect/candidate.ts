/** Raw fields one detection source found. Each source fills what it can. */
export interface Candidate {
  title: string | null;
  brand: string | null;
  gtin: string | null;
  mpn: string | null;
  category: string | null;
  price: number | null;
  /** ISO 4217 code as found on the page, upper case. null if not stated. */
  currency: string | null;
  imageUrl: string | null;
}

export function emptyCandidate(): Candidate {
  return {
    title: null,
    brand: null,
    gtin: null,
    mpn: null,
    category: null,
    price: null,
    currency: null,
    imageUrl: null,
  };
}
