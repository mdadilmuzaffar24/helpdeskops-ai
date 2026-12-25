---
document_id: IT-POL-006
title: IT Incident Response Policy
department: IT
category: Operations & Security
version: "1.0"
effective_date: "2026-01-01"
owner: IT Security & Site Reliability
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# IT Incident Response Policy

## 1. Purpose and Scope
This policy defines severity classification, escalation paths, communication cadence, containment targets, and post-incident reviews for IT service outages and cybersecurity incidents at Northstar Systems Inc.

## 2. Severity Classifications and Response Targets
- **P1 — Critical:** Complete production outage, active data breach, ransomware, or compromised privileged account.
  - Initial acknowledgment: **15 minutes** (24/7 on-call).
  - Stakeholder status updates: every **30 minutes** until mitigated.
  - Target containment: **2 hours**.
- **P2 — High:** Major degraded service affecting multiple teams or confirmed malware isolated on a single endpoint.
  - Initial acknowledgment: **1 hour**.
  - Stakeholder status updates: every **2 hours**.
  - Target containment: **8 hours**.
- **P3 — Medium:** Localized outage or non-critical bug affecting a single team with a workaround.
  - Initial acknowledgment: **4 business hours**.
- **P4 — Low:** Minor operational defect or routine inquiry with minimal impact.
  - Initial acknowledgment: **1 business day**.

## 3. Incident Roles and Escalation
- Any employee noticing suspicious behavior, unauthorized access, or service disruption must immediately open a ticket or alert `#security-incident` / the 24/7 emergency line.
- For **P1 and P2** events, the on-call **Incident Commander (IC)** coordinates Engineering, IT Security, and Communications.
- Do **not** power off a suspected malware-infected device unless instructed by IT Security, as disconnecting network access preserves volatile forensic evidence.

## 4. Regulatory Notification and External Comms
- Only **Legal, Executive Leadership, and the CISO** may communicate externally with customers, media, or regulators regarding a security incident.
- Where applicable privacy laws apply (e.g., confirmed personal data breach), Legal and the CISO target regulatory notification within **72 hours** of confirmation.

## 5. Post-Incident Review (PIR)
- A **blameless Post-Incident Review (PIR)** document is mandatory within **5 business days** after closing any **P1 or P2** incident.
- Each PIR documents the timeline, root cause, customer/employee impact, corrective action owners, and target completion dates.
