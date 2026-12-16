
import { NextResponse } from "next/server";

export async function GET() {
  const token = process.env.PRINTFUL_API_TOKEN;
  const storeId = "6540743";

  if (!token) {
    return NextResponse.json(
      { success: false, error: "PRINTFUL_API_TOKEN is missing" },
      { status: 500 }
    );
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    "X-PF-Store-Id": storeId,
  };

  try {
    // Find the synced hoodie in the Printful store.
    const searchResponse = await fetch(
      "https://api.printful.com/sync/products?search=Classic%20Drama%20Hoodie",
      { headers, cache: "no-store" }
    );

    const searchData = await searchResponse.json();

    if (!searchResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          step: "product_search",
          error: searchData?.error?.message ?? "Product search failed",
        },
        { status: searchResponse.status }
      );
    }

    const product = searchData.result?.find(
      (item: { name?: string }) =>
        item.name?.toLowerCase() === "classic drama hoodie"
    );

    if (!product) {
      return NextResponse.json({
        success: false,
        error: "Classic Drama Hoodie was not found in Printful",
        searchResults: searchData.result?.map(
          (item: { id: number; name: string }) => ({
            id: item.id,
            name: item.name,
          })
        ),
      });
    }

    // Retrieve the synced product's variants.
    const detailsResponse = await fetch(
      `https://api.printful.com/sync/products/${product.id}`,
      { headers, cache: "no-store" }
    );

    const detailsData = await detailsResponse.json();

    if (!detailsResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          step: "product_details",
          error: detailsData?.error?.message ?? "Product details failed",
        },
        { status: detailsResponse.status }
      );
    }

    const syncVariants = detailsData.result?.sync_variants ?? [];
    const variants = [];

    // Check each catalog variant's North American availability.
    for (const variant of syncVariants) {
      const variantId = Number(variant.variant_id);

      if (!Number.isInteger(variantId) || variantId <= 0) {
        variants.push({
          name: variant.name,
          size: variant.size,
          color: variant.color,
          variant_id: variant.variant_id,
          sync_variant_id: variant.id,
          availabilityError: "Invalid catalog variant ID",
        });

        continue;
      }

      const availabilityResponse = await fetch(
        `https://api.printful.com/v2/catalog-variants/${variantId}/availability?selling_region_name=north_america`,
        {
          headers,
          cache: "no-store",
        }
      );

      const availabilityData = await availabilityResponse.json();

      variants.push({
        name: variant.name,
        size: variant.size,
        color: variant.color,
        variant_id: variantId,
        sync_variant_id: variant.id,
        availabilityStatus: availabilityResponse.status,
        availability: availabilityResponse.ok
          ? availabilityData.data
          : null,
        availabilityError: availabilityResponse.ok
          ? null
          : availabilityData?.error?.message ??
            availabilityData?.message ??
            "Availability lookup failed",
      });
    }

    return NextResponse.json({
      success: true,
      product: detailsData.result.sync_product.name,
      printfulProductId: product.id,
      region: "north_america",
      variantCount: variants.length,
      variants,
    });
  } catch (error) {
    console.error("Printful hoodie availability error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Could not complete Printful availability lookup",
      },
      { status: 500 }
    );
  }
}
