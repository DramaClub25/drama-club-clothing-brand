
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DbProduct = {
  id: string;
  name: string;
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
  sync_variant_id?: number | string;
  id?: number | string;
  is_ignored?: boolean;
availability_status?: string;
};

type PrintfulMappedVariant = {
  variant_id: number;
  sync_variant_id: number | string;
};

type VariantMap = Record<
  string,
  Record<string, PrintfulMappedVariant>
>;

type PrintfulMappingResult =
  | {
      status: "matched";
      printful_sync_product_id: number;
      printful_product_name: string;
      printful_variants: VariantMap;
      colors: string[];
      sizes: string[];
      variant_count: number;
    }
  | {
      status:
        | "printful_search_error"
        | "manual_review_required"
        | "ambiguous_match"
        | "printful_details_error"
        | "invalid_variant_data"
        | "duplicate_color_size"
        | "no_variants";
      error?: string;
      candidates?: {
        id: number;
        name: string;
      }[];
    };

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

function getSupabase() {
  const url =
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing Supabase URL or service role key."
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function getPrintfulMapping(
  product: DbProduct,
  headers: Record<string, string>
): Promise<PrintfulMappingResult> {
  const searchResponse = await fetch(
    `https://api.printful.com/sync/products?search=${encodeURIComponent(
      product.name
    )}`,
    {
      headers,
      cache: "no-store",
    }
  );

  const searchData = await searchResponse.json();

  if (!searchResponse.ok) {
    return {
      status: "printful_search_error",
      error:
        searchData?.error?.message ??
        `Printful search failed (${searchResponse.status})`,
    };
  }

const candidates: PrintfulProduct[] =
  searchData.result ?? [];

// Confirmed manual match for products whose names differ.
const manualProductMatches: Record<
  string,
  PrintfulProduct
> = {
    "drama-club-brand-dramatique-knit-sweater": {
    id: 502725089,
    name: 'Drama Club Brand "Dramatique" Relaxed Fit Knitted Crew neck Sweater',
  },
    "unisex-hoodie-e809abf7": {
  id: 497967027,
  name: 'Drama Club Brand "Paid in Full" Hyenas Unisex Hoodie',
},
    "unisex-hoodie-dc5b85f7": {
  id: 493046228,
  name: 'Drama Club Brand "Metal Face Hyena" Comic Book Unisex Hoodie',
},
"femme-tee": {
  id: 445122216,
  name: 'Drama Club "Femme" Big Face Logo Women\'s Relaxed T-Shirt',
},
"drama-club-black-short-sleeve-unisex-t-shirt-57a0b292": {
  id: 350829885,
  name: "Drama Club Black Short-Sleeve Unisex T-Shirt",
},
"coat-of-arms-long-sleeve-tee": {
  id: 454849384,
  name: 'Drama Club Brand "Coat of Arms" Long Sleeve Tee Shirt',
},
"drama-club-brand-drama-man-original-designer-unisex-classic-tee-b773bb65": {
  id: 405178178,
  name: 'Drama Club Brand "Drama Man" Original Designer Unisex Classic Tee',
},
"gta-unisex-classic-tee": {
  id: 440015271,
  name: 'Drama Club Brand "GTA" Unisex Classic Tee',
},
"drama-man-retro-comic-book-tee": {
  id: 456268778,
  name: 'Drama Club Brand "Drama Man" Retro Comic Book Unisex Tee',
},
"x-mas-tree": {
  id: 369894566,
  name: 'Drama Club Brand "X-Mas Tree" Knit Sweater',
},
"drama-club-brand-unisex-mesh-shorts-c3f8d16a": {
  id: 428752606,
  name: 'Drama Club Brand Red Mesh Shorts',
},
"drama-club-brand-unisex-mesh-shorts-8235245d": {
  id: 428752855,
  name: 'Drama Club Brand Baby Blu Mesh Shorts',
},
"drama-club-brand-unisex-mesh-shorts-1d00193e": {
  id: 428752626,
  name: 'Drama Club Brand Kelly Green Mesh Shorts',
},
"winter-pasture": {
  id: 369894390,
  name: 'Drama Club Brand Crew Neck Sweater "Winter Pasture"',
},
"hyena-head": {
  id: 369894859,
  name: 'Drama Club Brand Knit Crew Neck Sweater "Hyena Head"',
},
"merry-drama": {
  id: 355796187,
  name: 'Drama Club Brand "Merry Drama" Christmas Knit Sweater',
},
"drama-club-brand-school-house-rizzock-grey-kids-crew-neck-sweatshirt": {
  id: 502855795,
  name: 'Drama Club Brand "School House Rizzock" Kids Crew Neck Sweatshirt',
},
};

const manualMatch = manualProductMatches[product.id];

const exactMatches = candidates.filter(
  (candidate) =>
    normalize(candidate.name) === normalize(product.name)
);

if (!manualMatch && exactMatches.length === 0) {
  return {
    status: "manual_review_required",
    candidates: candidates.slice(0, 5).map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
    })),
  };
}

