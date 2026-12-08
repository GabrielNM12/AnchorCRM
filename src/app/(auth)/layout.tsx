import Link from "next/link";

/** Telas de entrada: login, cadastro e aguardando aprovação. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 px-4 py-12">
      <Link href="/login" className="flex items-center gap-2.5 text-navy">
        <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="5" r="2" />
          <path d="M12 7v14M5 12H3a9 9 0 0 0 18 0h-2M8 10h8" />
        </svg>
        <span className="text-xl font-semibold tracking-tight">AnchorCRM</span>
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm">{children}</div>
    </div>
  );
}
