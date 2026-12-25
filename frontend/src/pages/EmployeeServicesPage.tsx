import { CalendarDays, Loader2, Shield, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";

import { api, ApiError } from "../lib/api";
import type { EmployeeMeResponse } from "../types/api";

export function EmployeeServicesPage() {
  const [data, setData] = useState<EmployeeMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEmployeeMe()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load employee profile.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Retrieving authorized employee record via MCP...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
        {error ?? "Employee record unavailable."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
        <Shield className="h-4 w-4 shrink-0" />
        <span>
          Fixed server-controlled synthetic demo principal: <strong>{data.authorized_employee_id}</strong>{" "}
          (mode: <code className="font-mono">{data.auth_mode}</code>). This is{" "}
          <strong>not</strong> real enterprise authentication, SSO, or production RBAC. No
          employee-ID switcher is exposed in the UI; access checks are enforced server-side in API
          guardrails and MCP tools.
        </span>
      </div>

      {/* Profile card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
            <UserCheck className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {data.profile.display_name}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {data.profile.role} · {data.profile.department}
            </p>
          </div>
          <span className="ml-auto rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium capitalize text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            {data.profile.employment_status}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-xs sm:grid-cols-3 dark:border-slate-800">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Employee ID</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {data.profile.employee_id}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Department</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
              {data.profile.department}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Joining Date</dt>
            <dd className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-white">
              {data.profile.joining_date}
            </dd>
          </div>
        </dl>
      </div>

      {/* Leave balances */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Leave Balances (Live from PostgreSQL via MCP)
          </h3>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {data.leave_balances.map((bal) => {
            const pct = bal.allocated_days > 0 ? Math.round((bal.used_days / bal.allocated_days) * 100) : 0;
            return (
              <div
                key={bal.leave_type}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-medium capitalize text-slate-500 dark:text-slate-400">
                  {bal.leave_type.replace("_", " ")} Leave
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold text-slate-900 dark:text-white">
                    {bal.remaining_days}
                  </span>
                  <span className="text-xs text-slate-500">days remaining</span>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Used: {bal.used_days}</span>
                  <span>Allocated: {bal.allocated_days}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
