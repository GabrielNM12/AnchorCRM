import type { Metadata } from "next";
import { ProfilesView } from "@/components/profiles/ProfilesView";

export const metadata: Metadata = { title: "Perfis" };

export default function Page() {
  return <ProfilesView />;
}
