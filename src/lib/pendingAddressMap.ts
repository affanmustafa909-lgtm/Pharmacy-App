export type PendingAddressMapResult = {
  latitude: number;
  longitude: number;
  street?: string;
  subCity?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  line?: string;
};

let pending: PendingAddressMapResult | null = null;

export function setPendingAddressMapResult(result: PendingAddressMapResult) {
  pending = result;
}

export function consumePendingAddressMapResult(): PendingAddressMapResult | null {
  const next = pending;
  pending = null;
  return next;
}
