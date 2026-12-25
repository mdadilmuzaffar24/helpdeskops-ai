---
document_id: IT-POL-001
title: Password Management Policy
department: IT
category: Identity & Access
version: "1.0"
effective_date: "2026-01-01"
owner: IT Security
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Password Management Policy

## 1. Purpose and Scope
This policy defines password strength, multi-factor authentication (MFA), lockout, and credential storage standards for all Northstar Systems Inc. corporate accounts, SaaS applications, workstations, and cloud infrastructure.

## 2. Password Complexity and Length
- Standard employee accounts must use passwords of at least **14 characters**. Multi-word passphrases are strongly recommended.
- Privileged, administrative, database, and production cloud accounts must use passwords of at least **16 characters** (randomly generated whenever possible).
- Reusing passwords across corporate and personal accounts is strictly prohibited.
- Passwords must never match known breached credentials checked against the corporate identity provider blocklist.

## 3. Password Rotation and Lockout Rules
- Northstar does **not** require arbitrary periodic password expiration (e.g., every 90 days) for MFA-protected accounts, following modern NIST guidance.
- An immediate **forced password reset** is mandatory whenever credential compromise is suspected, reported, or detected.
- **5 consecutive failed login attempts** trigger an automatic **15-minute account lockout**. Emergency unlocks are handled by the IT Service Desk within **30 minutes** during business hours (`IT-POL-007`).

## 4. Multi-Factor Authentication (MFA)
- **MFA is mandatory** on all corporate Single Sign-On (SSO), email, VPN, source-control, and cloud console accounts.
- Privileged administrators and finance approvers must use **phishing-resistant FIDO2/WebAuthn hardware security keys** as their primary MFA factor.
- SMS one-time codes are discouraged and permitted only as a temporary recovery fallback approved by IT Security.

## 5. Credential Storage and Sharing
- Employees must store corporate credentials exclusively inside the IT-provided **enterprise password manager**.
- Passwords must never be written on sticky notes, stored in plain-text files, pasted into chat channels, or emailed.
- Sharing individual user accounts or credentials is strictly prohibited; use delegated access or shared vaults instead.
