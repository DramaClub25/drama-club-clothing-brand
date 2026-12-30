
import { createAdminClient } from "@/lib/supabase/admin";

type CreateDraftOrderInput = {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  shippingAddress: {
    line1: string;
    line2?: string | null;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
  items: {
    name: string;
    quantity: number;
    printful_variant_id: number;
  }[];
};

type PrintfulOrder = {
  id: number;
  status: string;
};

const RECOVERY_AFTER_MS = 10 * 60 * 1000;

export async function createPrintfulDraftOrder(
  input: CreateDraftOrderInput
): Promise<PrintfulOrder> {
  const token = process.env.PRINTFUL_API_TOKEN;
  const storeId = "6540743";
  const supabase = createAdminClient();

  if (!token) {
    throw new Error("PRINTFUL_API_TOKEN is missing.");
  }

  // Check for an order already linked in Supabase.
  const { data: savedOrder, error: lookupError } = await supabase
    .from("orders")
    .select(
      "printful_order_id, printful_status, printful_processing_started_at, printful_error"
    )
    .eq("id", input.orderId)
    .single();

  if (lookupError) {
    throw new Error(
      `Could not retrieve order from Supabase: ${lookupError.message}`
    );
  }

  if (savedOrder.printful_order_id) {
    return {
      id: savedOrder.printful_order_id,
      status: savedOrder.printful_status ?? "unknown",
    };
  }

  // First attempt: claim an order that has never been claimed.
  const claimTime = new Date().toISOString();

  const claimResult = await supabase
    .from("orders")
    .update({
      printful_processing_started_at: claimTime,
      printful_status: "processing",
      printful_error: null,
      updated_at: claimTime,
    })
    .eq("id", input.orderId)
    .is("printful_order_id", null)
    .is("printful_processing_started_at", null)
    .select("id")
    .maybeSingle();

  if (claimResult.error) {
    throw new Error(
      `Could not claim order for Printful processing: ${claimResult.error.message}`
    );
  }

  let activeClaimTime = claimTime;
  const claimedOrder = claimResult.data;

  // If already claimed, only reclaim a recorded failure that is old enough.
  if (!claimedOrder) {
    const previousClaim = savedOrder.printful_processing_started_at;
    const previousError = savedOrder.printful_error;

    const claimAge = previousClaim
      ? Date.now() - new Date(previousClaim).getTime()
      : 0;

    const canRecover =
      Boolean(previousError) &&
      Boolean(previousClaim) &&
      claimAge >= RECOVERY_AFTER_MS;

    if (!canRecover || !previousClaim || !previousError) {
      throw new Error(
        "This order is already claimed or requires manual investigation. No second draft was created."
      );
    }

    const recoveryTime = new Date().toISOString();

    const recoveryResult = await supabase
      .from("orders")
      .update({
        printful_processing_started_at: recoveryTime,
        printful_status: "processing",
        printful_error: null,
        updated_at: recoveryTime,
      })
      .eq("id", input.orderId)
      .is("printful_order_id", null)
      .eq("printful_processing_started_at", previousClaim)
      .eq("printful_error", previousError)
      .select("id")
      .maybeSingle();

    if (recoveryResult.error) {
      throw new Error(
        `Could not recover Printful processing: ${recoveryResult.error.message}`
      );
    }

    if (!recoveryResult.data) {
      throw new Error(
        "Another request changed this order while recovery was attempted. No second draft was created."
      );
    }

    activeClaimTime = recoveryTime;
  }

  try {
    // Always check Printful before attempting to create a draft.
    const existingResponse = await fetch(
      `https://api.printful.com/orders/@${encodeURIComponent(input.orderNumber)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-PF-Store-Id": storeId,
        },
        cache: "no-store",
      }
    );

    let printfulOrder: PrintfulOrder;
    let wasCreated = false;

    if (existingResponse.ok) {
      const existingData = await existingResponse.json();

      if (
        !existingData?.result?.id ||
        !existingData?.result?.status
      ) {
        throw new Error(
          "Printful returned an unexpected existing-order response."
        );
      }

      printfulOrder = {
        id: existingData.result.id,
        status: existingData.result.status,
      };
    } else {
      if (existingResponse.status !== 404) {
        const errorText = await existingResponse.text();

        throw new Error(
          `Printful lookup failed (${existingResponse.status}): ${errorText}`
        );
      }

        const orderItems = input.items.map((item) => ({
        sync_variant_id: item.printful_variant_id,
        quantity: item.quantity,
        }));

      if (
        orderItems.length === 0 ||
        orderItems.some(
        (item) =>
            !Number.isInteger(item.sync_variant_id) ||
            item.sync_variant_id <= 0 ||
            !Number.isInteger(item.quantity) ||
            item.quantity <= 0
        )
      ) {
        throw new Error("Invalid Printful order items.");
      }

      const response = await fetch(
        "https://api.printful.com/orders?confirm=false",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-PF-Store-Id": storeId,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            external_id: input.orderNumber,
            recipient: {
              name: input.customerName,
              email: input.customerEmail,
              phone: input.customerPhone ?? undefined,
              address1: input.shippingAddress.line1,
              address2: input.shippingAddress.line2 ?? undefined,
              city: input.shippingAddress.city,
              state_code: input.shippingAddress.state,
              country_code: input.shippingAddress.country,
              zip: input.shippingAddress.postal_code,
            },
            items: orderItems,
          }),
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          `Printful draft creation failed (${response.status}): ${
            data?.error?.message ?? JSON.stringify(data)
          }`
        );
      }

      if (
        !data?.result?.id ||
        !data?.result?.status
      ) {
        throw new Error(
          "Printful returned an unexpected draft-creation response."
        );
      }

      printfulOrder = {
        id: data.result.id,
        status: data.result.status,
      };

      wasCreated = true;
    }

    const now = new Date().toISOString();

    const { data: savedPrintfulOrder, error: updateError } =
      await supabase
        .from("orders")
        .update({
          printful_order_id: printfulOrder.id,
          printful_status: printfulOrder.status,
          printful_error: null,
          ...(wasCreated
            ? { printful_created_at: now }
            : {}),
          updated_at: now,
        })
        .eq("id", input.orderId)
        .eq("printful_processing_started_at", activeClaimTime)
        .is("printful_order_id", null)
        .select("printful_order_id")
        .maybeSingle();

    if (updateError) {
      throw new Error(
        `Printful order exists, but Supabase update failed: ${updateError.message}`
      );
    }

    if (savedPrintfulOrder?.printful_order_id !== printfulOrder.id) {
      throw new Error(
        "Printful order exists, but its ID could not be saved to Supabase."
      );
    }

    return printfulOrder;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown Printful error";

    await supabase
      .from("orders")
      .update({
        printful_status: "failed",
        printful_error: message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.orderId)
      .eq("printful_processing_started_at", activeClaimTime)
      .is("printful_order_id", null);

    throw error;
  }
}
