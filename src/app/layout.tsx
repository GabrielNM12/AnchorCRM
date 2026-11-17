import type { Metadata } from "next";
import { GeistMono, GeistSans } from "geist/font";
import { Sidebar } from "@/components/Sidebar";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AnchorCRM", template: "%s · AnchorCRM" },
  description: "Reativação de contatos por WhatsApp com mensagens personalizadas por IA.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ToastProvider>
          <div className="flex min-h-full flex-col md:flex-row">
            <Sidebar />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
