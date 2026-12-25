"""Real LangGraph conditional StateGraph for HelpDeskOps AI service desk workflows."""

import logging
import time
from typing import Any

from langgraph.graph import END, START, StateGraph

from app.agent.router import classify_and_route
from app.agent.state import AgentState, record_trace, utc_now_iso
from app.core.config import Settings
from app.mcp.client import ALLOWED_MCP_TOOLS, HelpDeskMCPClient
from app.security.input_guardrails import evaluate_input_guardrails
from app.security.pii_redaction import redact_object, redact_sensitive_text
from app.services.knowledge_service import KnowledgeService

logger = logging.getLogger(__name__)


def _format_employee_profile(profile: dict[str, Any]) -> str:
    return (
        f"Here is your authorized employee profile:\n"
        f"- Employee ID: {profile.get('employee_id')}\n"
        f"- Name: {profile.get('display_name')}\n"
        f"- Department: {profile.get('department')}\n"
        f"- Role: {profile.get('role')}\n"
        f"- Status: {profile.get('employment_status')}\n"
        f"- Joining Date: {profile.get('joining_date')}"
    )


def _format_leave_balance(employee_id: str, balances: list[dict[str, Any]]) -> str:
    lines = [f"Here is the current leave balance on file for {employee_id}:"]
    for b in balances:
        label = str(b.get("leave_type", "")).replace("_", " ").title()
        lines.append(
            f"- {label}: {b.get('remaining_days')} remaining "
            f"(allocated: {b.get('allocated_days')}, used: {b.get('used_days')})"
        )
    return "\n".join(lines)


def _format_ticket_created(ticket: dict[str, Any], deduplicated: bool, redacted_cats: list[str]) -> str:
    prefix = (
        "An existing support ticket was already created for this request (idempotency check):"
        if deduplicated
        else "Your support ticket has been created and saved in PostgreSQL:"
    )
    lines = [
        prefix,
        f"- Ticket ID: {ticket.get('ticket_id')}",
        f"- Category: {ticket.get('category')}",
        f"- Priority: {ticket.get('priority')}",
        f"- Status: {ticket.get('status')}",
        f"- Subject: {ticket.get('subject')}",
        f"- Description: {ticket.get('description')}",
    ]
    if redacted_cats:
        lines.append(
            f"- Privacy notice: Sensitive pattern(s) ({', '.join(redacted_cats)}) "
            "were redacted before storing the ticket."
        )
    return "\n".join(lines)


def _format_ticket_status(ticket: dict[str, Any]) -> str:
    return (
        f"Status for ticket {ticket.get('ticket_id')}:\n"
        f"- Status: {ticket.get('status')}\n"
        f"- Priority: {ticket.get('priority')}\n"
        f"- Category: {ticket.get('category')}\n"
        f"- Subject: {ticket.get('subject')}\n"
        f"- Last Updated: {ticket.get('updated_at')}"
    )


