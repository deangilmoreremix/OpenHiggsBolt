---
name: Reseller Deployment Center
area: academy-reseller
status: live
added: 2026-10-11
pr: TBD
route: /reseller/deployment
code:
  - app/reseller/deployment
  - components/reseller/DeploymentCenter.jsx
  - app/api/reseller/download
  - app/api/reseller/upgrade
---

## What it does
Where resellers download and deploy the apps they purchased, and upgrade their package.

## Where in the app
Public route `/reseller/deployment`; access depends on the purchase.

## Depends on
`/api/reseller/download`, `/api/reseller/upgrade`, `/api/reseller/checkout`; Stripe.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
