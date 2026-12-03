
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
    // Search Printful for the synced hoodie
    const searchResponse = await fetch(
      "https://api.printful.com/sync/products?search=Classic%20Drama%20Hoodie",
      { headers, cache: "no-store" }
    );

    const searchData = await searchResponse.json();

    if (!searchResponse.ok) {
      return NextResponse.json(
        {
          success: false,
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

    // Retrieve the product's full variant details
    const detailsResponse = await fetch(
      `https://api.printful.com/sync/products/${product.id}`,
      { headers, cache: "no-store" }
    );

    const detailsData = await detailsResponse.json();

    if (!detailsResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          error: detailsData?.error?.message ?? "Product details failed",
        },
        { status: detailsResponse.status }
      );
    }

    return NextResponse.json({
      success: true,
      product: detailsData.result.sync_product.name,
      variants: detailsData.result.sync_variants.map(
        (variant: {
          name?: string;
          size?: string;
          color?: string;
          variant_id?: number;
          id?: number;
        }) => ({
          name: variant.name,
          size: variant.size,
          color: variant.color,
          variant_id: variant.variant_id,
          sync_variant_id: variant.id,
        })
      ),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach Printful API" },
      { status: 500 }
    );
  }
}
