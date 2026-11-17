import type { Metadata } from "next";
import { CampaignsView } from "@/components/campaigns/CampaignsView";

export const metadata: Metadata = { title: "Campanhas" };

export default function Page() {
  return <CampaignsView />;
}
