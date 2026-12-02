
import { NextResponse } from "next/server";

export async function GET() {
  const token = process.env.PRINTFUL_API_TOKEN;

  if (!token) {
    return NextResponse.json(
      { success: false, error: "PRINTFUL_API_TOKEN is missing" },
      { status: 500 }
    );
  }

  try {
    const response = await fetch("https://api.printful.com/stores", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          printfulStatus: response.status,
          error: data?.error?.message ?? "Printful API request failed",
        },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Printful API connected",
      stores: data.result,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach Printful API" },
      { status: 500 }
    );
  }
}
