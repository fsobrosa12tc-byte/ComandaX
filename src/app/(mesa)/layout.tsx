import type { ReactNode } from "react";

export default function MesaLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-50">
      <div className="mx-auto min-h-screen w-full max-w-[428px] border-x border-slate-800/80 bg-[#090E1A]">
        {children}
      </div>
    </div>
  );
}
