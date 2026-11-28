# Store flat-fee shipping (server side)

One flat delivery fee per order, store-wide, South Africa only. Pickup at the
base is always free. No migration: it uses the 412/413 columns.

## Rules
- `fulfilment: "delivery"` is allowed only when the cart has something that
  ships (a physical or Print + Digital line bought for yourself) and EVERY such
  line's product has `allow_delivery = true`. Digital lines ride along.
  Otherwise 400 `delivery_unavailable`.
- Delivery needs a phone (normalised to `+27…`) and a full SA address
  (line1, city, province of the nine, 4-digit postal code; line2 and suburb
  optional; country, if sent, must be ZA).
- `total = subtotal + delivery_fee - coupon`. The coupon only ever discounts
  the merchandise (DB check `discount_cents <= subtotal_cents`), so a 100% code
  still leaves the fee to pay (the order is only "free" when the total is R0,
  which needs a fee of R0). The fee is read on the server; nothing the client
  sends can set it.
- `store_orders.delivery_cents`, `delivery_address` and `fulfilment_method` are
  written by the checkout route; PayFast, Stripe and EFT use `total_cents`.

## Where the fee lives today
There is no settings table, so the fee is kept in the existing
`store_products.delivery_fee_cents` column: the store-wide fee is the highest
value across every `ships = true` product, and `PATCH /api/store/admin/shipping`
writes the same value to all of them (`services/store.ts`:
`getShippingSettings` / `getShippingFeeCents` / `setShippingFeeCents`). Product
forms never write the fee. Limitation: with no shipping product yet the fee has
nowhere to live (409 `no_shipping_products`).

## Schema proposal (NOT written; needs Jack's go and a numbered migration)
```sql
CREATE TABLE IF NOT EXISTS public.store_settings (
  id                  boolean PRIMARY KEY DEFAULT true CHECK (id),   -- single row, like equipment_settings
  shipping_fee_cents  integer NOT NULL DEFAULT 0 CHECK (shipping_fee_cents BETWEEN 0 AND 1000000),
  updated_by          uuid REFERENCES public.users (id) ON DELETE SET NULL,
  updated_at          timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.store_settings (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.store_settings TO authenticated;
CREATE POLICY "store settings: staff read"  ON public.store_settings FOR SELECT TO authenticated USING (public.store_can_view());
CREATE POLICY "store settings: staff write" ON public.store_settings FOR UPDATE TO authenticated USING (public.store_can_manage()) WITH CHECK (public.store_can_manage());
GRANT ALL ON public.store_settings TO service_role;
```
Then `getShippingSettings` reads `shipping_fee_cents` from that row and
`setShippingFeeCents` updates it; routes, tests and the API contract do not change.
