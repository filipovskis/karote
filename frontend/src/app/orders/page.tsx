import type { Metadata } from "next";
import { OrdersList, RequireLogin } from "@/components/order-views";

export const metadata: Metadata = { title: "My orders", robots: { index: false } };

export default function OrdersPage() {
  return (
    <RequireLogin>
      <OrdersList />
    </RequireLogin>
  );
}
