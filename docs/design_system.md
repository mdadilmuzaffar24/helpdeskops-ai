# HelpDeskOps AI — Design System & Motion Specification

This document describes the visual identity, design tokens, component conventions, motion language, and accessibility safeguards implemented in **Phase 5**.

> **Scope note:** Phase 5 is a frontend-only UI/UX and motion refinement. All backend contracts, LangGraph orchestration, MCP tools, PostgreSQL schemas, Qdrant vector retrieval, security guardrails, and the fixed server-controlled synthetic demo principal (`E102`) remain unchanged.

---

## 1. Visual Direction

- **Product:** HelpDeskOps AI — Intelligent Enterprise HR & IT Service Desk Platform
- **Personality:** Crisp, trustworthy, modern, restrained, and operationally clear.
- **Anti-patterns avoided:** Excessive glassmorphism, indiscriminate card gradients, neon glow loops, decorative badge clutter, fake metrics/sparklines, simulated token streaming, and non-functional controls.

---

## 2. Color Tokens

Defined as CSS custom properties in [index.css](file:///c:/Users/adilm/Projects/helpdeskops-ai/frontend/src/index.css) with Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));`.

### Light Mode (`:root`)

| Token | Value | Usage |
| --- | --- | --- |
| `--bg-main` | `#F8FAFC` | Main workspace canvas |
| `--bg-sidebar` | `#FFFFFF` | Desktop sidebar & mobile drawer |
| `--bg-surface` | `#FFFFFF` | Primary cards, tables, modals, panels (`.hd-surface`) |
| `--bg-elevated` | `#F1F5F9` | Nested metadata wells, subtle controls (`.hd-elevated`) |
| `--text-primary` | `#0F172A` | Headings, primary copy, KPI values |
| `--text-secondary` | `#475569` | Body descriptions, secondary labels |
| `--text-muted` | `#64748B` | Captions, table headers, subtle timestamps |
| `--border-subtle` | `#E2E8F0` | Card/table/divider hairlines |
| `--border-strong` | `#CBD5E1` | Interactive control outlines |

### Dark Mode (`.dark`)

| Token | Value | Usage |
| --- | --- | --- |
| `--bg-main` | `#0B1120` | Main workspace canvas |
| `--bg-sidebar` | `#0E1628` | Desktop sidebar & mobile drawer |
| `--bg-surface` | `#111C30` | Primary cards, tables, modals, panels (`.hd-surface`) |
| `--bg-elevated` | `#172338` | Nested metadata wells, code/excerpt panels (`.hd-elevated`) |
| `--text-primary` | `#F8FAFC` | Headings, primary copy, KPI values |
| `--text-secondary` | `#94A3B8` | Body descriptions, chart labels |
| `--text-muted` | `#64748B` | Subtle captions and axis ticks |
| `--border-subtle` | `#26354D` | Card/table/divider hairlines |
| `--border-strong` | `#334663` | Interactive control outlines |

### Brand & Semantic Accents

| Token | Value | Role |
| --- | --- | --- |
| `--brand-primary` | `#6366F1` (Indigo) | Primary actions, active navigation, HR charts |
| `--brand-accent` | `#8B5CF6` (Violet) | Brand mark gradient pair, floating holiday accent |
| `--brand-cyan` | `#06B6D4` (Cyan) | MCP tools, IT policy charts, in-progress tickets |
| `--status-success` | `#10B981` (Emerald) | Healthy probes, passed evaluations, guardrails clear |
| `--status-warning` | `#F59E0B` (Amber) | Demo identity notice, unsupported/clarification states |
| `--status-error` | `#EF4444` (Rose) | Errors, security/authorization refusals, P1 priority |

---

## 3. Typography & Numeric Formatting

- **Primary UI font:** `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` (zero external font CDN requests for privacy and offline reliability).
- **Numeric alignment:** `.tabular-nums` applied to all KPI counters, durations (`ms`), similarity scores, timestamps, and ticket/chunk counts.
- **Monospace usage:** Reserved selectively for identifiers (`E102`, `IT-POL-007`, `run_id`, `ticket_id`), routes, model names, and measured durations.

---

## 4. Layout & Surface Utilities

- **Shell:** Collapsible desktop sidebar grouped into `WORKSPACE`, `SERVICE DESK`, `ENGINEERING`, and `PREFERENCES`, with a responsive slide-over mobile drawer (`Escape`-dismissible) and a clean topbar showing live backend health, theme toggle, and explicit `Synthetic Demo Mode · Principal: E102 (fixed)` indicator.
- **`.hd-surface`:** Primary card/panel with subtle shadow (`--shadow-card`) and 1px hairline border (`--border-subtle`).
- **`.hd-elevated`:** Recessed inner container for metadata cells, answer excerpts, and trace steps.
- **`.hd-brand-ring`:** Subtle indigo focus halo reserved for the AI Assistant composer.
- **`.hd-skeleton`:** Shimmer placeholder shown only during genuine loading states.

---

## 5. Motion System

Centralized in [motion.ts](file:///c:/Users/adilm/Projects/helpdeskops-ai/frontend/src/lib/motion.ts), powered by `motion/react` (Motion for React).

- **Shared easing curve:** `EASE_OUT_EXPO = [0.22, 1, 0.36, 1]` (crisp deceleration, zero bounce).
- **Timings:**
  - `micro`: `0.14s` (small toggles/press feedback)
  - `hover`: `0.18s` (interactive states)
  - `card`: `0.22s` (card/panel entrances)
  - `page`: `0.20s` (route transitions via `AnimatePresence mode="wait"`)
  - `modal`: `0.24s` (modals, slide-over drawers, toasts)
  - `stagger`: `0.045s` (subtle sequential card/node entrance)
- **Shared-layout spring:** `SPRING_NAV` (`stiffness: 420, damping: 36, mass: 0.8`) for the active sidebar pill (`layoutId="activeNavDesktop"` / `"activeNavMobile"`) and Evaluation console tab indicator (`layoutId="evalTabIndicator"`).
- **Numeric transitions:** `AnimatedNumber` interpolates smoothly between real backend values via `requestAnimationFrame` with cubic ease-out. It never fabricates placeholder values.

### Voice Visualizations (Truthful Semantics)

- **Recording waveform (`VoiceWaveform`):** Real-time HTML5 `<canvas>` waveform driven by the Web Audio API (`AudioContext` + `MediaStreamAudioSourceNode` + `AnalyserNode`) attached to the **existing** `MediaRecorder` `MediaStream` (no second microphone request, zero per-frame React state updates, complete resource cleanup on stop/cancel/unmount).
- **Playback indicator (`SpeakingIndicator`):** Lightweight CSS transform equalizer bars (`hd-speak-bar`) representing active TTS playback state. Explicitly **symbolic** — not claimed to be synchronized to live Web Speech audio frequencies.

---

## 6. Data Visualization Rules (Recharts)

Charts on the **Overview** page use `recharts` (`ResponsiveContainer`, `PieChart`, `BarChart`) with theme-aware tooltips:

- **Policy Knowledge Distribution:** Real HR vs. IT document counts (`GET /api/v1/knowledge/stats`).
- **Recorded Agent Requests by Route:** Real aggregate counts by route (`GET /api/v1/agent/stats`).
- **Ticket Status Distribution:** Real counts computed from loaded tickets (`GET /api/v1/tickets`).

No fabricated time series, trends, productivity gains, SLA percentages, or resolution rates are ever plotted.

---

## 7. Accessibility & Reduced Motion

- Global `@media (prefers-reduced-motion: reduce)` CSS rule and an in-app **Reduce interface motion** toggle in **Settings** (persisted in `localStorage` under `helpdeskops_preferences_v1`, applied via `.reduce-motion` on `<html>` and `<MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>`).
- Keyboard navigation and focus rings across interactive buttons, forms, and tabs.
- `Escape` key closes mobile navigation drawer, Support Ticket detail drawer, and Create Ticket modal.
- `aria-live="polite"` on AI Assistant request status messages, `aria-label` on icon-only controls, `role="dialog"`/`aria-modal="true"` on modal/drawer dialogs, and `role="alert"` on error callouts.
- Untrusted assistant text rendered exclusively through `SafeMarkdownText` (zero `dangerouslySetInnerHTML`).
