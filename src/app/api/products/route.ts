import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServiceSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { PRODUCTS } from "@/lib/mock-data";
import { Product } from "@/types/ecommerce";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeHostedImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images.filter(
    (img): img is string =>
      typeof img === "string" &&
      img.trim().length > 0 &&
      !img.trim().startsWith("data:")
  );
}

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  try {
    if (!isSupabaseConfigured) {
      return NextResponse.json(
        { success: true, products: PRODUCTS, localOnly: true },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const client = getServiceSupabase();
    const { data: dbProducts, error } = await client
      .from("products")
      .select(`
        *,
        product_variants (*),
        categories (id, name, slug),
        brands (id, name, slug)
      `)
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error || !dbProducts || dbProducts.length === 0) {
      return NextResponse.json(
        { success: true, products: PRODUCTS, fallback: true },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const formatted: Product[] = dbProducts.map((p: any) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      brand_id: p.brand_id,
      brand_name: p.brands?.name || p.brand_name || "Aki Enterprise",
      category_id: p.category_id,
      category_slug: p.categories?.slug || p.category_slug || "smartphones",
      category_name: p.categories?.name || p.category_name || "Smartphones",
      description: p.description || "",
      features: p.features || [],
      specs: p.specs || {},
      images: p.images || [],
      base_price: Number(p.base_price) || 0,
      featured: Boolean(p.featured),
      best_seller: Boolean(p.best_seller),
      new_arrival: Boolean(p.new_arrival),
      created_at: p.created_at,
      variants: (p.product_variants || []).map((v: any) => ({
        id: v.id,
        product_id: v.product_id,
        sku: v.sku,
        condition: v.condition || "brand_new",
        storage: v.storage,
        ram: v.ram,
        color: v.color || "Default",
        color_hex: v.color_hex || "#171717",
        battery_health: v.battery_health,
        warranty_months: Number(v.warranty_months) || 12,
        price: Number(v.price) || Number(p.base_price) || 0,
        original_price: v.original_price ? Number(v.original_price) : undefined,
        stock_quantity:
          v.stock_quantity !== undefined && v.stock_quantity !== null
            ? Number(v.stock_quantity)
            : 5,
      })),
    }));

    return NextResponse.json(
      { success: true, products: formatted },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error("[API Products GET] error:", err);
    return NextResponse.json(
      { success: true, products: PRODUCTS, error: err.message },
      { headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const productData = await req.json();
    if (!isSupabaseConfigured) {
      return NextResponse.json({ success: true, product: productData, localOnly: true });
    }

    const client = getServiceSupabase();
    const slug =
      productData.slug ||
      productData.title
        ?.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");

    // Resolve category_id and brand_id safely as valid UUIDs
    let resolvedCategoryId: string | undefined =
      productData.category_id && UUID_REGEX.test(productData.category_id)
        ? productData.category_id
        : undefined;
    if (!resolvedCategoryId && productData.category_slug) {
      const { data: catData } = await client
        .from("categories")
        .select("id")
        .eq("slug", productData.category_slug)
        .maybeSingle();
      if (catData?.id) resolvedCategoryId = catData.id;
    }

    let resolvedBrandId: string | undefined =
      productData.brand_id && UUID_REGEX.test(productData.brand_id)
        ? productData.brand_id
        : undefined;
    if (!resolvedBrandId && productData.brand_name) {
      const { data: brData } = await client
        .from("brands")
        .select("id")
        .eq("name", productData.brand_name)
        .maybeSingle();
      if (brData?.id) resolvedBrandId = brData.id;
    }

    // 1. Upsert product
    const { data: insertedProduct, error: pError } = await client
      .from("products")
      .upsert(
        {
          title: productData.title,
          slug,
          description: productData.description || "",
          base_price: Number(productData.base_price) || 0,
          images: sanitizeHostedImages(productData.images),
          features: productData.features || [],
          specs: productData.specs || {},
          featured: Boolean(productData.featured),
          best_seller: Boolean(productData.best_seller),
          new_arrival: Boolean(productData.new_arrival),
          category_id: resolvedCategoryId,
          brand_id: resolvedBrandId,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      )
      .select()
      .single();

    if (pError || !insertedProduct) {
      return NextResponse.json({ success: false, error: pError?.message }, { status: 400 });
    }

    // 2. Insert variants if present
    if (productData.variants && productData.variants.length > 0) {
      const variantPayloads = productData.variants.map((v: any) => ({
        product_id: insertedProduct.id,
        sku: v.sku || `${slug}-${Date.now()}`,
        condition: v.condition || "brand_new",
        storage: v.storage || null,
        ram: v.ram || null,
        color: v.color || "Default",
        color_hex: v.color_hex || "#171717",
        battery_health: v.battery_health || null,
        warranty_months: Number(v.warranty_months) || 12,
        price: Number(v.price) || Number(productData.base_price) || 0,
        original_price: v.original_price ? Number(v.original_price) : null,
        stock_quantity:
          v.stock_quantity !== undefined && v.stock_quantity !== null
            ? Number(v.stock_quantity)
            : 5,
        updated_at: new Date().toISOString(),
      }));

      const { error: varErr } = await client
        .from("product_variants")
        .upsert(variantPayloads, { onConflict: "sku" });
      if (varErr) {
        console.error("[API Products POST] Variant upsert error:", varErr);
      }
    }

    revalidatePath("/", "layout");
    revalidatePath("/products");
    if (insertedProduct.slug) revalidatePath(`/product/${insertedProduct.slug}`);

    return NextResponse.json({ success: true, product: insertedProduct });
  } catch (err: any) {
    console.error("[API Products POST] error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { id, slug, originalSlug, updates } = await req.json();
    if (!isSupabaseConfigured) {
      return NextResponse.json({ success: true, localOnly: true });
    }

    const client = getServiceSupabase();
    const dbUpdates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (updates.title !== undefined) dbUpdates.title = updates.title;
    if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.base_price !== undefined) dbUpdates.base_price = Number(updates.base_price);
    if (updates.images !== undefined) dbUpdates.images = sanitizeHostedImages(updates.images);
    if (updates.features !== undefined) dbUpdates.features = updates.features;
    if (updates.specs !== undefined) dbUpdates.specs = updates.specs;
    if (updates.featured !== undefined) dbUpdates.featured = updates.featured;
    if (updates.best_seller !== undefined) dbUpdates.best_seller = updates.best_seller;
    if (updates.new_arrival !== undefined) dbUpdates.new_arrival = updates.new_arrival;

    // Resolve category_id accurately (UUID check or lookup by slug)
    if (updates.category_id && UUID_REGEX.test(updates.category_id)) {
      dbUpdates.category_id = updates.category_id;
    } else if (updates.category_slug) {
      const { data: catData } = await client
        .from("categories")
        .select("id")
        .eq("slug", updates.category_slug)
        .maybeSingle();
      if (catData?.id) {
        dbUpdates.category_id = catData.id;
      }
    }

    // Resolve brand_id accurately (UUID check or lookup by name)
    if (updates.brand_id && UUID_REGEX.test(updates.brand_id)) {
      dbUpdates.brand_id = updates.brand_id;
    } else if (updates.brand_name) {
      const { data: brData } = await client
        .from("brands")
        .select("id")
        .eq("name", updates.brand_name)
        .maybeSingle();
      if (brData?.id) {
        dbUpdates.brand_id = brData.id;
      }
    }

    // Match reliably: valid UUID id first, then originalSlug (before edit), then slug
    let data: any[] | null = null;
    let error: any = null;

    if (id && UUID_REGEX.test(id)) {
      const res = await client.from("products").update(dbUpdates).eq("id", id).select();
      data = res.data;
      error = res.error;
    }

    if (!error && (!data || data.length === 0) && originalSlug) {
      const res = await client.from("products").update(dbUpdates).eq("slug", originalSlug).select();
      data = res.data;
      error = res.error;
    }

    if (!error && (!data || data.length === 0) && slug) {
      const res = await client.from("products").update(dbUpdates).eq("slug", slug).select();
      data = res.data;
      error = res.error;
    }

    if (error) {
      console.error("[API Products PUT] Update error:", error);
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { success: false, error: "Matching product not found in database." },
        { status: 404 }
      );
    }

    const targetProduct = data[0];
    const targetProductId = targetProduct.id;

    // Sync variants cleanly: upsert current variants and delete obsolete/stale variants
    // so old prices NEVER shadow the newly saved price!
    if (Array.isArray(updates.variants) && updates.variants.length > 0) {
      const variantPayloads = updates.variants.map((v: any, idx: number) => ({
        product_id: targetProductId,
        sku: v.sku || `${targetProduct.slug || targetProductId}-${idx}-${Date.now()}`,
        condition: v.condition || "brand_new",
        storage: v.storage || null,
        ram: v.ram || null,
        color: v.color || "Default",
        color_hex: v.color_hex || "#171717",
        battery_health: v.battery_health || null,
        warranty_months: Number(v.warranty_months) || 12,
        price: Number(v.price) || Number(updates.base_price) || 0,
        original_price: v.original_price ? Number(v.original_price) : null,
        stock_quantity:
          v.stock_quantity !== undefined && v.stock_quantity !== null
            ? Number(v.stock_quantity)
            : 5,
        updated_at: new Date().toISOString(),
      }));

      const { error: upsertErr } = await client
        .from("product_variants")
        .upsert(variantPayloads, { onConflict: "sku" });

      if (upsertErr) {
        console.error("[API Products PUT] Variant upsert error:", upsertErr);
        return NextResponse.json({ success: false, error: upsertErr.message }, { status: 400 });
      }

      // Remove any old/stale variants for this product that are no longer in the saved variant list
      const activeSkus = new Set(variantPayloads.map((v: any) => v.sku));
      const { data: existingVars } = await client
        .from("product_variants")
        .select("id, sku")
        .eq("product_id", targetProductId);

      const staleIds = (existingVars || [])
        .filter((ev: any) => !activeSkus.has(ev.sku))
        .map((ev: any) => ev.id);

      if (staleIds.length > 0) {
        const { error: delErr } = await client
          .from("product_variants")
          .delete()
          .in("id", staleIds);
        if (delErr) {
          console.warn("[API Products PUT] Could not prune stale variants:", delErr.message);
        }
      }
    }

    // Immediately bust Next.js caches for storefront routes
    revalidatePath("/", "layout");
    revalidatePath("/products");
    if (targetProduct.slug) revalidatePath(`/product/${targetProduct.slug}`);
    if (originalSlug && originalSlug !== targetProduct.slug) {
      revalidatePath(`/product/${originalSlug}`);
    }

    return NextResponse.json({ success: true, updated: data });
  } catch (err: any) {
    console.error("[API Products PUT] error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const slug = searchParams.get("slug");

    if (!isSupabaseConfigured) {
      return NextResponse.json({ success: true, localOnly: true });
    }

    const client = getServiceSupabase();
    const query =
      id && UUID_REGEX.test(id)
        ? client.from("products").delete().eq("id", id)
        : slug
        ? client.from("products").delete().eq("slug", slug)
        : client.from("products").delete().eq("id", id);
    const { error } = await query;

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }

    revalidatePath("/", "layout");
    revalidatePath("/products");
    if (slug) revalidatePath(`/product/${slug}`);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
