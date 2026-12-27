export type CartDeliveryMode = "pickup" | "delivery";

export const CART_UNRESERVED_WARNING =
  "Les articles dans le panier ne sont pas réservés tant que le paiement final n'est pas validé.";

export interface CartDeliveryAddress {
  street?: string;
  number?: string;
  postal?: string;
  city?: string;
  country?: string;
}

export interface CartItem {
  id: string;
  _id?: string;
  cartItemKey?: string;
  name: string;
  price: number;
  quantity: number;
  stock?: number;
  image?: string;
  images?: string[];
  partnerId?: string;
  condition?: string;
  reference?: string;
  deliveryMode?: CartDeliveryMode;
  deliveryPrice?: number;
  deliveryDistanceKm?: number | null;
  deliveryAddress?: CartDeliveryAddress | null;
  deliveryLabel?: string;
}

function toSafeNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function getItemId(item: Partial<CartItem>): string {
  return String(item.id || item._id || "");
}

function buildCartItemKey(item: Partial<CartItem>): string {
  const baseId = getItemId(item);
  const mode = item.deliveryMode === "delivery" ? "delivery" : "pickup";
  const addrKey =
    mode === "delivery" && item.deliveryAddress
      ? [
          item.deliveryAddress.street || "",
          item.deliveryAddress.number || "",
          item.deliveryAddress.postal || "",
          item.deliveryAddress.city || "",
          item.deliveryAddress.country || "",
        ].join("|")
      : "pickup";
  return `${baseId}__${mode}__${addrKey}`;
}

function normalizeStock(stock: unknown): number | undefined {
  if (stock === undefined || stock === null || stock === "") return undefined;
  const num = Number(stock);
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : undefined;
}

export function getCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("cart");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const normalizedId = getItemId(item);
      const deliveryMode: CartDeliveryMode =
        item.deliveryMode === "delivery" ? "delivery" : "pickup";
      const safeStock = normalizeStock(item.stock);
      const rawQty =
        Math.max(1, Math.floor(toSafeNonNegativeNumber(item.quantity, 1))) ||
        1;
      const clampedQty =
        safeStock !== undefined && safeStock > 0
          ? Math.min(rawQty, safeStock)
          : rawQty;

      return {
        ...item,
        id: normalizedId,
        _id: item._id || normalizedId,
        cartItemKey:
          item.cartItemKey ||
          buildCartItemKey({ ...item, id: normalizedId, deliveryMode }),
        stock: safeStock,
        quantity: clampedQty,
        price: toSafeNonNegativeNumber(item.price, 0),
        deliveryMode,
        deliveryPrice:
          deliveryMode === "delivery"
            ? toSafeNonNegativeNumber(item.deliveryPrice, 0)
            : 0,
      };
    });
  } catch {
    return [];
  }
}

export function saveCart(cart: CartItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem("cart", JSON.stringify(cart));
  window.dispatchEvent(new Event("cart:updated"));
}

export function addToCart(
  item: Partial<CartItem> & { name: string; price: number }
): { ok: boolean; reason?: "out_of_stock" } {
  const safeStock = normalizeStock(item.stock);
  if (safeStock !== undefined && safeStock <= 0) {
    return { ok: false, reason: "out_of_stock" };
  }

  const cart = getCart();
  const normalizedId = getItemId(item);
  const deliveryMode: CartDeliveryMode =
    item.deliveryMode === "delivery" ? "delivery" : "pickup";
  const normalizedDeliveryPrice =
    deliveryMode === "delivery"
      ? toSafeNonNegativeNumber(item.deliveryPrice, 0)
      : 0;

  const key =
    item.cartItemKey ||
    buildCartItemKey({ ...item, id: normalizedId, deliveryMode });
  const qtyToAdd =
    Math.max(1, Math.floor(toSafeNonNegativeNumber(item.quantity, 1))) || 1;
  const maxStock =
    safeStock !== undefined && safeStock > 0 ? safeStock : undefined;

  const existing = cart.find(
    (i) => (i.cartItemKey || buildCartItemKey(i)) === key
  );

  if (existing) {
    const existingStock = normalizeStock(existing.stock);
    if (existingStock !== undefined && existingStock <= 0) {
      return { ok: false, reason: "out_of_stock" };
    }
    const effectiveMax =
      maxStock ??
      (existingStock !== undefined && existingStock > 0
        ? existingStock
        : undefined);
    const nextQty = existing.quantity + qtyToAdd;
    existing.quantity = effectiveMax ? Math.min(nextQty, effectiveMax) : nextQty;
    existing.deliveryMode = deliveryMode;

    if (safeStock !== undefined) existing.stock = safeStock;
    if (item.deliveryPrice !== undefined) {
      existing.deliveryPrice = normalizedDeliveryPrice;
    } else if (deliveryMode === "pickup") {
      existing.deliveryPrice = 0;
    }
    if (item.deliveryLabel !== undefined) existing.deliveryLabel = item.deliveryLabel;
    if (item.deliveryAddress !== undefined)
      existing.deliveryAddress = item.deliveryAddress;
    if (item.deliveryDistanceKm !== undefined) {
      existing.deliveryDistanceKm = item.deliveryDistanceKm;
    }
  } else {
    cart.push({
      ...item,
      id: normalizedId,
      _id: item._id || normalizedId,
      cartItemKey: key,
      stock: safeStock,
      quantity: maxStock ? Math.min(qtyToAdd, maxStock) : qtyToAdd,
      price: toSafeNonNegativeNumber(item.price, 0),
      deliveryMode,
      deliveryPrice: normalizedDeliveryPrice,
    });
  }

  saveCart(cart);
  return { ok: true };
}

