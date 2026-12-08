export type CartDeliveryMode = "pickup" | "delivery";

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
      return {
        ...item,
        id: normalizedId,
        _id: item._id || normalizedId,
        cartItemKey:
          item.cartItemKey ||
          buildCartItemKey({ ...item, id: normalizedId, deliveryMode }),
        quantity:
          Math.max(1, Math.floor(toSafeNonNegativeNumber(item.quantity, 1))) ||
          1,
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
}

export function addToCart(
  item: Partial<CartItem> & { name: string; price: number }
) {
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
    typeof item.stock === "number" && item.stock > 0 ? item.stock : undefined;

  const existing = cart.find(
    (i) => (i.cartItemKey || buildCartItemKey(i)) === key
  );

  if (existing) {
    const effectiveMax =
      maxStock ??
      (typeof existing.stock === "number" && existing.stock > 0
        ? existing.stock
        : undefined);
    const nextQty = existing.quantity + qtyToAdd;
    existing.quantity = effectiveMax ? Math.min(nextQty, effectiveMax) : nextQty;
    existing.deliveryMode = deliveryMode;

    if (maxStock !== undefined) existing.stock = maxStock;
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
      quantity: maxStock ? Math.min(qtyToAdd, maxStock) : qtyToAdd,
      price: toSafeNonNegativeNumber(item.price, 0),
      deliveryMode,
      deliveryPrice: normalizedDeliveryPrice,
    });
  }

  saveCart(cart);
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
      const maxStock =
        typeof i.stock === "number" && i.stock > 0 ? i.stock : undefined;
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