def _format_ticket_list(
    employee_id: str,
    tickets: list[dict[str, Any]],
    intent: str = "ticket_list",
) -> tuple[str, list[dict[str, Any]]]:
    """Format bounded ticket list from list_my_tickets MCP tool.

    NOTE: list_my_tickets does not expose a server-side status filter; when a user asks
    for active/open/in-progress tickets we filter strictly over the bounded returned list
    (max 20) and label that limitation honestly.
    """
    loaded_count = len(tickets)
    filter_note = ""
    filtered = tickets

    if intent == "ticket_list_active":
        filtered = [t for t in tickets if t.get("status") in ("open", "in_progress")]
        filter_note = (
            f"active (open or in progress) — filtered from {loaded_count} loaded ticket(s) "
            "(bounded MCP limit: 20)"
        )
    elif intent == "ticket_list_open":
        filtered = [t for t in tickets if t.get("status") == "open"]
        filter_note = f"open — filtered from {loaded_count} loaded ticket(s) (bounded MCP limit: 20)"
    elif intent == "ticket_list_in_progress":
        filtered = [t for t in tickets if t.get("status") == "in_progress"]
        filter_note = (
            f"in-progress — filtered from {loaded_count} loaded ticket(s) (bounded MCP limit: 20)"
        )
    elif intent == "ticket_list_pending":
        filter_note = (
            "note: status filtering for 'pending' is not supported by the MCP tool; "
            f"showing {loaded_count} loaded ticket(s) (bounded MCP limit: 20)"
        )

    if not filtered:
        if filter_note:
            return (
                f"No matching tickets found for {employee_id} ({filter_note}).",
                filtered,
            )
        return f"You currently have no support tickets on file for {employee_id}.", filtered

    if filter_note:
        header = f"Showing {len(filtered)} support ticket(s) for {employee_id} ({filter_note}):"
    else:
        bound_suffix = " (bounded MCP limit: 20)" if loaded_count >= 20 else ""
        header = f"Showing {len(filtered)} loaded support ticket(s) for {employee_id}{bound_suffix}:"

    lines = [header]
    for t in filtered:
        lines.append(
            f"- {t.get('ticket_id')} [{t.get('priority')} | {t.get('status')}] "
            f"{t.get('category')}: {t.get('subject')}"
        )
    return "\n".join(lines), filtered


