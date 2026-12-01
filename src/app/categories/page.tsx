"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Search,
  ArrowRight,
  X,
  LayoutGrid,
  Sparkles,
  ShieldCheck,
  Truck,
  Tag,
  ChevronRight,
} from "lucide-react";
import {
  getStoredCategories,
  getStoredProducts,
  getStoredBrands,
  syncCatalogFromCloud,
  syncCategoriesFromCloud,
} from "@/lib/catalog-store";
import { Category, Product, Brand } from "@/types/ecommerce";
import { formatGHS } from "@/lib/utils";
import { ProductCard } from "@/components/product-card";

const DEFAULT_CATEGORY_IMAGES: Record<string, string> = {
  smartphones:
    "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=600&q=80",
  "power-banks-chargers":
    "https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?auto=format&fit=crop&w=600&q=80",
  "audio-earbuds":
    "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=600&q=80",
  smartwatches:
    "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80",
  "computer-accessories":
    "https://images.unsplash.com/photo-1588702547919-26089e690ecc?auto=format&fit=crop&w=600&q=80",
};

export default function CategoriesPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  useEffect(() => {
    const loadData = () => {
      setCategories(getStoredCategories());
      setProducts(getStoredProducts());
      setBrands(getStoredBrands());
    };

    loadData();
    Promise.all([syncCategoriesFromCloud(true), syncCatalogFromCloud(true)]).then(() => {
      loadData();
    });

    window.addEventListener("catalog_updated", loadData);
    window.addEventListener("storage", loadData);
    return () => {
      window.removeEventListener("catalog_updated", loadData);
      window.removeEventListener("storage", loadData);
    };
  }, []);

  const getProductsForCategory = (cat: Category) => {
    return products.filter(
      (p) =>
        p.category_id === cat.id ||
        p.category_slug === cat.slug ||
        p.category_id === cat.slug
    );
  };

  const getProductCountForCategory = (cat: Category) => {
    const count = getProductsForCategory(cat).length;
    return count > 0 ? `${count} ${count === 1 ? "Product" : "Products"}` : "Original Gear";
  };

  const getStartingPriceForCategory = (cat: Category): number | null => {
    const catProducts = getProductsForCategory(cat);
    if (catProducts.length === 0) return null;
    const prices = catProducts
      .map((p) => p.variants?.[0]?.price || p.base_price)
      .filter((price) => Number.isFinite(price) && price > 0);
    if (prices.length === 0) return null;
    return Math.min(...prices);
  };

  const getCategoryImageUrl = (cat: Category) => {
    if (cat.image_url) {
      if (cat.image_url.includes("photo-1609592807963-394ff0073289")) {
        return "https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?auto=format&fit=crop&w=600&q=80";
      }
      return cat.image_url;
    }
    return (
      DEFAULT_CATEGORY_IMAGES[cat.slug] ||
      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80"
    );
  };

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
    );
  }, [categories, search]);

  const featuredProducts = useMemo(() => {
    const picked = products.filter((p) => p.featured || p.best_seller);
    return (picked.length >= 4 ? picked : products).slice(0, 4);
  }, [products]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) {
      router.push(`/products?search=${encodeURIComponent(search.trim())}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-16">
      {/* MOBILE TOP HEADER BAR */}
      <div className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-100 px-4 py-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="p-1.5 rounded-full hover:bg-gray-100 text-slate-800 transition cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <h1 className="text-base font-black text-slate-900 tracking-tight">Categories</h1>

          <button
            onClick={() => setShowSearch(!showSearch)}
            className="p-1.5 rounded-full hover:bg-gray-100 text-slate-800 transition cursor-pointer"
            aria-label="Search categories and products"
          >
            {showSearch ? (
              <X className="w-5 h-5 text-gray-500" />
            ) : (
              <Search className="w-5 h-5 text-slate-800" />
            )}
          </button>
        </div>

        {showSearch && (
          <form onSubmit={handleSearchSubmit} className="relative animate-in fade-in pt-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              placeholder="Filter categories or press Enter to search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-9 py-2 text-xs bg-gray-100 border border-transparent rounded-xl focus:bg-white focus:border-[#F26A00] focus:outline-hidden transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        )}
      </div>

      {/* MAIN RESPONSIVE CONTAINER */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 md:pt-8 space-y-6 md:space-y-10">
        {/* DESKTOP BREADCRUMB */}
        <div className="hidden md:flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Link href="/" className="hover:text-[#F26A00] transition font-medium">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-slate-900 font-bold">All Categories</span>
          </div>

          <div className="flex items-center gap-5 text-xs text-gray-500 font-medium">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Genuine Store Warranty</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-[#F26A00]" />
              <span>Nationwide Delivery Across Ghana</span>
            </span>
          </div>
        </div>

        {/* HERO BANNER: COMPACT ON MOBILE, FULL EXECUTIVE BANNER ON DESKTOP */}
        <div className="relative rounded-3xl bg-gradient-to-r from-[#FF8A24] via-[#F26A00] to-[#EA580C] text-white p-5 sm:p-8 lg:p-10 overflow-hidden shadow-xl">
          <div className="absolute -top-24 -right-24 w-72 h-72 bg-white/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-64 h-64 bg-black/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-row items-center justify-between gap-4 md:gap-10">
            <div className="flex-1 space-y-2 md:space-y-4 max-w-2xl">
              <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-bold">
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>
                  {categories.length} Categories &bull; {products.length} Live Products
                </span>
              </div>

              <h2 className="text-xl sm:text-3xl lg:text-4xl font-black leading-tight text-white tracking-tight">
                Explore Our <span className="md:hidden"><br /></span>Categories
              </h2>

              <p className="text-[11px] sm:text-sm text-orange-50/95 leading-relaxed max-w-lg">
                Find original smartphones, fast-charging power banks, audio gear, smartwatches, and everyday tech accessories stocked across Ghana.
              </p>

              {/* DESKTOP INLINE SEARCH & CTA */}
              <div className="hidden md:flex flex-wrap items-center gap-3 pt-2">
                <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[260px] max-w-md">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter categories or press Enter to search products..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 bg-white rounded-xl shadow-md focus:outline-hidden focus:ring-2 focus:ring-slate-900/20 placeholder-gray-400"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Clear filter"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </form>

                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold bg-[#171717] hover:bg-black text-white px-5 py-2.5 rounded-xl shadow-md transition shrink-0"
                >
                  <span>Browse Full Catalog</span>
                  <ArrowRight className="w-4 h-4 text-[#FF8A24]" />
                </Link>
              </div>

              {/* MOBILE COMPACT CTA */}
              <div className="pt-1 md:hidden">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-1 text-[10px] font-bold bg-white text-[#F26A00] px-2.5 py-0.5 rounded-full shadow-xs hover:bg-orange-50 transition"
                >
                  <span>Shop All</span>
                  <ArrowRight className="w-2.5 h-2.5" />
                </Link>
              </div>
            </div>

            {/* RIGHT VISUAL */}
            <div className="relative w-24 h-24 sm:w-36 sm:h-36 lg:w-52 lg:h-44 shrink-0">
              <Image
                src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=500&q=80"
                alt="Aki Enterprise Categories Showcase"
                fill
                sizes="(max-width: 640px) 96px, (max-width: 1024px) 144px, 208px"
                className="object-contain drop-shadow-2xl rounded-2xl"
              />
            </div>
          </div>
        </div>

        {/* SECTION HEADING (DESKTOP) */}
        <div className="hidden md:flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-5 rounded-full bg-[#F26A00]" />
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Shop by Department
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-[#F26A00] text-xs font-bold">
              {filteredCategories.length}
            </span>
          </div>
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-xs font-bold text-[#F26A00] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Clear filter &quot;{search}&quot;</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* RESPONSIVE CATEGORIES GRID: 2 COLS MOBILE -> 3 COLS TABLET -> 4 COLS DESKTOP */}
        {filteredCategories.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 p-10 text-center space-y-3 shadow-xs">
            <p className="text-base font-bold text-slate-900">
              No categories match &quot;{search}&quot;
            </p>
            <p className="text-xs text-gray-500">
              You can search for this term across all products in our catalog instead.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSearch("")}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-slate-800 text-xs font-bold transition cursor-pointer"
              >
                Reset Filter
              </button>
              <Link
                href={`/products?search=${encodeURIComponent(search.trim())}`}
                className="px-4 py-2 rounded-xl bg-[#F26A00] hover:bg-[#d95e00] text-white text-xs font-bold transition"
              >
                Search Products for &quot;{search}&quot;
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredCategories.map((cat) => {
              const startingPrice = getStartingPriceForCategory(cat);
              const countLabel = getProductCountForCategory(cat);
              return (
                <Link
                  key={cat.id}
                  href={`/products?category=${cat.slug}`}
                  className="bg-white rounded-2xl md:rounded-3xl border border-gray-100 p-3 md:p-4 shadow-2xs hover:shadow-xl hover:border-orange-200 hover:-translate-y-0.5 transition-all duration-300 flex flex-col items-center md:items-stretch text-center md:text-left group overflow-hidden"
                >
                  {/* Image Frame */}
                  <div className="relative w-24 h-24 md:w-full md:h-auto md:aspect-4/3 rounded-2xl bg-gray-50 overflow-hidden mb-2.5 md:mb-4">
                    <Image
                      src={getCategoryImageUrl(cat)}
                      alt={cat.name}
                      fill
                      sizes="(max-width: 640px) 96px, (max-width: 1024px) 33vw, 25vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/95 text-slate-800 shadow-xs backdrop-blur-sm absolute top-3 left-3">
                      {countLabel}
                    </span>
                  </div>

                  {/* Title & Details */}
                  <div className="flex-1 flex flex-col justify-between w-full">
                    <div>
                      <h3 className="font-bold text-xs md:text-base text-slate-900 group-hover:text-[#F26A00] transition line-clamp-1">
                        {cat.name}
                      </h3>
                      <span className="md:hidden text-[10px] text-gray-400 mt-0.5 font-medium block">
                        {countLabel}
                      </span>
                      {cat.description && (
                        <p className="hidden md:block text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                          {cat.description}
                        </p>
                      )}
                    </div>

                    {/* Desktop Footer Row */}
                    <div className="hidden md:flex items-center justify-between pt-3.5 mt-3.5 border-t border-gray-100">
                      {startingPrice ? (
                        <span className="text-xs font-extrabold text-slate-700">
                          From{" "}
                          <span className="text-[#F26A00]">{formatGHS(startingPrice)}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-gray-400">
                          Explore Collection
                        </span>
                      )}
                      <span className="w-7 h-7 rounded-full bg-orange-50 group-hover:bg-[#F26A00] text-[#F26A00] group-hover:text-white flex items-center justify-center transition">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* BROWSE BY BRAND STRIP */}
        {brands.length > 0 && (
          <section className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-4 md:h-5 rounded-full bg-[#F26A00]" />
                <h2 className="text-base md:text-xl font-black text-slate-900 tracking-tight">
                  Shop by Top Brands
                </h2>
              </div>
              <Link
                href="/products"
                className="text-xs font-bold text-[#F26A00] hover:text-[#d95e00] flex items-center gap-1 transition"
              >
                <span>All Products</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-wrap gap-2.5 md:gap-3">
              {brands.map((brand) => {
                const brandCount = products.filter(
                  (p) =>
                    p.brand_id === brand.id ||
                    p.brand_name?.toLowerCase() === brand.name.toLowerCase()
                ).length;
                return (
                  <Link
                    key={brand.id}
                    href={`/products?brand=${encodeURIComponent(brand.name)}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-gray-100 hover:border-orange-300 hover:bg-orange-50/50 shadow-2xs hover:shadow-md transition group"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#F26A00]" />
                    <span className="text-xs md:text-sm font-bold text-slate-800 group-hover:text-[#F26A00] transition">
                      {brand.name}
                    </span>
                    {brandCount > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 group-hover:bg-orange-100 group-hover:text-[#F26A00] transition">
                        {brandCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* DESKTOP FEATURED PICKS PREVIEW */}
        {featuredProducts.length > 0 && (
          <section className="hidden md:block space-y-5 pt-4 border-t border-gray-200/70">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[#F26A00]" />
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">
                    Popular Picks Across Categories
                  </h2>
                  <p className="text-xs text-gray-500">
                    Top-selling devices &amp; accessories ready for pickup or express delivery
                  </p>
                </div>
              </div>
              <Link
                href="/products?featured=true"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-gray-200 hover:border-[#F26A00] text-xs font-bold text-slate-800 hover:text-[#F26A00] transition shadow-2xs"
              >
                <span>View Featured Deals</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
