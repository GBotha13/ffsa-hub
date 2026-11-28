import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_SHIPPING_FEE_CENTS } from "@/lib/store/shipping";
import { getShippingSettings, setShippingFeeCents } from "@/services/store";
import { NO_STORE, readJson } from "../../_shared";
import { requireStoreStaff } from "../_guard";

// The store-wide flat delivery fee, in cents (one fee per order, South
// Africa only; pickup at the base is always free).
//
// GET   /api/store/admin/shipping  (store.view or store.manage)
//   200 { feeCents, deliveryProducts }   deliveryProducts = published products that can be delivered
// PATCH /api/store/admin/shipping  (store.manage)  body { feeCents: integer 0…1_000_000 }
//   200 { success: true, feeCents, updated }
//   400 { error, code: "invalid_fee", field: "feeCents" }
//   409 { error, code: "no_shipping_products" }  (no product ships yet, so the fee has nowhere to live)
// PUT behaves exactly like PATCH.
//   401 / 403 from the staff guard; 500 { error, code: "db_error" }
// Delivery itself is switched on per product (allow_delivery on the product).
export async function GET() {
  const guard = await requireStoreStaff("view");
  if (!guard.ok) return guard.response;
  const { data, error } = await getShippingSettings(guard.supabase);
  if (error || !data) return NextResponse.json({ error: "We couldn't load the delivery fee. Try again.", code: "db_error" }, { status: 500, headers: NO_STORE });
  return NextResponse.json(data, { headers: NO_STORE });
}

const body = z.object({ feeCents: z.number().int().min(0).max(MAX_SHIPPING_FEE_CENTS) }).strict();

export async function PATCH(request: Request) {
  const guard = await requireStoreStaff("manage");
  if (!guard.ok) return guard.response;
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "The delivery fee is a whole number of cents, from 0 to R10 000.", code: "invalid_fee", field: "feeCents" },
      { status: 400, headers: NO_STORE }
    );
  }
  const { data, error } = await setShippingFeeCents(guard.supabase, parsed.data.feeCents);
  if (error) return NextResponse.json({ error: "We couldn't save the delivery fee. Try again.", code: "db_error" }, { status: 500, headers: NO_STORE });
  // The fee lives on the shipping products, so with none there's nowhere to keep it.
  if (!data) return NextResponse.json({ error: "Add a physical product or a Print + Digital bundle first, then set the delivery fee.", code: "no_shipping_products" }, { status: 409, headers: NO_STORE });
  return NextResponse.json({ success: true, feeCents: parsed.data.feeCents, updated: data }, { headers: NO_STORE });
}

// PUT is the same as PATCH: the body is the whole setting.
export const PUT = PATCH;
