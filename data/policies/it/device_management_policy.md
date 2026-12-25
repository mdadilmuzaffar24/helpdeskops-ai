---
document_id: IT-POL-005
title: Device Management Policy
department: IT
category: Endpoint & Software
version: "1.0"
effective_date: "2026-01-01"
owner: IT Operations
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Device Management Policy

## 1. Purpose and Scope
This policy governs lifecycle, security configuration, patching, physical care, and loss reporting for all corporate laptops, mobile phones, tablets, and peripherals issued by Northstar Systems Inc.

## 2. Hardware Provisioning and Refresh Cycles
- All employees receive a company-managed laptop on Day 1 (`HR-POL-004`).
- Standard hardware refresh cycle: **36 months** for standard business laptops.
- Engineering and high-compute roles: **24 months** (or earlier upon documented hardware failure verified by IT).
- Replaced devices must be returned to IT within **10 business days** of receiving the replacement so data can be securely wiped and hardware reassigned or recycled.

## 3. Mandatory Endpoint Controls
Every corporate workstation must maintain:
- **Full-disk encryption** enabled at all times (**BitLocker** on Windows, **FileVault** on macOS) with escrow keys managed by IT.
- **Mobile Device Management (MDM)** enrollment and active inventory check-in.
- **Endpoint Detection and Response (EDR)** security agent running without tampering.
- **Automatic screen lock** after **5 minutes** of inactivity requiring password or biometric unlock.

## 4. Operating System Patching Timelines
- **Critical security patches** (actively exploited or CVSS ≥ 9.0): must be installed within **7 calendar days** of release.
- **Standard OS and application security updates:** must be installed within **30 calendar days** of release.
- Managed devices automatically enforce a restart prompt after the grace period expires.

## 5. Lost, Stolen, or Damaged Devices
- A **lost or stolen corporate device** must be reported to **IT Security within 1 hour** of discovery (24/7 hotline or emergency portal) so IT can issue an immediate **remote lock and wipe**.
- File a local police report within **24 hours** for stolen equipment and attach the report number to the IT Security ticket.
- Employees are not personally billed for accidental damage or theft unless gross negligence or policy violation is established.
