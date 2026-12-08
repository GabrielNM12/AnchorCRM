import { Sidebar } from "@/components/Sidebar";

/** Telas da ferramenta: só para quem está logado e aprovado (o proxy garante). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <Sidebar />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
