import type { Metadata } from "next";
import { AccountClient } from "@/components/account-client";
import { RequireLogin } from "@/components/order-views";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default function AccountPage() {
  return (
    <RequireLogin>
      <AccountClient />
    </RequireLogin>
  );
}
