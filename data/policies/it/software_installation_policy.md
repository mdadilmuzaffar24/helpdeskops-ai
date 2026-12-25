---
document_id: IT-POL-003
title: Software Installation Policy
department: IT
category: Endpoint & Software
version: "1.0"
effective_date: "2026-01-01"
owner: IT Operations & Security
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Software Installation Policy

## 1. Purpose and Scope
This policy controls software discovery, security review, licensing, installation, and administrative privileges on all company-managed laptops, desktops, and virtual workstations at Northstar Systems Inc.

## 2. Pre-Approved Software Catalog
- Applications in the **IT Self-Service Software Catalog** (browsers, IDE distributions, office suites, approved communication and design tools) have completed security and license vetting.
- Employees may install pre-approved catalog software directly without submitting a support ticket.

## 3. Unlisted Software Review Process
Software not listed in the catalog requires an **IT Security Review Ticket** prior to installation, including business justification, vendor URL, license model, and data access scope.
- Target review turnaround for **freeware / open-source software:** **5 business days**.
- Target review turnaround for **paid or commercially licensed software:** **10 business days** (includes Procurement and Legal review of license/DPA terms).
- Purchasing SaaS subscriptions or software on personal cards for reimbursement without prior IT approval violates `HR-POL-005` and will not be reimbursed.

## 4. Prohibited Software
The following software categories are strictly banned on corporate devices:
- Pirated, cracked, or unlicensed commercial software and fonts.
- Unauthorized peer-to-peer (P2P) or BitTorrent clients.
- Cryptocurrency mining software or browser extensions.
- Unauthorized remote-access tools (such as personal TeamViewer, AnyDesk, or unvetted VNC servers).
- Browser extensions requesting unrestricted access to Restricted corporate tabs without IT review.

## 5. Local Administrator Privileges
- Standard employee accounts run **without persistent local administrator rights** to reduce malware blast radius.
- Developers or IT staff needing temporary elevation may request **just-in-time (JIT) local admin access** for a maximum of **4 hours**, automatically revoked upon expiration and logged for audit.
