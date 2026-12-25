---
document_id: IT-POL-007
title: Technical Support SLA Policy
department: IT
category: Service Desk Operations
version: "1.0"
effective_date: "2026-01-01"
owner: IT Service Desk
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Technical Support SLA Policy

## 1. Purpose and Service Desk Hours
This policy sets expected response and resolution Service Level Agreements (SLAs) for employee IT support requests submitted to the Northstar Systems Inc. IT Service Desk.
- **Standard Service Desk hours:** **Monday through Friday, 08:00 AM to 06:00 PM local office time** (excluding observed public holidays).
- **24/7 On-Call Coverage:** Reserved strictly for **P1 Critical** outages and urgent security events (`IT-POL-006`).

## 2. Ticket Priority Matrix and SLA Targets
| Priority | Example | Target First Response | Target Resolution |
| --- | --- | --- | --- |
| **P1 — Critical** | Company-wide outage, active breach | **15 minutes** (24/7) | **4 hours** |
| **P2 — High** | VPN down for department, core tool failing | **1 business hour** | **8 business hours** |
| **P3 — Medium** | Laptop issue with workaround, software request | **4 business hours** | **3 business days** |
| **P4 — Low** | General question, peripheral swap, cosmetic bug | **1 business day** | **5 business days** |

## 3. Common Fast-Track Requests
- **Password resets and account lockouts:** Target resolution within **30 minutes** during business hours (identity verification required).
- **Standard access provisioning:** Target fulfillment within **2 business days** after manager approval (`IT-POL-009`).
- **Unlisted software security reviews:** **5 business days** (OSS/freeware) or **10 business days** (paid/licensed) per `IT-POL-003`.

## 4. Escalation and SLA Breaches
- Tickets reaching **80%** of their SLA target without resolution automatically notify the **Service Desk Team Lead**.
- Breached tickets automatically escalate to the **Service Desk Manager** for priority reassignment.
- Tickets awaiting employee reply are paused in **"Waiting on Requester"** status and auto-closed after **7 business days** of no response (with 2 reminders sent).
