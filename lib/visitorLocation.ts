export const DEFAULT_PICKUP_RADIUS_KM = 50;

export interface VisitorLocationZone {
  street: string;
  number: string;
  postal: string;
  city: string;
  country: string;
  lat?: number;
  lng?: number;
  /** Rayon max (en km) souhaité par l'acheteur pour le retrait en boutique (0 = sans limite). */
  radiusKm?: number;
  source?: "manual" | "account";
}

export interface TemporaryDeliveryAddress extends VisitorLocationZone {
  label?: string;
  source?: "manual" | "account";
}

const STORAGE_KEY = "locaplux_visitor_location_v1";
const TEMP_ADDRESS_STORAGE_KEY = "locaplux_temp_delivery_address_v1";

export const VISITOR_LOCATION_EVENT = "locaplux:location-updated";
export const VISITOR_TEMPORARY_ADDRESS_EVENT = "locaplux:temp-address-updated";

function normalizeAddress(
  input: Partial<TemporaryDeliveryAddress>
): TemporaryDeliveryAddress {
  const normalized: TemporaryDeliveryAddress = {
    street: input.street?.trim() || "",
    number: input.number?.trim() || "",
    postal: input.postal?.trim() || "",
    city: input.city?.trim() || "",
    country: input.country?.trim() || "Belgium",
  };

  if (typeof input.lat === "number" && Number.isFinite(input.lat)) {
    normalized.lat = input.lat;
  }
  if (typeof input.lng === "number" && Number.isFinite(input.lng)) {
    normalized.lng = input.lng;
  }
  if (typeof input.radiusKm === "number" && Number.isFinite(input.radiusKm) && input.radiusKm >= 0) {
    normalized.radiusKm = Math.round(input.radiusKm);
  }
  if (typeof input.label === "string" && input.label.trim()) {
    normalized.label = input.label.trim();
  }
  if (input.source === "manual" || input.source === "account") { normalized.source = input.source; }

  return normalized;
}

function readStorage(key: string): TemporaryDeliveryAddress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeAddress(parsed as Partial<TemporaryDeliveryAddress>);
  } catch {
    return null;
  }
}

function writeStorage(
  key: string,
  eventName: string,
  input: Partial<TemporaryDeliveryAddress> | null
): TemporaryDeliveryAddress | null {
  if (typeof window === "undefined") return null;
  if (!input) {
    clearStorage(key, eventName);
    return null;
  }

  const normalized = normalizeAddress(input);
  try {
    window.localStorage.setItem(key, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(eventName, { detail: normalized }));
  } catch {
    // Ignorer les erreurs de quota/stockage prive
  }
  return normalized;
}

function clearStorage(key: string, eventName: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
    window.dispatchEvent(new CustomEvent(eventName, { detail: null }));
  } catch {
    // Ignorer les erreurs de quota/stockage prive
  }
}

export function getVisitorLocation(): VisitorLocationZone | null {
  const value = readStorage(STORAGE_KEY);
  if (!value) return null;
  const { label: _ignored, ...zone } = value;
  return zone;
}

export function setVisitorLocation(
  input: Partial<VisitorLocationZone>
): VisitorLocationZone | null {
  const { label: _ignored, ...cleanInput } = input as TemporaryDeliveryAddress;
  const saved = writeStorage(STORAGE_KEY, VISITOR_LOCATION_EVENT, cleanInput);
  if (!saved) return null;
  const { label: _savedLabel, ...zone } = saved;
  return zone;
}

export function clearVisitorLocation() {
  clearStorage(STORAGE_KEY, VISITOR_LOCATION_EVENT);
}

export function getTemporaryDeliveryAddress(): TemporaryDeliveryAddress | null {
  return readStorage(TEMP_ADDRESS_STORAGE_KEY);
}

export function setTemporaryDeliveryAddress(
  input: Partial<TemporaryDeliveryAddress> | null
): TemporaryDeliveryAddress | null {
  return writeStorage(
    TEMP_ADDRESS_STORAGE_KEY,
    VISITOR_TEMPORARY_ADDRESS_EVENT,
    input
  );
}

export function clearTemporaryDeliveryAddress() {
  clearStorage(TEMP_ADDRESS_STORAGE_KEY, VISITOR_TEMPORARY_ADDRESS_EVENT);
}

export interface AccountLocationInput {
  street?: string | null;
  number?: string | null;
  postal?: string | null;
  city?: string | null;
  country?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export function syncAccountLocationToVisitorZone(
  account: AccountLocationInput | null | undefined
): VisitorLocationZone | null {
  if (typeof window === "undefined" || !account) return null;

  const hasAddress = Boolean(
    account.postal?.trim() || account.city?.trim() || account.country?.trim()
  );
  if (!hasAddress) return null;

  const existing = readStorage(STORAGE_KEY);
  if (existing && existing.source !== "account") {
    return existing;
  }

  const nextZone: VisitorLocationZone = {
    street: account.street?.trim() || "",
    number: account.number?.trim() || "",
    postal: account.postal?.trim() || "",
    city: account.city?.trim() || "",
    country: account.country?.trim() || "",
    source: "account",
  };

  if (typeof account.lat === "number" && Number.isFinite(account.lat)) {
    nextZone.lat = account.lat;
  }
  if (typeof account.lng === "number" && Number.isFinite(account.lng)) {
    nextZone.lng = account.lng;
  }
  if (existing && typeof existing.radiusKm === "number") {
    nextZone.radiusKm = existing.radiusKm;
  }

  return writeStorage(STORAGE_KEY, VISITOR_LOCATION_EVENT, nextZone);
}

export function clearAccountLocationIfSourceAccount(): void {
  if (typeof window === "undefined") return;
  const existing = readStorage(STORAGE_KEY);
  if (existing?.source === "account") {
    clearStorage(STORAGE_KEY, VISITOR_LOCATION_EVENT);
  }
}
