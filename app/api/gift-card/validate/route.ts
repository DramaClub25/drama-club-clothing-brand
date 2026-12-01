
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const { code, subtotal } = await request.json();

    if (
      typeof code !== "string" ||
      !code.trim() ||
      typeof subtotal !== "number" ||
      !Number.isFinite(subtotal) ||
      subtotal <= 0
    ) {
      return NextResponse.json(
        { error: "Please provide a valid gift card code and order subtotal." },
        { status: 400 }
      );
    }

    const subtotalCents = Math.round(subtotal * 100);

    const supabase = createAdminClient();

    // Find the gift card.
    const { data: card, error: cardError } = await supabase
      .from("gift_cards")
      .select("id, current_balance, status")
      .eq("code", code.trim().toUpperCase())
      .maybeSingle();

    if (cardError) {
      console.error("Gift card lookup failed:", cardError);

      return NextResponse.json(
        { error: "Unable to validate gift card." },
        { status: 500 }
      );
    }

    if (!card || card.status !== "active") {
      return NextResponse.json(
        { error: "Invalid or inactive gift card code." },
        { status: 400 }
      );
    }

    // Find other active reservations.
    const { data: reservations, error: reservationError } =
      await supabase
        .from("gift_card_redemptions")
        .select("amount")
        .eq("gift_card_id", card.id)
        .eq("status", "reserved")
        .gt("expires_at", new Date().toISOString());

    if (reservationError) {
      console.error(
        "Gift card reservation lookup failed:",
        reservationError
      );

      return NextResponse.json(
        { error: "Unable to check gift card balance." },
        { status: 500 }
      );
    }

    const reservedBalance = (reservations || []).reduce(
      (total, reservation) => total + Number(reservation.amount),
      0
    );

    const availableBalance =
      Number(card.current_balance) - reservedBalance;

    if (availableBalance <= 0) {
      return NextResponse.json(
        { error: "This gift card has no available balance." },
        { status: 400 }
      );
    }

    const amountApplied = Math.min(
      subtotalCents,
      availableBalance
    );

    return NextResponse.json({
      success: true,
      availableBalance,
      amountApplied,
      remainingMerchandiseBalance:
        subtotalCents - amountApplied,
    });
  } catch (error) {
    console.error("Gift card validation error:", error);

    return NextResponse.json(
      { error: "Unable to validate gift card. Please try again." },
      { status: 500 }
    );
  }
}
