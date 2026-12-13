import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-[#090E1A] text-slate-50">{children}</div>;
}
