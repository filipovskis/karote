import type { Metadata } from "next";
import { OrderDetail, RequireLogin } from "@/components/order-views";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  return (
    <RequireLogin>
      <OrderDetail id={Number(id)} />
    </RequireLogin>
  );
}
