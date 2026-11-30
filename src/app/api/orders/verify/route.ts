import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { sendOrderPaidCustomerSMS } from "@/lib/arkesel-sms";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get("reference");
    const orderNumber = searchParams.get("order");
    const simulated = searchParams.get("simulated") === "true";

    if (!reference) {
      return NextResponse.json(
        { error: "Payment reference is required." },
        { status: 400 }
      );
    }

    const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
    const isLiveKey = paystackSecret?.startsWith("sk_live_");
    const isRealKey = !!paystackSecret && !paystackSecret.includes("placeholder");

    let paymentVerified = false;
    let paymentDetails: any = {
      reference,
      status: "pending",
      channel: "mobile_money",
      amount: 0,
      paid_at: new Date().toISOString(),
      gateway_response: "Pending verification",
    };

    // If real secret key is configured and not in simulated mode, call Paystack Verify
    if (isRealKey && !simulated) {
      try {
        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: {
              Authorization: `Bearer ${paystackSecret}`,
            },
            cache: "no-store",
          }
        );

        const verifyJson = await verifyRes.json();

        if (verifyJson.status && verifyJson.data?.status === "success") {
          paymentVerified = true;
          paymentDetails = {
            reference: verifyJson.data.reference,
            status: verifyJson.data.status,
            channel: verifyJson.data.channel || "mobile_money",
            amount: (verifyJson.data.amount || 0) / 100,
            paid_at: verifyJson.data.paid_at || new Date().toISOString(),
            gateway_response: verifyJson.data.gateway_response || "Successful",
            customer_email: verifyJson.data.customer?.email,
          };
        } else {
          console.warn("[Orders Verify] Paystack verify response:", verifyJson.message || verifyJson.data?.status);
          paymentVerified = false;
          paymentDetails.status = verifyJson.data?.status || "failed";
          paymentDetails.gateway_response = verifyJson.message || verifyJson.data?.gateway_response || "Payment not completed";
        }
      } catch (err: any) {
        console.error("[Orders Verify] Error calling Paystack verify:", err.message);
        paymentVerified = false;
      }
    } else if (simulated && !isLiveKey) {
      // Local development test sandbox verification only when not on live keys
      paymentVerified = true;
      paymentDetails.status = "success";
      paymentDetails.gateway_response = "Simulated Approval";
    }

    // Update order in Supabase
    let updatedOrder: any = null;

    if (isSupabaseConfigured && paymentVerified) {
      try {
        const client = getServiceSupabase();

        // 1. Fetch current order state to guarantee strict idempotency (send SMS only ONCE)
        let checkQuery = client
          .from("orders")
          .select("id, order_number, payment_status, customer_name, customer_phone, total_amount");

        if (orderNumber) {
          checkQuery = checkQuery.eq("order_number", orderNumber);
        } else {
          checkQuery = checkQuery.eq("paystack_reference", reference);
        }

        const { data: existingOrder } = await checkQuery.maybeSingle();
        const wasAlreadyPaid = existingOrder?.payment_status === "paid";

        let query = client
          .from("orders")
          .update({
            payment_status: "paid",
            order_status: "processing",
            paystack_reference: reference,
            updated_at: new Date().toISOString(),
          });

        if (orderNumber) {
          query = query.eq("order_number", orderNumber);
        } else {
          query = query.eq("paystack_reference", reference);
        }

        const { data: dbUpdated, error: updateErr } = await query
          .select(`*, items:order_items(*)`)
          .single();

        if (updateErr) {
          console.warn("[Orders Verify] Supabase update warning:", updateErr.message);
        } else {
          updatedOrder = dbUpdated;
          // Only send SMS once when transition to paid occurs
          if (!wasAlreadyPaid && updatedOrder?.customer_phone) {
            sendOrderPaidCustomerSMS(updatedOrder).catch((e) =>
              console.warn("[Orders Verify] SMS notify error:", e)
            );
          } else if (wasAlreadyPaid) {
            console.log(
              `[Orders Verify] Order #${updatedOrder?.order_number || orderNumber} was already paid. Skipping duplicate SMS dispatch.`
            );
          }
        }
      } catch (dbErr) {
        console.error("[Orders Verify] DB update exception:", dbErr);
      }
    }

    return NextResponse.json({
      success: true,
      verified: paymentVerified,
      reference,
      order_number: orderNumber || updatedOrder?.order_number,
      payment: paymentDetails,
      order: updatedOrder,
    });
  } catch (error: any) {
    console.error("[Orders Verify] Exception:", error);
    return NextResponse.json(
      { error: error.message || "Failed to verify payment" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const reference = body.reference;
  const orderNumber = body.order || body.order_number;
  const simulated = body.simulated === true;

  const url = new URL(request.url);
  url.searchParams.set("reference", reference || "");
  if (orderNumber) url.searchParams.set("order", orderNumber);
  if (simulated) url.searchParams.set("simulated", "true");

  return GET(new NextRequest(url.toString(), { headers: request.headers }));
}
