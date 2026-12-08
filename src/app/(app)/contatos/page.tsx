import type { Metadata } from "next";
import { ContactsView } from "@/components/contacts/ContactsView";

export const metadata: Metadata = { title: "Contatos" };

export default function Page() {
  return <ContactsView />;
}
