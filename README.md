# React + Vite

## Manager next-month billing

Managers can open **Manager Dashboard → Next Month Billing** to prepare future-month WiFi, electricity, prepaid gas, and postpaid Khala charges for active members in their assigned blocks. The API stores per-member records and gas distribution settings in MongoDB; duplicate member/month records are prevented by a compound unique index. Charge totals are recalculated and validated by the backend.

- `GET /api/manager/next-month-billing?month=YYYY-MM` loads a billing month.
- `PUT /api/manager/next-month-billing` saves its member charges and gas distribution.

Both endpoints require the existing authenticated manager responsibility. Admin access follows the existing manager-block permissions. This section does not collect payments or settle balances.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
