import { CalendarDays, Shield, UserCheck } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { AnimatedNumber } from "../components/AnimatedNumber";
import { api, ApiError } from "../lib/api";
import { CARD_TRANSITION, MOTION_TIMINGS } from "../lib/motion";
import type { EmployeeMeResponse } from "../types/api";

const LEAVE_COLORS: Record<string, { bar: string; stroke: string; badge: string }> = {
  annual: {
    bar: "bg-indigo-600",
    stroke: "#6366F1",
    badge: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300",
  },
  sick: {
    bar: "bg-cyan-500",
    stroke: "#06B6D4",
    badge: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300",
  },
  floating_holiday: {
    bar: "bg-violet-500",
    stroke: "#8B5CF6",
    badge: "bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300",
  },
};

function LeaveRing({ pct, stroke }: { pct: number; stroke: string }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0" aria-hidden="true">
      <circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        className="text-slate-100 dark:text-slate-800"
      />
      <motion.circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        transform="rotate(-90 28 28)"
      />
      <text
        x="28"
        y="32"
        textAnchor="middle"
        fontSize="11"
        fontWeight="600"
        className="fill-slate-700 dark:fill-slate-200 tabular-nums"
      >
        {clamped}%
      </text>
    </svg>
  );
}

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
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="hd-skeleton h-12 w-full rounded-xl" />
        <div className="hd-skeleton h-44 w-full rounded-xl" />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="hd-skeleton h-40 rounded-xl" />
          <div className="hd-skeleton h-40 rounded-xl" />
          <div className="hd-skeleton h-40 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-3xl rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
      >
        {error ?? "Employee record unavailable."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Employee Services
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Authorized profile metadata and live leave balances retrieved from PostgreSQL through MCP
          tools.
        </p>
      </div>

      {/* Honest demo identity disclosure */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={CARD_TRANSITION}
        className="flex flex-wrap items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/45 dark:text-amber-200"
      >
        <Shield className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Fixed server-controlled synthetic demo principal:{" "}
          <strong className="font-mono">{data.authorized_employee_id}</strong> (mode:{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px] dark:bg-amber-900/60">
            {data.auth_mode}
          </code>
          ). This is <strong>not</strong> real enterprise authentication, SSO, or production RBAC.
          No employee-ID switcher is exposed in the UI; authorization checks run server-side in API
          guardrails and MCP tools.
        </span>
      </motion.div>

      {/* Profile card */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...CARD_TRANSITION, delay: 0.05 }}
        className="hd-surface rounded-xl p-6"
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <UserCheck className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {data.profile.display_name}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {data.profile.role} · {data.profile.department}
            </p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium capitalize text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {data.profile.employment_status}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-xs sm:grid-cols-3 dark:border-slate-800">
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-slate-500 dark:text-slate-400">Employee ID</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {data.profile.employee_id}
            </dd>
          </div>
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-slate-500 dark:text-slate-400">Department</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
              {data.profile.department}
            </dd>
          </div>
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-slate-500 dark:text-slate-400">Joining Date</dt>
            <dd className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-white">
              {data.profile.joining_date}
            </dd>
          </div>
        </dl>
      </motion.section>

      {/* Leave balances */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Leave Balances (Live from PostgreSQL via MCP)
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Utilization shown as used / allocated
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {data.leave_balances.map((bal, idx) => {
            const pct =
              bal.allocated_days > 0 ? Math.round((bal.used_days / bal.allocated_days) * 100) : 0;
            const colors = LEAVE_COLORS[bal.leave_type] ?? LEAVE_COLORS.annual;
            return (
              <motion.div
                key={bal.leave_type}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...CARD_TRANSITION, delay: 0.1 + idx * MOTION_TIMINGS.stagger }}
                className="hd-surface rounded-xl p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${colors.badge}`}
                    >
                      {bal.leave_type.replace(/_/g, " ")}
                    </span>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                        <AnimatedNumber
                          value={bal.remaining_days}
                          decimals={Number.isInteger(bal.remaining_days) ? 0 : 1}
                        />
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        days left
                      </span>
                    </div>
                  </div>
                  <LeaveRing pct={pct} stroke={colors.stroke} />
                </div>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, pct)}%` }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className={`h-full rounded-full ${colors.bar}`}
                  />
                </div>
                <div className="mt-2 flex justify-between font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  <span>Used: {bal.used_days}</span>
                  <span>Allocated: {bal.allocated_days}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
