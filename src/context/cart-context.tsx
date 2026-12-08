"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { CartItem, Product, ProductVariant } from "@/types/ecommerce";

interface CartContextType {
  cart: CartItem[];
  addToCart: (product: Product, variant: ProductVariant, quantity?: number) => void;
  removeFromCart: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const MAX_INLINE_IMAGE_CHARS = 32_000;

function sanitizeCartImage(img?: string): string {
  if (!img || typeof img !== "string") return "/placeholder.png";
  if (img.startsWith("data:") && img.length > MAX_INLINE_IMAGE_CHARS) {
    return "/placeholder.png";
  }
  return img;
}

function slimProductForCart(product: Product, variant: ProductVariant): Product {
  const firstImage = sanitizeCartImage(product.images?.[0]);
  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    brand_id: product.brand_id,
    brand_name: product.brand_name,
    category_id: product.category_id,
    category_slug: product.category_slug,
    category_name: product.category_name,
    description: "",
    features: [],
    specs: {},
    images: firstImage ? [firstImage] : [],
    base_price: product.base_price,
    featured: product.featured,
    best_seller: product.best_seller,
    new_arrival: product.new_arrival,
    variants: [variant],
    created_at: product.created_at,
  };
}

function safeSaveCart(items: CartItem[]) {
  if (typeof window === "undefined") return;
  const slimmed = items.map((item) => ({
    ...item,
    product: slimProductForCart(item.product, item.selected_variant),
  }));
  const serialized = JSON.stringify(slimmed);

  try {
    localStorage.setItem("techhub_cart", serialized);
  } catch (err) {
    // QuotaExceededError recovery: evict bulky product cache and retry so cart NEVER crashes the app
    try {
      localStorage.removeItem("techhub_custom_products");
      localStorage.setItem("techhub_cart", serialized);
    } catch (retryErr) {
      console.warn("[CartContext] Unable to persist cart to localStorage:", retryErr);
    }
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load cart from localStorage on mount
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem("techhub_cart");
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) {
          setCart(
            parsed.map((item: CartItem) => ({
              ...item,
              product: slimProductForCart(item.product, item.selected_variant),
            }))
          );
        }
      }
    } catch (e) {
      console.error("Failed to parse cart from storage", e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Save cart to localStorage safely
  useEffect(() => {
    if (isLoaded) {
      safeSaveCart(cart);
    }
  }, [cart, isLoaded]);

  const addToCart = (product: Product, variant: ProductVariant, quantity: number = 1) => {
    if (!product || !variant) return;
    const rawStock = Number(variant.stock_quantity);
    const maxStock = isNaN(rawStock) || rawStock <= 0 ? 99 : rawStock;
    const safeQty = Math.max(1, Math.min(Number(quantity) || 1, maxStock));
    const leanProduct = slimProductForCart(product, variant);

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(
        (item) => item.variant_id === variant.id
      );

      if (existingIndex > -1) {
        const updated = [...prevCart];
        const currentQty = Number(updated[existingIndex].quantity) || 1;
        const newQty = currentQty + safeQty;
        updated[existingIndex] = {
          ...updated[existingIndex],
          product: leanProduct,
          selected_variant: variant,
          quantity: Math.min(newQty, maxStock),
        };
        return updated;
      } else {
        return [
          ...prevCart,
          {
            variant_id: variant.id,
            product: leanProduct,
            selected_variant: variant,
            quantity: safeQty,
          },
        ];
      }
    });
    setIsCartOpen(true);
  };

  const removeFromCart = (variantId: string) => {
    setCart((prev) => prev.filter((item) => item.variant_id !== variantId));
  };

  const updateQuantity = (variantId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(variantId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.variant_id === variantId) {
          const validQty = Math.min(quantity, item.selected_variant.stock_quantity);
          return { ...item, quantity: validQty };
        }
        return item;
      })
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);

  const subtotal = cart.reduce(
    (total, item) => total + item.selected_variant.price * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        itemCount,
        subtotal,
        isCartOpen,
        setIsCartOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
