
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PRINTFUL_STORE_ID = "19169279";
const SELLING_REGION = "north_america";

const DEFAULT_BATCH_SIZE = 40;
const MAX_BATCH_SIZE = 40;
const REQUEST_DELAY_MS = 600;
const MAX_RETRIES = 3;

type VariantMapping = {
  variant_id?: number;
  sync_variant_id?: number;
};

type AuditVariant = {
  size?: string;
  color?: string;
  variant_id: number;
  sync_variant_id?: number;
};

type ProductRecord = {
  id: string;
  name: string;
  printful_variants: unknown;
};

type QueuedVariant = {
  productId: string;
  productName: string;
  variant: AuditVariant;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractVariants(mappings: unknown): AuditVariant[] {
  if (!mappings || typeof mappings !== "object" || Array.isArray(mappings)) {
    return [];
  }

  const record = mappings as Record<string, unknown>;
  const variants: AuditVariant[] = [];

  // Older flat mapping: { "M": 12345 }
  for (const [size, value] of Object.entries(record)) {
    const flatId = Number(value);

    if (Number.isInteger(flatId) && flatId > 0) {
      variants.push({
        size,
        variant_id: flatId,
      });
      continue;
    }

    // Nested mapping: { color: { size: { variant_id, sync_variant_id } } }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      continue;
    }

    for (const [nestedSize, nestedValue] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (
        !nestedValue ||
        typeof nestedValue !== "object" ||
        Array.isArray(nestedValue)
      ) {
        continue;
      }

      const mapping = nestedValue as VariantMapping;
      const variantId = Number(mapping.variant_id);

      if (Number.isInteger(variantId) && variantId > 0) {
        variants.push({
          color: size,
          size: nestedSize,
          variant_id: variantId,
          sync_variant_id: mapping.sync_variant_id,
        });
      }
    }
  }

  // Avoid duplicate catalog variant lookups within a product.
  const unique = new Map<number, AuditVariant>();

  for (const variant of variants) {
    if (!unique.has(variant.variant_id)) {
      unique.set(variant.variant_id, variant);
    }
  }

  return [...unique.values()];
}

async function checkAvailability(
  variant: AuditVariant,
  headers: Record<string, string>
) {
  const url =
    `https://api.printful.com/v2/catalog-variants/${variant.variant_id}` +
    `/availability?selling_region_name=${SELLING_REGION}`;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        headers,
        cache: "no-store",
      });

      const data = await response.json();

      if (response.status === 429 && attempt < MAX_RETRIES) {
        const retryAfterHeader = response.headers.get("Retry-After");
        const retryAfterSeconds = Number(retryAfterHeader);

        const message =
          data?.error?.message ?? data?.message ?? "";

        const resetMatch = String(message).match(
          /restored in (\d+(?:\.\d+)?) seconds/i
        );

        const waitMs =
          Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? retryAfterSeconds * 1000
            : resetMatch
              ? Number(resetMatch[1]) * 1000
              : 5000;

        await sleep(Math.max(waitMs, 2000));
        continue;
      }

      if (!response.ok) {
        return {
          ...variant,
          status: "lookup_error",
          httpStatus: response.status,
          error:
            data?.error?.message ??
            data?.message ??
            "Availability lookup failed",
        };
      }

      const techniques = data?.data?.techniques ?? [];

      const techniqueResults = techniques.map(
        (technique: {
          technique?: string;
          selling_regions?: {
            name?: string;
            availability?: string;
            placement_option_availability?: unknown[];
          }[];
        }) => {
          const region = technique.selling_regions?.find(
            (item) => item.name === SELLING_REGION
          );

          return {
            technique: technique.technique,
            availability: region?.availability ?? "unknown",
            placementOptions:
              region?.placement_option_availability ?? [],
          };
        }
      );

      const statuses = techniqueResults.map(
        (item: { availability: string }) => item.availability
      );

      let status = "unknown";

      if (
        statuses.includes("in stock") ||
        statuses.includes("stocked on demand")
      ) {
        status = "available";
      } else if (
        statuses.length > 0 &&
        statuses.every(
          (value: string) =>
            value === "out of stock" || value === "discontinued"
        )
      ) {
        status = "unavailable";
      }

      return {
        ...variant,
        status,
        httpStatus: response.status,
        techniques: techniqueResults,
        error: null,
      };
    } catch (error) {
      return {
        ...variant,
        status: "lookup_error",
        error:
          error instanceof Error
            ? error.message
            : "Unable to reach Printful",
      };
    }
  }

  return {
    ...variant,
    status: "lookup_error",
    error: "Printful rate limit retry attempts exceeded",
  };
}

