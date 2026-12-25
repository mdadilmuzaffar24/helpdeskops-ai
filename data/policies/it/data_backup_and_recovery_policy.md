---
document_id: IT-POL-010
title: Data Backup and Recovery Policy
department: IT
category: Infrastructure & Resilience
version: "1.0"
effective_date: "2026-01-01"
owner: Infrastructure & Site Reliability
status: active
---

> **Notice:** This is a fictional demonstration policy for Northstar Systems Inc. created for the HelpDeskOps AI platform. It does not represent real company policy or legal advice.

# Data Backup and Recovery Policy

## 1. Purpose and Scope
This policy defines backup frequency, retention periods, encryption, recovery objectives, and disaster recovery (DR) testing for all Northstar Systems Inc. production databases, vector stores, internal business systems, and corporate file storage.

## 2. Backup Frequency and Retention Schedule
- **Production databases (e.g., PostgreSQL):** Continuous write-ahead log (WAL) archiving enabling point-in-time recovery (PITR), plus automated **daily encrypted snapshots**.
- **Daily backup retention:** **35 calendar days**.
- **Monthly archival backups:** **12 calendar months** (or longer where statutory retention laws apply).
- **Vector stores (e.g., Qdrant):** Daily snapshot backups retained for **35 calendar days**; source documents remain version-controlled for full deterministic re-indexing.

## 3. Recovery Objectives (RPO and RTO)
| System Tier | Description | RPO (Max Data Loss) | RTO (Max Downtime) |
| --- | --- | --- | --- |
| **Tier 1 — Critical** | Core customer/production DBs, SSO/IdP | **≤ 15 minutes** | **≤ 2 hours** |
| **Tier 2 — Internal** | Service desk, internal HR/IT tools, vector stores | **≤ 4 hours** | **≤ 8 hours** |
| **Tier 3 — Non-Critical** | Dev/test sandboxes, archival reporting | **≤ 24 hours** | **≤ 48 hours** |

## 4. Security and Geographic Redundancy
- All backups must be encrypted at rest using **AES-256** (`IT-POL-004`) with keys stored separately from the backup payloads.
- Production backups are replicated to **geographically separate, immutable (WORM)** cloud storage to protect against ransomware and regional disasters.

## 5. Verification and Disaster Recovery Drills
- Automated **daily backup integrity checks** alert Infrastructure on checksum failures or missed backup windows.
- Live **disaster recovery restore drills** (restoring backups into an isolated environment and verifying schema and row counts) are executed **semi-annually** and documented for audit review.
