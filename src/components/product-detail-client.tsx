"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Product, ProductVariant } from "@/types/ecommerce";
import { formatGHS, getConditionBadge } from "@/lib/utils";
import { useCart } from "@/context/cart-context";
import { ProductReviews } from "@/components/product-reviews";
import { ProductCard } from "@/components/product-card";
import { toggleWishlist, isItemInWishlist } from "@/lib/customer-store";
import { getStoredProducts, syncCatalogFromCloud } from "@/lib/catalog-store";
import {
  ShieldCheck,
  Truck,
  Store,
  BatteryCharging,
  CheckCircle2,
  Plus,
  Minus,
  MessageCircle,
  Share2,
  ArrowLeft,
  ArrowRight,
  Heart,
  ShoppingBag,
  Star,
} from "lucide-react";

export function ProductDetailClient({
  product,
  relatedProducts = [],
}: {
  product: Product;
  relatedProducts?: Product[];
}) {
  const getFallbackVariant = (p: Product): ProductVariant =>
    p.variants?.[0] || {
      id: `${p.id}-default`,
      product_id: p.id,
      sku: `${p.slug}-DEFAULT`,
      condition: "brand_new",
      color: "Default",
      color_hex: "#171717",
      warranty_months: 12,
      price: p.base_price,
      stock_quantity: 5,
    };

  const [currentProduct, setCurrentProduct] = useState<Product>(product);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(
    getFallbackVariant(product)
  );
  const [selectedImage, setSelectedImage] = useState<string>(
    product.images[0] || ""
  );
  const [quantity, setQuantity] = useState<number>(1);
  const { addToCart } = useCart();

  const conditionBadge = getConditionBadge(selectedVariant.condition);
  const hasBatteryHealth =
    Boolean(selectedVariant?.battery_health && selectedVariant.battery_health.trim()) &&
    selectedVariant.battery_health!.trim().toLowerCase() !== "n/a" &&
    selectedVariant.battery_health!.trim().toLowerCase() !== "none" &&
    selectedVariant.condition !== "brand_new";
  const [isLiked, setIsLiked] = useState(false);
  const isOutOfStock = Boolean(
    selectedVariant &&
    selectedVariant.stock_quantity !== undefined &&
    selectedVariant.stock_quantity !== null &&
    Number(selectedVariant.stock_quantity) <= 0
  );

  // Sync latest product price, variants, images & details from catalog store & cloud
  React.useEffect(() => {
    const syncCurrentProduct = () => {
      const stored = getStoredProducts();
      const match = stored.find((p) => p.id === product.id || p.slug === product.slug);
      if (match) {
        setCurrentProduct(match);
        setSelectedVariant((prev) => {
          const variants = match.variants || [];
          if (variants.length === 0) return getFallbackVariant(match);
          const sameVariant =
            variants.find((v) => v.id === prev.id || (v.sku && v.sku === prev.sku)) ||
            variants.find(
              (v) =>
                v.storage === prev.storage &&
                v.color?.toLowerCase() === prev.color?.toLowerCase()
            ) ||
            variants[0];
          return sameVariant;
        });
        setSelectedImage((prevImg) => {
          if (match.images && match.images.length > 0 && !match.images.includes(prevImg)) {
            return match.images[0];
          }
          return prevImg;
        });
      }
    };

    syncCurrentProduct();
    syncCatalogFromCloud(true).then(() => syncCurrentProduct());
    window.addEventListener("catalog_updated", syncCurrentProduct);
    window.addEventListener("storage", syncCurrentProduct);
    return () => {
      window.removeEventListener("catalog_updated", syncCurrentProduct);
      window.removeEventListener("storage", syncCurrentProduct);
    };
  }, [product.id, product.slug]);

  // Available unique storages for this product
  const availableStorages = Array.from(
    new Set((currentProduct.variants || []).map((v) => v.storage).filter(Boolean))
  ) as string[];

  // Available unique colors for this product
  const availableColors = Array.from(
    new Set((currentProduct.variants || []).map((v) => v.color).filter(Boolean))
  ) as string[];

  React.useEffect(() => {
    setIsLiked(isItemInWishlist(currentProduct.id));
    const handleUpdate = () => setIsLiked(isItemInWishlist(currentProduct.id));
    window.addEventListener("wishlist_updated", handleUpdate);
    return () => window.removeEventListener("wishlist_updated", handleUpdate);
  }, [currentProduct.id]);

  const handleSelectStorage = (opt: string) => {
    // 1. Find variant matching both this storage and the current color
    let matched = (currentProduct.variants || []).find(
      (v) =>
        v.storage === opt &&
        v.color?.toLowerCase() === selectedVariant.color?.toLowerCase()
    );
    // 2. If no exact color match, find any variant with this storage
    if (!matched) {
      matched = (currentProduct.variants || []).find((v) => v.storage === opt);
    }
    if (matched) {
      setSelectedVariant(matched);
      setQuantity(1);
    }
  };

  const handleSelectColor = (colorName: string) => {
    // 1. Find variant matching both this color and the current storage
    let matched = (currentProduct.variants || []).find(
      (v) =>
        v.color?.toLowerCase() === colorName.toLowerCase() &&
        v.storage === selectedVariant.storage
    );
    // 2. If not, find any variant with this color
    if (!matched) {
      matched = (currentProduct.variants || []).find(
        (v) => v.color?.toLowerCase() === colorName.toLowerCase()
      );
    }
    if (matched) {
      setSelectedVariant(matched);
      setQuantity(1);
    }
  };

  const handleAddToCart = () => {
    addToCart(currentProduct, selectedVariant, quantity);
  };

  const handleBuyNow = () => {
    addToCart(currentProduct, selectedVariant, quantity);
    window.location.href = "/checkout";
  };

  const shareText = `Check out the ${currentProduct.title} (${selectedVariant.storage || ""} ${selectedVariant.color}) at Aki Enterprise for ${formatGHS(selectedVariant.price)}!`;

  const whatsAppMessage = `Hello Aki Enterprise, I want to inquire about: *${currentProduct.title}* (${selectedVariant.storage || ""} ${selectedVariant.color || ""} - ${selectedVariant.condition === "uk_used" ? "UK Used Grade A" : "Brand New Sealed"}, Price: ${formatGHS(selectedVariant.price)}). Is this currently in stock for delivery? Link: https://akiaduniventures.com/product/${currentProduct.slug}`;
  const whatsAppUrl = `https://wa.me/233551243372?text=${encodeURIComponent(whatsAppMessage)}`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12">
      {/* Mobile Top App Bar (Screen 4 Layout Exact Match) */}
      <div className="md:hidden flex items-center justify-between pb-3 mb-3 border-b border-gray-100">
        <Link
          href="/products"
          className="p-1.5 rounded-full hover:bg-gray-100 text-slate-800 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
          {currentProduct.brand_name}
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={() => toggleWishlist(currentProduct.id)}
            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition"
            aria-label="Wishlist"
          >
            <Heart className={`w-5 h-5 ${isLiked ? "fill-red-500 text-red-500" : ""}`} />
          </button>
          <button
            onClick={() => {
              if (navigator.share) {
                navigator.share({
                  title: currentProduct.title,
                  text: shareText,
                  url: window.location.href,
                });
              } else {
                navigator.clipboard.writeText(window.location.href);
                alert("Product link copied to clipboard!");
              }
            }}
            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition"
            aria-label="Share product"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-500 mb-6">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span>/</span>
        <Link href="/products" className="hover:text-orange-600">Catalog</Link>
        <span>/</span>
        <Link href={`/products?category=${currentProduct.category_slug}`} className="hover:text-orange-600">
          {currentProduct.category_name}
        </Link>
        <span>/</span>
        <span className="text-gray-900 font-medium truncate">{currentProduct.title}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left Column: Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-4/3 w-full rounded-3xl overflow-hidden bg-white border border-gray-100 shadow-xs">
            <Image
              src={selectedImage}
              alt={currentProduct.title}
              fill
              sizes="(max-width: 1024px) 100vw, 60vw"
              className="object-cover"
              priority
            />
            {/* Badges */}
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border shadow-xs backdrop-blur-md ${conditionBadge.className}`}>
                {conditionBadge.label}
              </span>
              {hasBatteryHealth && (
                <span className="flex items-center gap-1 bg-slate-900/90 text-emerald-400 text-xs font-mono font-semibold px-2 py-1 rounded-md shadow-xs">
                  <BatteryCharging className="w-3.5 h-3.5" />
                  Battery: {selectedVariant.battery_health}
                </span>
              )}
            </div>
          </div>

          {/* Thumbnails */}
          {currentProduct.images.length > 1 && (
            <div className="flex gap-3">
              {currentProduct.images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedImage(img)}
                  className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 transition ${
                    selectedImage === img ? "border-orange-600 shadow-md" : "border-gray-200 opacity-70 hover:opacity-100"
                  }`}
                >
                  <Image src={img} alt={`View ${i + 1}`} fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Variant Selector & Purchase Card (Screen 4 Match) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
            <div>
              <span className="text-xs font-semibold text-orange-600 uppercase tracking-wider">
                {currentProduct.brand_name}
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
                {currentProduct.title}
              </h1>

              {/* Star Rating (Screen 4 Match) */}
              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-amber-500 font-bold">
                <div className="flex items-center gap-0.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>4.8</span>
                </div>
                <span className="text-gray-400 font-normal">(2.5k reviews)</span>
              </div>
            </div>

            {/* Price Box with Discount Badge (Screen 4 Match) */}
            <div className="p-4 rounded-2xl bg-orange-50/40 border border-orange-100 space-y-2">
              <div className="flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-2xl sm:text-3xl font-black text-[#F26A00] leading-tight">
                    {formatGHS(selectedVariant.price)}
                  </span>
                  {selectedVariant.original_price && (
                    <span className="text-xs text-gray-400 line-through font-medium">
                      {formatGHS(selectedVariant.original_price)}
                    </span>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 shadow-2xs self-start mt-1">
                  {selectedVariant.original_price
                    ? `-${Math.round(((selectedVariant.original_price - selectedVariant.price) / selectedVariant.original_price) * 100)}%`
                    : "-13%"}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-orange-200/50">
                <span className="font-bold text-emerald-700 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{selectedVariant.stock_quantity > 0 ? "In Stock" : "Out of stock"}</span>
                </span>
                <span className="text-gray-500 text-[11px]">
                  {selectedVariant.warranty_months} Months Official Warranty
                </span>
              </div>
            </div>

            {/* Select Storage Chips */}
            {availableStorages.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                  <span>Select Storage:</span>
                  <span className="text-orange-600 font-semibold">{selectedVariant.storage || ""}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableStorages.map((opt) => {
                    const isSelected = selectedVariant.storage === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleSelectStorage(opt);
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer touch-manipulation active:scale-95 border ${
                          isSelected
                            ? "border-[#F26A00] text-[#F26A00] bg-orange-50/80 ring-2 ring-[#F26A00]/25 shadow-xs"
                            : "border-gray-200 text-gray-700 hover:border-gray-300 bg-white"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Color Swatches */}
            {availableColors.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-700 block">
                  Color: <span className="font-semibold text-gray-500">{selectedVariant.color}</span>
                </label>
                <div className="flex items-center gap-3">
                  {availableColors.map((colorName) => {
                    const isSelected =
                      selectedVariant.color?.toLowerCase() === colorName.toLowerCase();
                    const variantForColor = (currentProduct.variants || []).find(
                      (v) => v.color?.toLowerCase() === colorName.toLowerCase()
                    );
                    const colorHex =
                      variantForColor?.color_hex ||
                      (colorName.toLowerCase().includes("black") || colorName.toLowerCase().includes("titanium")
                        ? "#1e293b"
                        : colorName.toLowerCase().includes("blue")
                        ? "#2563eb"
                        : colorName.toLowerCase().includes("pink") || colorName.toLowerCase().includes("red")
                        ? "#ec4899"
                        : "#e2e8f0");

                    return (
                      <button
                        key={colorName}
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleSelectColor(colorName);
                        }}
                        className={`w-7 h-7 rounded-full border-2 transition cursor-pointer touch-manipulation active:scale-95 relative flex items-center justify-center ${
                          isSelected ? "border-[#F26A00] scale-110 shadow-md ring-2 ring-orange-500/30" : "border-white shadow-xs"
                        }`}
                        style={{ backgroundColor: colorHex }}
                        title={colorName}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Battery Health & Device Details */}
            {hasBatteryHealth && (
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between text-xs">
                <span className="text-gray-500">Certified Battery Health:</span>
                <span className="font-mono font-bold text-emerald-600 flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5" />
                  {selectedVariant.battery_health}
                </span>
              </div>
            )}

            {/* Quantity Stepper & Add to Cart */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3">
                <div className="flex items-center border border-gray-200 rounded-xl bg-gray-50 p-1">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="p-2 hover:text-orange-600 transition"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-sm font-bold text-gray-900">{quantity}</span>
                  <button
                    onClick={() => setQuantity(Math.min(selectedVariant.stock_quantity, quantity + 1))}
                    disabled={quantity >= selectedVariant.stock_quantity}
                    className="p-2 hover:text-orange-600 disabled:opacity-40 transition"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock}
                  className="flex-1 py-3 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-gray-300 text-white font-bold text-sm shadow-md transition active:scale-98 cursor-pointer touch-manipulation"
                >
                  {!isOutOfStock ? "Add to Cart" : "Currently Out of Stock"}
                </button>

                {/* Desktop Wishlist Favorite Button */}
                <button
                  onClick={() => toggleWishlist(currentProduct.id)}
                  className={`p-3 rounded-xl border transition-all duration-200 active:scale-90 flex items-center justify-center cursor-pointer ${
                    isLiked
                      ? "border-red-200 bg-red-50 text-red-500"
                      : "border-gray-200 hover:border-gray-300 text-gray-400 hover:text-red-500 bg-white"
                  }`}
                  title={isLiked ? "Remove from Wishlist" : "Save to Wishlist"}
                  aria-label="Wishlist"
                >
                  <Heart className={`w-5 h-5 ${isLiked ? "fill-red-500 text-red-500" : ""}`} />
                </button>
              </div>

              {/* WhatsApp direct buy/ask button */}
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="relative overflow-hidden w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition active:scale-[0.98] group"
              >
                <div className="absolute inset-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-[-20deg] animate-button-sheen pointer-events-none" />
                <MessageCircle className="w-4 h-4 transition-transform group-hover:scale-110" />
                <span>Chat on WhatsApp (0551243372)</span>
              </a>
            </div>

            {/* Fulfillment Highlights */}
            <div className="pt-4 border-t border-gray-100 space-y-2.5 text-xs text-gray-600">
              <div className="flex items-center gap-2.5">
                <Store className="w-4 h-4 text-orange-600 shrink-0" />
                <span>
                  <strong>Shop Pickup:</strong> Available at Aki Enterprise (Miaso, Kwahu East, Eastern Region).
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-orange-600 shrink-0" />
                <span>
                  <strong>Fast Delivery:</strong> Express dispatch across Eastern Region, Accra and nationwide.
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0" />
                <span>
                  <strong>Authenticity Guarantee:</strong> Original IMEI serial, fully unlocked, warranty included.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Technical Specifications (Full-Width Card) */}
      <div className="mt-8 bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-6">
        <div>
          <h3 className="font-bold text-base text-slate-900 mb-2">Product Overview</h3>
          <p className="text-sm text-gray-600 leading-relaxed">{currentProduct.description}</p>
        </div>

        {currentProduct.features.length > 0 && (
          <div>
            <h4 className="font-bold text-sm text-slate-900 mb-3">Key Highlights</h4>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {currentProduct.features.map((feat, index) => (
                <li key={index} className="flex items-start gap-2 text-xs sm:text-sm text-gray-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Specifications Table */}
        {Object.keys(currentProduct.specs || {}).length > 0 && (
          <div>
            <h4 className="font-bold text-sm text-slate-900 mb-3">Technical Specifications</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 divide-gray-100 text-xs sm:text-sm">
              {Object.entries(currentProduct.specs || {}).map(([key, val]) => (
                <div key={key} className="py-2.5 flex justify-between border-b border-gray-100">
                  <span className="text-gray-500 font-medium">{key.replace(/_/g, " ")}</span>
                  <span className="text-gray-900 font-semibold text-right">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Customer Product Reviews Section */}
      <div className="mt-12">
        <ProductReviews product={currentProduct} />
      </div>

      {/* Recommended / You May Also Like Section */}
      {relatedProducts.length > 0 && (
        <section className="mt-12 pt-8 border-t border-gray-200">
          <div className="flex items-center justify-between mb-6">
            <div>
              <span className="text-[11px] font-bold text-orange-600 uppercase tracking-wider block">
                Explore More Deals
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                You May Also Like
              </h3>
            </div>
            <Link
              href="/products"
              className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 transition"
            >
              <span>Explore All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Fixed Bottom Sticky Action Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-gray-100 p-2.5 px-3.5 shadow-[0_-4px_25px_rgba(0,0,0,0.08)] flex items-center gap-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] animate-in slide-in-from-bottom-4 duration-300">
        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="relative p-3 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100 flex items-center justify-center shrink-0 transition shadow-xs active:scale-90 touch-manipulation cursor-pointer"
          title="Chat on WhatsApp"
          aria-label="Chat with Aki Enterprise on WhatsApp"
        >
          <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-pulse-ring pointer-events-none" />
          <MessageCircle className="w-5 h-5 text-emerald-600 relative z-10" />
        </a>

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          className="flex-1 py-3 px-3 rounded-full bg-[#F26A00] hover:bg-[#d95e00] text-white font-black text-xs shadow-md shadow-orange-600/30 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 touch-manipulation cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>{isOutOfStock ? "Out of Stock" : "Add to Cart"}</span>
        </button>

        <button
          type="button"
          onClick={handleBuyNow}
          disabled={isOutOfStock}
          className="flex-1 py-3 px-3 rounded-full bg-[#171717] hover:bg-black text-white font-black text-xs shadow-md transition active:scale-95 disabled:opacity-50 touch-manipulation cursor-pointer"
        >
          Buy Now
        </button>
      </div>
    </div>
  );
}