if (!manualMatch && exactMatches.length > 1) {
  return {
    status: "ambiguous_match",
    candidates: exactMatches.map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
    })),
  };
}

const matchedProduct = manualMatch ?? exactMatches[0];

  const detailsResponse = await fetch(
    `https://api.printful.com/sync/products/${matchedProduct.id}`,
    {
      headers,
      cache: "no-store",
    }
  );

  const detailsData = await detailsResponse.json();

  if (!detailsResponse.ok) {
    return {
      status: "printful_details_error",
      error:
        detailsData?.error?.message ??
        `Printful details failed (${detailsResponse.status})`,
    };
  }

  const variants: PrintfulVariant[] =
    detailsData.result?.sync_variants ?? [];

  const mapping: VariantMap = {};
  const colors = new Set<string>();
  const sizes = new Set<string>();

for (const variant of variants) {
  // Skip variants Printful has discontinued or marked ignored.
  if (
    variant.is_ignored ||
    variant.availability_status === "discontinued"
  ) {
    continue;
  }

  const color = variant.color?.trim() || "No color";
  const size = variant.size?.trim() || "No size";

    const catalogVariantId = variant.variant_id;
    const syncVariantId =
        variant.sync_variant_id ?? variant.id;
    if (
      typeof catalogVariantId !== "number" ||
      !Number.isFinite(catalogVariantId) ||
      (typeof syncVariantId !== "number" &&
        typeof syncVariantId !== "string") ||
      (typeof syncVariantId === "string" &&
        syncVariantId.trim() === "")
    ) {


return {
  status: "invalid_variant_data",
  error:
    "A variant is missing its catalog variant_id or sync_variant_id.",
};
}

    colors.add(color);
    sizes.add(size);

    mapping[color] ??= {};

    // Multiple variants for the same color and size
    // are not safe to choose automatically.
    if (mapping[color][size] !== undefined) {
      return {
        status: "duplicate_color_size",
        error: `Multiple variants found for ${color} / ${size}.`,
      };
    }

    mapping[color][size] = {
      variant_id: catalogVariantId,
      sync_variant_id: syncVariantId,
    };
  }

  if (Object.keys(mapping).length === 0) {
    return {
      status: "no_variants",
      error: "No usable Printful variants were returned.",
    };
  }

  return {
    status: "matched",
    printful_sync_product_id: matchedProduct.id,
    printful_product_name: matchedProduct.name,
    printful_variants: mapping,
    colors: [...colors],
    sizes: [...sizes],
    variant_count: variants.length,
  };
}

