
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type DbProduct = {
  id: string;
  name: string;
  slug: string;
  category: string;
  sizes: string[] | null;
};

type PrintfulProduct = {
  id: number;
  name: string;
};

type PrintfulVariant = {
  name?: string;
  size?: string;
  color?: string;
  variant_id?: number;
  id?: number | string;
};

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

export async function GET(request: Request) {
  // This preview route is intended for local development only.
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, error: "Preview route is disabled in production" },
      { status: 404 }
    );
  }

  const token = process.env.PRINTFUL_API_TOKEN;
  const storeId = "6540743";

  const supabaseUrl =
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY;

  if (!token || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Missing PRINTFUL_API_TOKEN, Supabase URL, or SUPABASE_SERVICE_ROLE_KEY",
      },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  const requestedLimit = Number(url.searchParams.get("limit") ?? 10);
  const requestedOffset = Number(url.searchParams.get("offset") ?? 0);

  const limit = Math.min(
    Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 10, 1),
    20
  );

  const offset = Math.max(
    Number.isFinite(requestedOffset) ? requestedOffset : 0,
    0
  );

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const headers = {
    Authorization: `Bearer ${token}`,
    "X-PF-Store-Id": storeId,
  };

  try {
    const { data: products, error: dbError, count } = await supabase
      .from("products")
      .select("id, name, slug, category, sizes", { count: "exact" })
      .eq("is_active", true)
      .is("printful_variants", null)
      .order("name")
      .range(offset, offset + limit - 1);

    if (dbError) {
      return NextResponse.json(
        { success: false, error: dbError.message },
        { status: 500 }
      );
    }

    const batch: DbProduct[] = products ?? [];

    let nextIndex = 0;

    const previewProduct = async (product: DbProduct) => {
      try {
        const searchResponse = await fetch(
          `https://api.printful.com/sync/products?search=${encodeURIComponent(
            product.name
          )}`,
          { headers, cache: "no-store" }
        );

        const searchData = await searchResponse.json();

        if (!searchResponse.ok) {
          return {
            product_id: product.id,
            product_name: product.name,
            status: "printful_search_error",
            error:
              searchData?.error?.message ??
              `Printful search failed (${searchResponse.status})`,
          };
        }

        const candidates: PrintfulProduct[] = searchData.result ?? [];

        const exactMatches = candidates.filter(
          (candidate) =>
            normalize(candidate.name) === normalize(product.name)
        );

        if (exactMatches.length === 0) {
          return {
            product_id: product.id,
            product_name: product.name,
            status: "no_exact_match",
            candidates: candidates.slice(0, 5).map((candidate) => ({
              id: candidate.id,
              name: candidate.name,
            })),
          };
        }

        if (exactMatches.length > 1) {
          return {
            product_id: product.id,
            product_name: product.name,
            status: "ambiguous_match",
            candidates: exactMatches.map((candidate) => ({
              id: candidate.id,
              name: candidate.name,
            })),
          };
        }

        const matchedProduct = exactMatches[0];

        const detailsResponse = await fetch(
          `https://api.printful.com/sync/products/${matchedProduct.id}`,
          { headers, cache: "no-store" }
        );

        const detailsData = await detailsResponse.json();

        if (!detailsResponse.ok) {
          return {
            product_id: product.id,
            product_name: product.name,
            status: "printful_details_error",
            error:
              detailsData?.error?.message ??
              `Printful details failed (${detailsResponse.status})`,
          };
        }

        const variants: PrintfulVariant[] =
          detailsData.result?.sync_variants ?? [];

        const variantsByColorAndSize: Record<
          string,
          Record<
            string,
            {
              variant_id: number;
              sync_variant_id: number;
            }[]
          >
        > = {};

          for (const variant of variants) {
            const color = variant.color?.trim() || "No color";
            const size = variant.size?.trim() || "No size";

            const catalogVariantId = variant.variant_id;
            const syncVariantId = variant.id;

            if (
              typeof catalogVariantId !== "number" ||
              typeof syncVariantId !== "number"
            ) {
              continue;
            }

            variantsByColorAndSize[color] ??= {};
            variantsByColorAndSize[color][size] ??= [];

            variantsByColorAndSize[color][size].push({
              variant_id: catalogVariantId,
              sync_variant_id: syncVariantId,
            });
          }

          const colors = [
            ...new Set(
              variants
                .map((variant) => variant.color?.trim())
                .filter((color): color is string => Boolean(color))
            ),
          ];

          const sizes = [
            ...new Set(
              variants
                .map((variant) => variant.size?.trim())
                .filter((size): size is string => Boolean(size))
            ),
          ];

        return {
          product_id: product.id,
          product_name: product.name,
          slug: product.slug,
          category: product.category,
          database_sizes: product.sizes ?? [],
          status: "matched",
          printful_sync_product_id: matchedProduct.id,
          printful_product_name: matchedProduct.name,
          variant_count: variants.length,
          colors,
          sizes,
          variants_by_color_and_size: variantsByColorAndSize,
          variants: variants.map((variant) => ({
            name: variant.name,
            color: variant.color,
            size: variant.size,
            variant_id: variant.variant_id,
            sync_variant_id: variant.id,
          })),
        };
      } catch {
        return {
          product_id: product.id,
          product_name: product.name,
          status: "request_error",
          error: "Could not complete this product's Printful lookup",
        };
      }
    };

    // Process only 3 products concurrently to limit API pressure.
    const results: unknown[] = new Array(batch.length);

    const worker = async () => {
      while (true) {
        const currentIndex = nextIndex++;
        if (currentIndex >= batch.length) return;

        results[currentIndex] = await previewProduct(batch[currentIndex]);
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.min(3, batch.length) },
        () => worker()
      )
    );

    const matched = results.filter(
      (item: any) => item?.status === "matched"
    ).length;

    return NextResponse.json({
      success: true,
      mode: "read_only_preview",
      total_missing_mappings: count ?? null,
      batch_limit: limit,
      batch_offset: offset,
      returned_products: batch.length,
      matched,
      needs_review: batch.length - matched,
      next_offset: offset + batch.length,
      has_more: offset + batch.length < (count ?? 0),
      results,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Could not complete batch mapping preview",
      },
      { status: 500 }
    );
  }
}
