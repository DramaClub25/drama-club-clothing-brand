
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const token = process.env.PRINTFUL_API_TOKEN;

  if (!token) {
    return NextResponse.json(
      { success: false, error: "PRINTFUL_API_TOKEN is missing" },
      { status: 500 }
    );
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const recipient = body?.recipient;
  const items = body?.items;

  if (
    !recipient ||
    typeof recipient.country_code !== "string" ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Recipient and at least one item are required",
      },
      { status: 400 }
    );
  }

const validItems = items.every(
  (item: { variant_id?: number; quantity?: number }) =>
    typeof item.variant_id === "number" &&
    Number.isInteger(item.variant_id) &&
    item.variant_id > 0 &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0 &&
    item.quantity <= 99
);

  if (!validItems) {
    return NextResponse.json(
      {
        success: false,
        error: "Each item needs a valid variant_id and quantity",
      },
      { status: 400 }
    );
  }

  try {
    const response = await fetch(
      "https://api.printful.com/shipping/rates",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-PF-Store-Id": "6540743",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          recipient: {
            country_code: recipient.country_code,
            state_code: recipient.state_code,
            city: recipient.city,
            zip: recipient.zip,
            address1: recipient.address1,
          },
          items: items.map(
            (item: { variant_id: number; quantity: number }) => ({
              variant_id: item.variant_id,
              quantity: item.quantity,
            })
          ),
          currency: "USD",
          locale: "en_US",
        }),
        cache: "no-store",
      }
    );

    const data = await response.json();
    console.log(
  "PRINTFUL SHIPPING RATES:",
  JSON.stringify(data.result, null, 2)
);

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          printfulStatus: response.status,
          error: data?.error?.message ?? "Printful shipping request failed",
        },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      rates: data.result,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach Printful API" },
      { status: 500 }
    );
  }
}
