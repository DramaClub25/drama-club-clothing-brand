
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const allowedStatuses = [
  "unfulfilled",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

type FulfillmentStatus = (typeof allowedStatuses)[number];

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    // 1. Verify the signed-in user.
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    // 2. Verify administrator access.
    if (
      !process.env.ADMIN_USER_ID ||
      user.id !== process.env.ADMIN_USER_ID
    ) {
      return NextResponse.json(
        { error: "Forbidden." },
        { status: 403 }
      );
    }

    const { id } = await params;

    // 3. Validate request body.
    const body: unknown = await request.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;
    const status = payload.fulfillment_status;

    if (
      typeof status !== "string" ||
      !allowedStatuses.includes(status as FulfillmentStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid fulfillment status." },
        { status: 400 }
      );
    }

    const carrier = payload.shipping_carrier;
    const tracking = payload.tracking_number;

    if (
      (carrier !== undefined &&
        carrier !== null &&
        typeof carrier !== "string") ||
      (tracking !== undefined &&
        tracking !== null &&
        typeof tracking !== "string")
    ) {
      return NextResponse.json(
        { error: "Carrier and tracking number must be text." },
        { status: 400 }
      );
    }

    const shippingCarrier =
      typeof carrier === "string" ? carrier.trim() : null;

    const trackingNumber =
      typeof tracking === "string" ? tracking.trim() : null;

    if (
      (shippingCarrier?.length ?? 0) > 100 ||
      (trackingNumber?.length ?? 0) > 200
    ) {
      return NextResponse.json(
        { error: "Carrier or tracking number is too long." },
        { status: 400 }
      );
    }

    // 4. Fetch the existing order.
    const admin = createAdminClient();

    const { data: existingOrder, error: fetchError } = await admin
      .from("orders")
      .select("id, shipped_at, delivered_at")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      console.error("Fulfillment lookup failed:", fetchError);

      return NextResponse.json(
        { error: "Unable to find the order." },
        { status: 500 }
      );
    }

    if (!existingOrder) {
      return NextResponse.json(
        { error: "Order not found." },
        { status: 404 }
      );
    }

    // 5. Preserve historical timestamps.
    const now = new Date().toISOString();

    const shippedAt =
      status === "shipped" || status === "delivered"
        ? existingOrder.shipped_at ?? now
        : existingOrder.shipped_at;

    const deliveredAt =
      status === "delivered"
        ? existingOrder.delivered_at ?? now
        : existingOrder.delivered_at;

    // 6. Save fulfillment changes.
    const { data: updatedOrder, error: updateError } = await admin
      .from("orders")
      .update({
        fulfillment_status: status,
        shipping_carrier: shippingCarrier,
        tracking_number: trackingNumber,
        shipped_at: shippedAt,
        delivered_at: deliveredAt,
        updated_at: now,
      })
      .eq("id", id)
      .select()
      .single();

    if (updateError) {
      console.error("Fulfillment update failed:", updateError);

      return NextResponse.json(
        { error: "Unable to update fulfillment." },
        { status: 500 }
      );
    }

    // Email notifications are intentionally paused.
    // Fulfillment updates do not depend on an email provider.

    return NextResponse.json({
      order: updatedOrder,
      notification_status: "paused",
    });
  } catch (error) {
    console.error("Fulfillment API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
