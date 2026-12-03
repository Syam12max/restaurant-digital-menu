import { useEffect, useMemo, useState } from 'react';
import { CartContext } from './cartContext';

const STORAGE_KEY = 'dineflow-cart-v1';
const IDEMPOTENCY_STORAGE_KEY = 'dineflow-checkout-idempotency';

function invalidateCheckoutKey() {
  try { window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY); } catch { /* Optional browser storage. */ }
}

function readCart() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item) => item && typeof item.foodId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99);
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(readCart);
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* Cart remains usable for this page session. */ }
  }, [items]);

  const value = useMemo(() => ({
    items,
    add(food) {
      if (!food.isAvailable) return;
      invalidateCheckoutKey();
      setItems((current) => {
        const found = current.find((item) => item.foodId === food._id);
        if (found) return current.map((item) => item.foodId === food._id ? { ...item, quantity: Math.min(99, item.quantity + 1) } : item);
        return [...current, {
          foodId: food._id,
          name: food.name,
          price: food.price,
          imageUrl: food.imageUrl || '',
          foodType: food.foodType || null,
          quantity: 1,
        }];
      });
    },
    setQuantity(foodId, quantity) {
      invalidateCheckoutKey();
      setItems((current) => quantity <= 0 ? current.filter((item) => item.foodId !== foodId) : current.map((item) => item.foodId === foodId ? { ...item, quantity: Math.min(99, quantity) } : item));
    },
    remove(foodId) { invalidateCheckoutKey(); setItems((current) => current.filter((item) => item.foodId !== foodId)); },
    clear() { invalidateCheckoutKey(); setItems([]); },
    replaceFromMenu(foods) {
      const byId = new Map(foods.map((food) => [food._id, food]));
      setItems((current) => current.map((item) => {
        const food = byId.get(item.foodId);
        return food ? { ...item, name: food.name, price: food.price, imageUrl: food.imageUrl || '', foodType: food.foodType || null, isAvailable: food.isAvailable } : { ...item, isAvailable: false, deleted: true };
      }));
    },
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
