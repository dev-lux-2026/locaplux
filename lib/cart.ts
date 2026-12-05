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

function getItemId(item: Partial<CartItem>): string {
  return String(item.id || item._id || "");
}

function buildCartItemKey(item: Partial<CartItem>): string {
  const baseId = getItemId(item);
  const mode = item.deliveryMode || "pickup";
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
    return parsed.map((item) => ({
      ...item,
      id: getItemId(item),
      cartItemKey: item.cartItemKey || buildCartItemKey(item),
      quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      price: Number(item.price) || 0,
      deliveryMode: item.deliveryMode === "delivery" ? "delivery" : "pickup",
      deliveryPrice:
        item.deliveryMode === "delivery" ? Number(item.deliveryPrice) || 0 : 0,
    }));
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
  const key =
    item.cartItemKey || buildCartItemKey({ ...item, id: normalizedId });
  const qtyToAdd = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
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

    if (maxStock !== undefined) existing.stock = maxStock;
    if (item.deliveryPrice != null) {
      existing.deliveryPrice =
        existing.deliveryMode === "delivery"
          ? Number(item.deliveryPrice) || 0
          : 0;
    }
    if (item.deliveryLabel) existing.deliveryLabel = item.deliveryLabel;
    if (item.deliveryAddress) existing.deliveryAddress = item.deliveryAddress;
  } else {
    cart.push({
      ...item,
      id: normalizedId,
      _id: item._id || normalizedId,
      cartItemKey: key,
      quantity: maxStock ? Math.min(qtyToAdd, maxStock) : qtyToAdd,
      price: Number(item.price) || 0,
      deliveryMode: item.deliveryMode === "delivery" ? "delivery" : "pickup",
      deliveryPrice:
        item.deliveryMode === "delivery" ? Number(item.deliveryPrice) || 0 : 0,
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
  const cart = getCart().map((i) => {
    if (i.cartItemKey === idOrKey || getItemId(i) === idOrKey) {
      const maxStock =
        typeof i.stock === "number" && i.stock > 0 ? i.stock : undefined;
      return {
        ...i,
        quantity: maxStock ? Math.min(qty, maxStock) : qty,
      };
    }
    return i;
  });
  saveCart(cart);
}

export function getCartSubtotal(cart: CartItem[] = getCart()): number {
  return cart.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );
}

export function getCartDeliveryTotal(cart: CartItem[] = getCart()): number {
  return cart.reduce(
    (sum, item) =>
      sum +
      (item.deliveryMode === "delivery" ? Number(item.deliveryPrice || 0) : 0),
    0
  );
}

export function getCartGrandTotal(cart: CartItem[] = getCart()): number {
  return getCartSubtotal(cart) + getCartDeliveryTotal(cart);
}

export function clearCart() {
  saveCart([]);
}