import type { Metadata } from "next";
import { PendingApproval } from "@/components/auth/PendingApproval";

export const metadata: Metadata = { title: "Aguardando liberação" };

export default function Page() {
  return <PendingApproval />;
}