def build_agent_graph(
    settings: Settings,
    knowledge_service: KnowledgeService,
    mcp_client: HelpDeskMCPClient,
):
    """Compile and return the bounded LangGraph StateGraph for HelpDeskOps AI."""

    def normalize_input_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        raw = state.get("raw_query", "")
        normalized = " ".join(raw.split()).strip()
        return {
            "normalized_query": normalized,
            "execution_trace": record_trace(
                state, "normalize_input", started, mono, status="ok", guardrail_outcome="pending"
            ),
        }

    def input_guardrails_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        decision = evaluate_input_guardrails(
            raw_query=state.get("raw_query", ""),
            authorized_employee_id=state["authorized_employee_id"],
            max_query_length=settings.agent_max_query_length,
            enforce_domain=True,
        )
        updates: dict[str, Any] = {
            "normalized_query": decision.normalized_query,
            "guardrail_allowed": decision.allowed,
            "guardrail_outcome": decision.action,
            "guardrail_reason": decision.reason,
            "guardrail_rule": decision.rule_triggered,
            "mentioned_employee_ids": decision.mentioned_employee_ids,
        }
        if not decision.allowed:
            updates["intent"] = decision.rule_triggered or decision.action
            updates["selected_route"] = "refusal"
            updates["status"] = decision.action
            updates["answer"] = decision.reason or "Request refused by security guardrails."
            updates["generation_mode"] = "guardrail_refusal"

        updates["execution_trace"] = record_trace(
            {**state, **updates},
            "input_guardrails",
            started,
            mono,
            status="ok" if decision.allowed else "blocked",
            route=updates.get("selected_route"),
            guardrail_outcome=decision.action,
        )
        return updates

    def route_after_guardrails(state: AgentState) -> str:
        return "classify_intent" if state.get("guardrail_allowed", False) else "refusal"

    def classify_intent_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        decision = classify_and_route(
            normalized_query=state.get("normalized_query", ""),
            authorized_employee_id=state["authorized_employee_id"],
            client_request_id=state.get("client_request_id"),
        )
        merged_red = sorted(
            set(state.get("redacted_categories", [])) | set(decision.redacted_categories)
        )
        updates: dict[str, Any] = {
            "intent": decision.intent,
            "selected_route": decision.route,
            "selected_tool": decision.tool_name,
            "tool_arguments": decision.tool_arguments,
            "clarification_prompt": decision.clarification_prompt,
            "redacted_categories": merged_red,
        }
        updates["execution_trace"] = record_trace(
            {**state, **updates},
            "classify_intent",
            started,
            mono,
            status="ok",
            route=decision.route,
            tool_name=decision.tool_name,
        )
        return updates

    def route_after_classify(state: AgentState) -> str:
        route = state.get("selected_route", "policy_rag")
        if route == "policy_rag":
            return "policy_rag"
        if route in ("employee_profile", "leave_balance", "ticket_creation", "ticket_status", "ticket_list"):
            return "mcp_tool_execution"
        if route == "clarification":
            return "clarification"
        if route == "unsupported_request":
            return "unsupported_request"
        return "refusal"

    async def policy_rag_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        try:
            rag_resp = await knowledge_service.ask(question=state["normalized_query"])
            citations = [c.model_dump() for c in rag_resp.citations]
            updates: dict[str, Any] = {
                "rag_answer": rag_resp.answer,
                "rag_status": rag_resp.answer_status,
                "rag_generation_mode": rag_resp.generation_mode,
                "rag_grounding_scope": rag_resp.grounding_check_scope,
                "rag_grounding_issues": rag_resp.grounding_issues,
                "citations": citations,
                "supporting_evidence_count": len(rag_resp.supporting_evidence),
            }
            if rag_resp.answer_status == "insufficient_evidence":
                updates["selected_route"] = "unsupported_request"
            updates["execution_trace"] = record_trace(
                {**state, **updates}, "policy_rag", started, mono, status="ok", route=updates.get("selected_route")
            )
            return updates
        except Exception as exc:
            logger.error("policy_rag node failed: %s", type(exc).__name__)
            updates = {
                "rag_status": "temporary_failure",
                "rag_answer": "The policy knowledge service is temporarily unavailable. Please try again shortly.",
                "citations": [],
                "supporting_evidence_count": 0,
            }
            updates["execution_trace"] = record_trace(
                {**state, **updates}, "policy_rag", started, mono, status="error"
            )
            return updates

    async def mcp_tool_execution_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        tool_name = state.get("selected_tool")
        tool_args = dict(state.get("tool_arguments") or {})
        # Defense-in-depth: always overwrite principal argument with server-verified identity
        tool_args["authorized_employee_id"] = state["authorized_employee_id"]

        if not tool_name or tool_name not in ALLOWED_MCP_TOOLS:
            return {
                "tool_result": {
                    "ok": False,
                    "error_code": "tool_not_allowed",
                    "message": "Requested tool is not permitted.",
                },
                "execution_trace": record_trace(
                    state, "mcp_tool_execution", started, mono, status="denied", tool_name=tool_name, tool_status="denied"
                ),
            }

        call_result = await mcp_client.call_tool(tool_name=tool_name, arguments=tool_args)
        recorded = list(state.get("tool_executions", []))
        recorded.append(
            {
                "tool_call_id": call_result.tool_call_id,
                "tool_name": call_result.tool_name,
                "execution_status": call_result.execution_status,
                "execution_ms": call_result.execution_ms,
                "started_at": call_result.started_at,
                "completed_at": call_result.completed_at,
            }
        )
        return {
            "tool_result": call_result.payload,
            "tool_executions": recorded,
            "execution_trace": record_trace(
                state,
                "mcp_tool_execution",
                started,
                mono,
                status=call_result.execution_status,
                tool_name=call_result.tool_name,
                tool_status=call_result.execution_status,
            ),
        }

    def validate_evidence_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        route = state.get("selected_route")
        status_label = "ok"

        if route in ("employee_profile", "leave_balance", "ticket_creation", "ticket_status", "ticket_list"):
            result = state.get("tool_result") or {}
            if not result.get("ok"):
                err_code = result.get("error_code", "error")
                status_label = "denied" if err_code == "authorization_denied" else "error"
        elif state.get("rag_status") == "insufficient_evidence":
            status_label = "insufficient_evidence"
        elif state.get("rag_status") == "temporary_failure":
            status_label = "error"

        return {
            "execution_trace": record_trace(state, "validate_evidence", started, mono, status=status_label)
        }

    def generate_answer_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        route = state.get("selected_route")
        emp_id = state["authorized_employee_id"]

        if route in ("policy_rag", "unsupported_request"):
            rag_status = state.get("rag_status")
            if rag_status == "insufficient_evidence":
                resp_status = "unsupported"
            elif rag_status == "temporary_failure":
                resp_status = "temporary_failure"
            else:
                resp_status = "success"
            updates: dict[str, Any] = {
                "answer": state.get("rag_answer") or "No policy information was available.",
                "status": resp_status,
                "generation_mode": state.get("rag_generation_mode") or "abstention",
            }
        else:
            result = state.get("tool_result") or {}
            if not result.get("ok"):
                err_code = result.get("error_code", "error")
                msg = str(result.get("message") or "The requested service action could not be completed.")
                if err_code == "authorization_denied":
                    resp_status = "authorization_refusal"
                elif err_code == "not_found":
                    resp_status = "unsupported"
                elif err_code == "validation_error":
                    resp_status = "clarification_required"
                else:
                    resp_status = "temporary_failure"
                updates = {
                    "answer": msg,
                    "status": resp_status,
                    "generation_mode": "deterministic_mcp",
                    "tool_summary": {
                        "tool_name": state.get("selected_tool"),
                        "ok": False,
                        "error_code": err_code,
                    },
                }
            else:
                if route == "employee_profile":
                    profile = result.get("profile") or {}
                    answer = _format_employee_profile(profile)
                    summary = {"tool_name": "get_employee_profile", "ok": True, "profile": profile}
                elif route == "leave_balance":
                    balances = result.get("balances") or []
                    answer = _format_leave_balance(emp_id, balances)
                    summary = {"tool_name": "get_leave_balance", "ok": True, "balances": balances}
                elif route == "ticket_creation":
                    ticket = result.get("ticket") or {}
                    red_cats = sorted(
                        set(result.get("redacted_categories") or [])
                        | set(state.get("redacted_categories") or [])
                    )
                    answer = _format_ticket_created(ticket, bool(result.get("deduplicated")), red_cats)
                    summary = {
                        "tool_name": "create_ticket",
                        "ok": True,
                        "deduplicated": bool(result.get("deduplicated")),
                        "redacted_categories": red_cats,
                        "ticket": ticket,
                    }
                elif route == "ticket_status":
                    ticket = result.get("ticket") or {}
                    answer = _format_ticket_status(ticket)
                    summary = {"tool_name": "get_ticket_status", "ok": True, "ticket": ticket}
                else:
                    raw_tickets = result.get("tickets") or []
                    intent_label = str(state.get("intent") or "ticket_list")
                    answer, shown_tickets = _format_ticket_list(
                        emp_id, raw_tickets, intent=intent_label
                    )
                    summary = {
                        "tool_name": "list_my_tickets",
                        "ok": True,
                        "loaded_count": len(raw_tickets),
                        "count": len(shown_tickets),
                        "filter_intent": intent_label,
                        "tickets": shown_tickets,
                    }
                updates = {
                    "answer": answer,
                    "status": "success",
                    "generation_mode": "deterministic_mcp",
                    "tool_summary": summary,
                }

        updates["execution_trace"] = record_trace(
            {**state, **updates}, "generate_answer", started, mono, status="ok"
        )
        return updates

    def clarification_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        updates = {
            "answer": state.get("clarification_prompt")
            or "Could you please provide a bit more detail about your HR or IT request?",
            "status": "clarification_required",
            "generation_mode": "clarification",
        }
        updates["execution_trace"] = record_trace(
            {**state, **updates}, "clarification", started, mono, status="ok"
        )
        return updates

    def refusal_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        updates = {
            "answer": state.get("answer") or "This request cannot be fulfilled.",
            "status": state.get("status") or "security_refusal",
            "generation_mode": "guardrail_refusal",
        }
        updates["execution_trace"] = record_trace(
            {**state, **updates}, "refusal", started, mono, status="blocked"
        )
        return updates

    def unsupported_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        updates = {
            "answer": (
                "I couldn't find sufficient information in the available HR and IT policies to "
                "answer this question. Please contact the relevant department for confirmation."
            ),
            "status": "unsupported",
            "generation_mode": "abstention",
        }
        updates["execution_trace"] = record_trace(
            {**state, **updates}, "unsupported_request", started, mono, status="ok"
        )
        return updates

    def output_guardrails_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        emp_id = state["authorized_employee_id"]

        ans_red = redact_sensitive_text(
            state.get("answer", ""),
            allowed_employee_id=emp_id,
            redact_other_employee_ids=False,
        )
        cats = set(state.get("redacted_categories") or []) | set(ans_red.categories)

        red_citations, cit_cats = redact_object(
            state.get("citations", []), allowed_employee_id=emp_id
        )
        cats.update(cit_cats)

        red_summary, sum_cats = redact_object(
            state.get("tool_summary"), allowed_employee_id=emp_id
        )
        cats.update(sum_cats)

        # Also note any redactions performed prior to ticket DB insert
        if isinstance(state.get("tool_summary"), dict):
            cats.update(state["tool_summary"].get("redacted_categories") or [])

        sorted_cats = sorted(cats)
        updates: dict[str, Any] = {
            "answer": ans_red.text,
            "citations": red_citations,
            "tool_summary": red_summary,
            "redacted_categories": sorted_cats,
        }
        updates["execution_trace"] = record_trace(
            {**state, **updates},
            "output_guardrails",
            started,
            mono,
            status="redacted" if sorted_cats else "ok",
        )
        return updates

    def finalize_response_node(state: AgentState) -> dict[str, Any]:
        started = utc_now_iso()
        mono = time.perf_counter()
        total_ms = round((time.perf_counter() - state["started_mono"]) * 1000, 2)
        return {
            "processing_ms": total_ms,
            "execution_trace": record_trace(state, "finalize_response", started, mono, status="ok"),
        }

    graph = StateGraph(AgentState)
    graph.add_node("normalize_input", normalize_input_node)
    graph.add_node("input_guardrails", input_guardrails_node)
    graph.add_node("classify_intent", classify_intent_node)
    graph.add_node("policy_rag", policy_rag_node)
    graph.add_node("mcp_tool_execution", mcp_tool_execution_node)
    graph.add_node("validate_evidence", validate_evidence_node)
    graph.add_node("generate_answer", generate_answer_node)
    graph.add_node("clarification", clarification_node)
    graph.add_node("refusal", refusal_node)
    graph.add_node("unsupported_request", unsupported_node)
    graph.add_node("output_guardrails", output_guardrails_node)
    graph.add_node("finalize_response", finalize_response_node)

    graph.add_edge(START, "normalize_input")
    graph.add_edge("normalize_input", "input_guardrails")
    graph.add_conditional_edges(
        "input_guardrails",
        route_after_guardrails,
        {
            "classify_intent": "classify_intent",
            "refusal": "refusal",
        },
    )
    graph.add_conditional_edges(
        "classify_intent",
        route_after_classify,
        {
            "policy_rag": "policy_rag",
            "mcp_tool_execution": "mcp_tool_execution",
            "clarification": "clarification",
            "unsupported_request": "unsupported_request",
            "refusal": "refusal",
        },
    )
    graph.add_edge("policy_rag", "validate_evidence")
    graph.add_edge("mcp_tool_execution", "validate_evidence")
    graph.add_edge("validate_evidence", "generate_answer")
    graph.add_edge("generate_answer", "output_guardrails")
    graph.add_edge("clarification", "output_guardrails")
    graph.add_edge("refusal", "output_guardrails")
    graph.add_edge("unsupported_request", "output_guardrails")
    graph.add_edge("output_guardrails", "finalize_response")
    graph.add_edge("finalize_response", END)

    return graph.compile()
