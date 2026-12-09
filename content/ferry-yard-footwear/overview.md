---
schema_version: 1
kind: overview
id: trading-overview
title: November trading desk
summary: Independent stockist enquiries and open fit-desk work.
owner: null
status: draft
updated: 2026-11-21
sources: []
as_of: 2026-11-21
data_mode: illustrative
sales_weeks:
  - {start: 2026-11-02, end: 2026-11-08, label: 2 Nov, leads: 5, won: 1, lost: 1}
  - {start: 2026-11-09, end: 2026-11-15, label: 9 Nov, leads: 8, won: 2, lost: 0}
opportunity_stages:
  - {title: Line sheet requested, count: 4}
  - {title: Size run on loan, count: 2}
  - {title: Opening order review, count: 1}
tasks:
  - id: heel-slip-review
    title: Review the heel fit on FY-1042
    details: Check outsole photos before offering the held UK 7 Ferry Low.
    actor: Fit desk
    status: needs-input
    assigned_to: [mara-finch]
    flag_reason: Waiting for the customer's outsole photograph.
    workflow: returns
    step: returns.review-return
    time: 2026-11-20
---
The sales figures count independent stockist enquiries. The task follows one fictional direct customer through the returns workflow.