export async function GET(request: Request) {
  try {
    // Verify admin access.
    const authClient = await createServerClient();

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user || user.id !== process.env.ADMIN_USER_ID) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const token = process.env.PRINTFUL_API_TOKEN;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "PRINTFUL_API_TOKEN is missing" },
        { status: 500 }
      );
    }

    // Read batch parameters.
    const url = new URL(request.url);

    const requestedOffset = Number(url.searchParams.get("offset") ?? 0);
    const requestedLimit = Number(
      url.searchParams.get("limit") ?? DEFAULT_BATCH_SIZE
    );

    if (
      !Number.isInteger(requestedOffset) ||
      requestedOffset < 0 ||
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Offset must be 0 or greater and limit must be a positive integer.",
        },
        { status: 400 }
      );
    }

    const offset = requestedOffset;
    const limit = Math.min(requestedLimit, MAX_BATCH_SIZE);

    const admin = createAdminClient();

    // Retrieve active products in stable, read-only pages.
    const products: ProductRecord[] = [];

    const pageSize = 500;
    let productOffset = 0;

    while (true) {
      const { data, error } = await admin
        .from("products")
        .select("id, name, printful_variants")
        .eq("is_active", true)
        .order("id", { ascending: true })
        .range(productOffset, productOffset + pageSize - 1);

      if (error) {
        console.error("Inventory audit product lookup:", error);

        return NextResponse.json(
          {
            success: false,
            error: "Unable to retrieve products from Supabase.",
          },
          { status: 500 }
        );
      }

      const page = (data ?? []) as ProductRecord[];
      products.push(...page);

      if (page.length < pageSize) break;

      productOffset += pageSize;
    }

    // Build the complete variant queue.
    const allVariants: QueuedVariant[] = [];
    const missingMappingProducts: {
      productId: string;
      productName: string;
    }[] = [];

    for (const product of products) {
      const variants = extractVariants(product.printful_variants);

      if (variants.length === 0) {
        missingMappingProducts.push({
          productId: product.id,
          productName: product.name,
        });
        continue;
      }

      allVariants.push(
        ...variants.map((variant) => ({
          productId: product.id,
          productName: product.name,
          variant,
        }))
      );
    }

    const totalVariants = allVariants.length;

    if (offset > totalVariants) {
      return NextResponse.json(
        {
          success: false,
          error: `Offset exceeds total variant count (${totalVariants}).`,
        },
        { status: 400 }
      );
    }

    // Only process the requested slice.
    const batch = allVariants.slice(offset, offset + limit);

    const headers = {
      Authorization: `Bearer ${token}`,
      "X-PF-Store-Id": PRINTFUL_STORE_ID,
    };

    // Sequential requests with a delay to respect Printful's rate limit.
    const results: {
      productId: string;
      productName: string;
      availability: Awaited<ReturnType<typeof checkAvailability>>;
    }[] = [];

    for (let i = 0; i < batch.length; i++) {
      if (i > 0) {
        await sleep(REQUEST_DELAY_MS);
      }

      const item = batch[i];

      const availability = await checkAvailability(
        item.variant,
        headers
      );

      results.push({
        productId: item.productId,
        productName: item.productName,
        availability,
      });
    }

    // Group only the variants checked in this batch.
    const productResults = new Map<
      string,
      {
        productId: string;
        productName: string;
        variants: typeof results[number]["availability"][];
      }
    >();

    for (const item of results) {
      if (!productResults.has(item.productId)) {
        productResults.set(item.productId, {
          productId: item.productId,
          productName: item.productName,
          variants: [],
        });
      }

      productResults.get(item.productId)!.variants.push(
        item.availability
      );
    }

    const variantResults = results.map((item) => item.availability);

    const nextOffset = offset + batch.length;
    const hasMore = nextOffset < totalVariants;

    const summary = {
      productsInBatch: productResults.size,
      productsMissingMappings: missingMappingProducts.length,
      variantsInBatch: variantResults.length,
      available: variantResults.filter(
        (item) => item.status === "available"
      ).length,
      unavailable: variantResults.filter(
        (item) => item.status === "unavailable"
      ).length,
      lookupErrors: variantResults.filter(
        (item) => item.status === "lookup_error"
      ).length,
      unknown: variantResults.filter(
        (item) => item.status === "unknown"
      ).length,
    };

    return NextResponse.json({
      success: true,
      region: SELLING_REGION,
      readOnly: true,
      progress: {
        offset,
        limit,
        checked: batch.length,
        totalVariants,
        nextOffset,
        hasMore,
      },
      summary,
      missingMappingProducts,
      products: [...productResults.values()],
    });
  } catch (error) {
    console.error("Printful inventory audit error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to complete Printful inventory audit.",
      },
      { status: 500 }
    );
  }
}
