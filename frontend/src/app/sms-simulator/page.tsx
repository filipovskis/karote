import type { Metadata } from "next";
import { SmsSimulator } from "@/components/sms-simulator";

export const metadata: Metadata = { title: "SMS simulator", robots: { index: false } };

export default function SmsSimulatorPage() {
  return <SmsSimulator />;
}
