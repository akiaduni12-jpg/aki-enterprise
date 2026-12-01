import { supabase, isSupabaseConfigured, getServiceSupabase } from "./supabase";
import { PRODUCTS, CATEGORIES, BRANDS, INITIAL_QR_CAMPAIGNS } from "./mock-data";
import { Product, Category, Brand, Order, QRCampaign } from "@/types/ecommerce";
import { getStoredProducts, getStoredCategories, getStoredBrands } from "./catalog-store";

/**
 * Fetch all active products (hybrid: Supabase first with local store / mock fallback)
 */
export async function getProducts(): Promise<Product[]> {
  // If in browser, use catalog-store which synchronizes local modifications with defaults
  if (typeof window !== "undefined") {
    const stored = getStoredProducts();
    if (stored && stored.length > 0) {
      return stored;
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return PRODUCTS;
  }

  try {
    let client = supabase;
    if (typeof window === "undefined" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        client = getServiceSupabase();
      } catch {
        client = supabase;
      }
    }

    const { data, error } = await client
      .from("products")
      .select(`
        *,
        product_variants (*),
        categories (id, name, slug),
        brands (id, name, slug)
      `)
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error || !data || data.length === 0) {
      return PRODUCTS;
    }

    return data.map((item: any) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      brand_id: item.brand_id,
      brand_name: item.brands?.name || item.brand_name || "Aki Enterprise",
      category_id: item.category_id,
      category_slug: item.categories?.slug || item.category_slug || "smartphones",
      category_name: item.categories?.name || item.category_name || "Smartphones",
      description: item.description || "",
      features: item.features || [],
      specs: item.specs || {},
      images: item.images || [],
      base_price: Number(item.base_price) || 0,
      featured: Boolean(item.featured),
      best_seller: Boolean(item.best_seller),
      new_arrival: Boolean(item.new_arrival),
      variants: (item.product_variants || []).map((v: any) => ({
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
        price: Number(v.price) || Number(item.base_price) || 0,
        original_price: v.original_price ? Number(v.original_price) : undefined,
        stock_quantity:
          v.stock_quantity !== undefined && v.stock_quantity !== null
            ? Number(v.stock_quantity)
            : 5,
      })),
      created_at: item.created_at,
    }));
  } catch (err) {
    console.warn("Using fallback mock products:", err);
    return PRODUCTS;
  }
}

/**
 * Fetch a single product by slug (with multi-strategy matching for raw, decoded, and normalized slugs)
 */
export async function getProductBySlug(slug: string): Promise<Product | null> {
  const all = await getProducts();
  const rawClean = (slug || "").trim();
  const decodedClean = (() => {
    try {
      return decodeURIComponent(rawClean).trim();
    } catch {
      return rawClean;
    }
  })();

  const normalize = (str: string) => {
    try {
      return decodeURIComponent(str).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    } catch {
      return str.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
    }
  };

  const targetNorm = normalize(rawClean);

  return (
    all.find((p) => p.slug === rawClean || p.slug === decodedClean) ||
    all.find((p) => normalize(p.slug) === targetNorm) ||
    all.find((p) => p.title.trim().toLowerCase() === decodedClean.toLowerCase() || normalize(p.title) === targetNorm) ||
    all.find((p) => p.id === rawClean || p.id === decodedClean) ||
    null
  );
}

/**
 * Fetch all active categories
 */
export async function getCategories(): Promise<Category[]> {
  if (typeof window !== "undefined") {
    const stored = getStoredCategories();
    if (stored && stored.length > 0) {
      return stored;
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return CATEGORIES;
  }

  try {
    const { data, error } = await supabase.from("categories").select("*");
    if (error || !data || data.length === 0) return CATEGORIES;
    return data;
  } catch {
    return CATEGORIES;
  }
}

/**
 * Fetch all active brands
 */
export async function getBrands(): Promise<Brand[]> {
  if (typeof window !== "undefined") {
    const stored = getStoredBrands();
    if (stored && stored.length > 0) {
      return stored;
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    return BRANDS;
  }

  try {
    const { data, error } = await supabase.from("brands").select("*");
    if (error || !data || data.length === 0) return BRANDS;
    return data;
  } catch {
    return BRANDS;
  }
}

/**
 * Record a new order in Supabase
 */
export async function saveOrder(
  orderData: Partial<Order>
): Promise<{ success: boolean; orderId?: string; error?: string }> {
  try {
    if (isSupabaseConfigured) {
      // Determine appropriate client: prefer service role on server, fallback to anon on client
      let client = supabase;
      if (typeof window === "undefined" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          client = getServiceSupabase();
        } catch {
          client = supabase;
        }
      }

      if (client) {
        const { data, error } = await client
          .from("orders")
          .insert({
            order_number: orderData.order_number,
            customer_name: orderData.customer?.full_name,
            customer_phone: orderData.customer?.phone,
            customer_email: orderData.customer?.email,
            fulfillment_type: orderData.fulfillment_type,
            delivery_address: orderData.customer?.delivery_address,
            delivery_city: orderData.customer?.city,
            delivery_notes: orderData.customer?.delivery_notes,
            subtotal: orderData.subtotal,
            delivery_fee: orderData.delivery_fee,
            discount_amount: orderData.discount_amount || 0,
            total_amount: orderData.total_amount,
            payment_method: orderData.payment_method,
            payment_status: orderData.payment_status || "unpaid",
            paystack_reference: orderData.paystack_reference,
            order_status: orderData.order_status || "pending_payment",
            qr_campaign_id: orderData.qr_campaign_id,
          })
          .select()
          .single();

        if (error) {
          console.error("Supabase order insert error:", error);
        } else if (data && orderData.items && orderData.items.length > 0) {
          // Insert order line items
          await client.from("order_items").insert(
            orderData.items.map((item) => ({
              order_id: data.id,
              product_id: item.product_id,
              variant_id: item.variant_id,
              product_title: item.product_title,
              variant_sku: item.variant_sku,
              condition: item.condition,
              storage: item.storage,
              ram: item.ram,
              color: item.color,
              unit_price: item.unit_price,
              quantity: item.quantity,
              total_price: item.total_price,
              image_url: item.image_url,
            }))
          );
          return { success: true, orderId: data.id };
        }
      }
    }
    return { success: true, orderId: `local-${Date.now()}` };
  } catch (err: any) {
    console.error("Order save notice:", err);
    return { success: true, orderId: `local-${Date.now()}` };
  }
}
