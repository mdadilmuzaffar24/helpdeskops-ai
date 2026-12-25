---
document_id: IT-POL-009
title: Account Access and Permissions Policy
department: IT
category: Identity & Access
version: "1.0"
effective_date: "2026-01-01"
owner: IT Identity & Security
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Account Access and Permissions Policy

## 1. Principle of Least Privilege and RBAC
All access to Northstar Systems Inc. corporate systems, repositories, databases, and cloud accounts follows **least-privilege** and **role-based access control (RBAC)**. Employees receive only the minimum permissions necessary to perform their current job responsibilities.

## 2. Access Request and Approval Workflow
- All new access requests must be submitted through the IT access portal specifying the system, permission level, business justification, and duration (for temporary access).
- **Standard Internal apps:** Requires **direct manager** approval.
- **Confidential or Restricted systems** (production databases, payroll, HRIS, finance consoles): Requires both **direct manager** and **data/system owner** approval.
- **Provisioning SLA:** Standard approved access is provisioned within **2 business days** (`IT-POL-007`).

## 3. Periodic Access Recertification
- **Quarterly recertification:** Privileged, administrative, production cloud, finance, and HRIS permissions.
- **Semi-annual recertification:** Standard corporate SaaS applications and internal tools.
- Unconfirmed permissions not recertified by managers within **10 business days** of the audit notice are automatically revoked.

## 4. Offboarding and Role Transfers
- **Involuntary terminations:** All SSO, email, VPN, code repository, and device access must be revoked **immediately (within 1 hour)** of HR termination trigger.
- **Voluntary departures:** All access must be revoked by the **end of the final working day (within 4 hours)** of exit.
- **Internal role transfers:** Previous team permissions no longer required are removed within **5 business days** of the transfer effective date.

## 5. Dormant Accounts
- User accounts inactive for **60 consecutive calendar days** (excluding approved extended leaves such as parental or medical leave) are automatically **disabled**.
- Disabled accounts remaining inactive after **90 consecutive calendar days** are archived and permanently deprovisioned following owner verification.
