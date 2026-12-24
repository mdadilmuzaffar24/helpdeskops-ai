import { ShieldCheck } from "lucide-react";

interface HeaderProps {
  version: string;
  environment: string | null;
}

export function Header({ version, environment }: HeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              HelpDeskOps AI
            </h1>
            <p className="text-xs text-slate-500">
              Enterprise HR &amp; IT Service Desk Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {environment && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 capitalize">
              {environment}
            </span>
          )}
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
            Phase 1 · v{version}
          </span>
        </div>
      </div>
    </header>
  );
}
