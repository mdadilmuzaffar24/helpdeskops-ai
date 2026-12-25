---
document_id: IT-POL-002
title: VPN and Remote Access Policy
department: IT
category: Network & Remote Access
version: "1.0"
effective_date: "2026-01-01"
owner: Network & IT Security
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# VPN and Remote Access Policy

## 1. Purpose and Scope
This policy governs secure remote connectivity to Northstar Systems Inc. internal networks, SaaS administrative consoles, staging systems, and production environments for employees, contractors, and authorized third parties.

## 2. Mandatory VPN Usage
- The corporate **WireGuard/SSO VPN** is mandatory whenever:
  - Accessing internal intranet applications, databases, or non-public APIs.
  - Connecting to staging or production cloud environments.
  - Working from public, hotel, airport, café, or untrusted Wi-Fi networks.
- Direct exposure of internal databases (e.g., PostgreSQL, Qdrant) or SSH ports to the public internet is strictly prohibited.

## 3. Session Timeouts and Split Tunneling
- **Idle VPN session timeout:** **60 minutes** of inactivity automatically disconnects the tunnel.
- **Maximum VPN session duration:** **12 hours**, after which users must re-authenticate with SSO and MFA.
- **Split tunneling is prohibited** when accessing production networks or Restricted data; all traffic must route through the corporate gateway.

## 4. Device Posture Requirements
Only **company-managed devices** passing automated posture verification may establish a VPN connection. Posture checks verify:
- Active full-disk encryption (BitLocker on Windows, FileVault on macOS) per `IT-POL-005`.
- Running and updated Endpoint Detection and Response (EDR) agent.
- Operating system security patches within policy compliance windows.
- Active host firewall.

Personal unmanaged devices may not connect to the corporate VPN without a time-limited exception approved by the CISO.

## 5. Geographic Restrictions and Travel
- VPN connections from high-risk or sanctioned regions are blocked by default.
- Employees planning **temporary international remote work** (max **15 business days/year**, `HR-POL-003`) must notify IT Security at least **20 business days** before travel so geo-access rules are properly reviewed.