export async function POST(request: Request) {
  // This write route is local-development only.
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        success: false,
        error: "Mapping route is disabled in production.",
      },
      { status: 404 }
    );
  }

  const token = process.env.PRINTFUL_API_TOKEN;

  if (!token) {
    return NextResponse.json(
      {
        success: false,
        error: "Missing PRINTFUL_API_TOKEN.",
      },
      { status: 500 }
    );
  }

    let body: {
    mode?: string;
    confirm?: string;
    offset?: number;
    limit?: number;
    product_ids?: string[];
    };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid JSON body.",
      },
      { status: 400 }
    );
  }

  const mode = body.mode ?? "dry-run";

  if (mode !== "dry-run" && mode !== "apply") {
    return NextResponse.json(
      {
        success: false,
        error: 'Mode must be "dry-run" or "apply".',
      },
      { status: 400 }
    );
  }

  if (
    mode === "apply" &&
    body.confirm !== "APPLY_PRINTFUL_MAPPINGS"
  ) {
    return NextResponse.json(
      {
        success: false,
        error:
          'For apply mode, include confirm: "APPLY_PRINTFUL_MAPPINGS".',
      },
      { status: 400 }
    );
  }

  const requestedOffset = Number(body.offset ?? 0);
  const requestedLimit = Number(body.limit ?? 10);

  const offset = Math.max(
    Number.isFinite(requestedOffset) ? requestedOffset : 0,
    0
  );

  const limit = Math.min(
    Math.max(
      Number.isFinite(requestedLimit) ? requestedLimit : 10,
      1
    ),
    10
  );

    if (
    body.product_ids !== undefined &&
    (
      !Array.isArray(body.product_ids) ||
      body.product_ids.some(
        (id) => typeof id !== "string" || !id.trim()
      )
    )
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "product_ids must be an array of non-empty strings.",
      },
      { status: 400 }
    );
  }

  const productIds = body.product_ids
    ? [...new Set(body.product_ids.map((id) => id.trim()))]
    : [];

  const storeId = "6540743";

  const headers = {
    Authorization: `Bearer ${token}`,
    "X-PF-Store-Id": storeId,
  };

  try {
    const supabase = getSupabase();

    // Keep this product out of automatic mapping batches until it is
    // explicitly approved for mapping.
    const excludedProductId =
      "drama-club-brand-anti-gun-violence-knitted-crew-neck-sweater-86fc88b3";

    const baseQuery = supabase
      .from("products")
      .select("id, name", { count: "exact" })
      .eq("is_active", true)
      .is("printful_variants", null)
      .neq("id", excludedProductId)
      .order("name");

    const filteredQuery =
      productIds.length > 0
        ? baseQuery.in("id", productIds)
        : baseQuery;

    const {
      data: products,
      error: dbError,
      count,
    } = await filteredQuery.range(
      offset,
      offset + limit - 1
    );

    if (dbError) {
      return NextResponse.json(
        {
          success: false,
          error: dbError.message,
        },
        { status: 500 }
      );
    }

    const batch: DbProduct[] = products ?? [];

    let nextIndex = 0;
    const results: unknown[] = new Array(batch.length);

    const worker = async () => {
      while (true) {
        const index = nextIndex++;

        if (index >= batch.length) {
          return;
        }

        const product = batch[index];

        try {
          const result = await getPrintfulMapping(
            product,
            headers
          );

          if (result.status !== "matched") {
            results[index] = {
              product_id: product.id,
              product_name: product.name,
              ...result,
            };
            continue;
          }

          if (mode === "dry-run") {
            results[index] = {
              product_id: product.id,
              product_name: product.name,
              ...result,
              status: "ready_to_apply",
            };
            continue;
          }

          // Conditional update: do not overwrite a mapping
          // that another process has already added.
          const {
            data: updated,
            error: updateError,
          } = await supabase
            .from("products")
            .update({
              printful_variants: result.printful_variants,
              updated_at: new Date().toISOString(),
            })
            .eq("id", product.id)
            .is("printful_variants", null)
            .select("id")
            .maybeSingle();

          if (updateError) {
            results[index] = {
              product_id: product.id,
              product_name: product.name,
              status: "database_update_error",
              error: updateError.message,
            };
            continue;
          }

          results[index] = {
            product_id: product.id,
            product_name: product.name,
            printful_sync_product_id:
              result.printful_sync_product_id,
            variant_count: result.variant_count,
            status: updated
              ? "applied"
              : "skipped_already_mapped",
          };
        } catch {
          results[index] = {
            product_id: product.id,
            product_name: product.name,
            status: "request_error",
            error: "Could not process this product.",
          };
        }
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.min(3, batch.length) },
        () => worker()
      )
    );

    const countStatus = (status: string) =>
      results.filter(
        (item: any) => item?.status === status
      ).length;

    return NextResponse.json({
      success: true,
      mode,
      total_missing_mappings: count ?? null,
      batch_offset: offset,
      batch_limit: limit,
      returned_products: batch.length,
      ready_to_apply: countStatus("ready_to_apply"),
      applied: countStatus("applied"),
      needs_review: results.filter(
        (item: any) =>
          item?.status !== "ready_to_apply" &&
          item?.status !== "applied"
      ).length,
      next_offset: offset + batch.length,
      has_more: offset + batch.length < (count ?? 0),
      results,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not complete mapping operation.",
      },
      { status: 500 }
    );
  }
}
