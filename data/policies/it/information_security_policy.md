---
document_id: IT-POL-004
title: Information Security Policy
department: IT
category: Security & Compliance
version: "1.0"
effective_date: "2026-01-01"
owner: Information Security (CISO Office)
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Information Security Policy

## 1. Purpose and Scope
This overarching policy establishes confidentiality, integrity, and availability requirements for all information assets owned or processed by Northstar Systems Inc.

## 2. Data Classification Tiers
Every company document, record, and dataset falls into one of four tiers:
1. **Public:** Approved press releases, public marketing pages, and published documentation.
2. **Internal:** General employee announcements, org charts, and internal procedures intended only for staff.
3. **Confidential:** Customer contracts, unreleased roadmaps, financial statements, and internal HR policies.
4. **Restricted:** Personally identifiable information (PII), payroll records, payment card data, passwords, API keys, private certificates, and production encryption keys.

## 3. Public AI Tools and External Sharing
- **Restricted and Confidential data must never be pasted into unapproved public AI chatbots**, personal cloud drives (personal Google Drive/Dropbox), or unencrypted email.
- Only enterprise-approved AI tools with zero-training agreements and proper data handling controls may process Internal or Confidential content.
- Secrets, tokens, and API keys must never be committed to Git repositories or embedded inside Docker images.

## 4. Encryption Standards
- **Data in transit:** **TLS 1.3** preferred (**TLS 1.2** minimum); unencrypted HTTP/FTP is prohibited for non-public traffic.
- **Data at rest:** **AES-256** encryption for databases, object storage, backups, and managed endpoints.

## 5. Removable Media and Awareness Training
- **USB mass storage devices** (flash drives, external unencrypted disks) are **blocked by default** on corporate laptops via MDM policy.
- Time-limited USB exceptions require written **CISO approval** for a maximum of **30 calendar days** and mandate encrypted hardware drives.
- All employees must complete **annual security awareness training** (new hires within **14 calendar days** of start date per `HR-POL-004`).
