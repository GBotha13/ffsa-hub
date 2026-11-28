import { NextResponse } from "next/server";
import { storeAdminClient } from "@/lib/store/db";
import { DELIVERY_COUNTRY, SA_PROVINCES } from "@/lib/store/shipping";
import { getShippingSettings } from "@/services/store";
import { NO_STORE } from "../_shared";

// GET /api/store/shipping — public. What the checkout needs to draw the
// delivery option before there is a cart:
//   200 { country: "ZA", provinces: [...nine names], feeCents, deliveryEnabled }
// feeCents is the flat, store-wide delivery fee in cents, added once per
// order. deliveryEnabled is true when at least one published product can be
// delivered. Whether THIS cart can be delivered is on POST /api/store/quote
// (deliveryAvailable, deliveryFeeCents). The server re-prices at checkout.
export async function GET() {
  const { data, error } = await getShippingSettings(storeAdminClient());
  if (error || !data) return NextResponse.json({ error: "We couldn't load the store. Try again.", code: "db_error" }, { status: 500, headers: NO_STORE });
  return NextResponse.json(
    { country: DELIVERY_COUNTRY, provinces: SA_PROVINCES, feeCents: data.feeCents, deliveryEnabled: data.deliveryProducts > 0 },
    { headers: NO_STORE }
  );
}