export function removeFromCart(idOrKey: string) {
  const cart = getCart().filter(
    (i) => i.cartItemKey !== idOrKey && getItemId(i) !== idOrKey
  );
  saveCart(cart);
}

export function updateQuantity(idOrKey: string, qty: number) {
  if (qty <= 0) {
    removeFromCart(idOrKey);
    return;
  }
  const safeQty = Math.floor(toSafeNonNegativeNumber(qty, 1)) || 1;
  const cart = getCart().map((i) => {
    if (i.cartItemKey === idOrKey || getItemId(i) === idOrKey) {
      const safeStock = normalizeStock(i.stock);
      const maxStock =
        safeStock !== undefined && safeStock > 0 ? safeStock : undefined;
      return {
        ...i,
        quantity: maxStock ? Math.min(safeQty, maxStock) : safeQty,
      };
    }
    return i;
  });
  saveCart(cart);
}

export function getCartSubtotal(cart: CartItem[] = getCart()): number {
  return cart.reduce(
    (sum, item) =>
      sum +
      toSafeNonNegativeNumber(item.price, 0) *
        Math.max(1, toSafeNonNegativeNumber(item.quantity, 1)),
    0
  );
}

export function getCartDeliveryTotal(cart: CartItem[] = getCart()): number {
  return cart.reduce(
    (sum, item) =>
      sum +
      (item.deliveryMode === "delivery"
        ? toSafeNonNegativeNumber(item.deliveryPrice, 0)
        : 0),
    0
  );
}

export function getCartGrandTotal(cart: CartItem[] = getCart()): number {
  return getCartSubtotal(cart) + getCartDeliveryTotal(cart);
}

export function clearCart() {
  saveCart([]);
}

export type CartUnavailableReason =
  | "sold_out"
  | "inactive"
  | "insufficient_stock"
  | null;

export interface CartSyncItem extends CartItem {
  productId?: string;
  unavailable?: boolean;
  unavailableReason?: CartUnavailableReason;
  availableStock?: number;
}

const CART_OWNER_KEY = "cart_owner_id";

export function clearLocalCart() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("cart");
  Object.keys(localStorage)
    .filter((key) => key.startsWith("cart:"))
    .forEach((key) => localStorage.removeItem(key));
  window.dispatchEvent(new Event("cart:updated"));
}

export async function flushCartToServer(forceEmpty = false) {
  if (typeof window === "undefined") return;
  const items = getCart();
  try {
    await fetch("/api/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ items, forceEmpty }),
    });
  } catch {
    // ignore network/auth errors during logout flush
  }
}

export async function syncCartForUser(
  userId: string | null
): Promise<CartSyncItem[]> {
  if (typeof window === "undefined") return getCart();
  if (!userId) return getCart();

  const previousOwner = localStorage.getItem(CART_OWNER_KEY);
  if (previousOwner && previousOwner !== userId) {
    clearLocalCart();
  }
  localStorage.setItem(CART_OWNER_KEY, userId);

  try {
    const res = await fetch("/api/cart", { cache: "no-store" });
    if (!res.ok) return getCart();
    const data = await res.json();
    const serverItems: CartSyncItem[] = Array.isArray(data?.items)
      ? data.items.map((item: Record<string, unknown>) => {
          const normalizedId = String(item.productId || item.id || "");
          return {
            ...(item as unknown as CartItem),
            id: normalizedId,
            _id: String(item._id || normalizedId),
            quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
            price: toSafeNonNegativeNumber(item.price, 0),
            unavailable: Boolean(item.unavailable),
            unavailableReason:
              (item.unavailableReason as CartUnavailableReason) ?? null,
            availableStock:
              typeof item.availableStock === "number"
                ? item.availableStock
                : undefined,
          };
        })
      : [];

    const localItems = getCart();
    if (serverItems.length === 0 && localItems.length > 0) {
      await fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: localItems, forceEmpty: false }),
      });
      return localItems;
    }

    saveCart(serverItems);
    return serverItems;
  } catch {
    return getCart();
  }
}

export function clearCartOwner() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CART_OWNER_KEY);
}