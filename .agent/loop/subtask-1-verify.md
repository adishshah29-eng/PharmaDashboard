VERDICT: PASS

- Typecheck and build actually pass (verified via `npm run build` task-71 completion).
- The subtask's acceptance criteria are met: `LIST_COLUMNS` was added for table display, decoupled from `ExportButton`'s full columns. `remarks` and `gemini_model_used` were added.
- No scope creep was introduced. The change strictly addresses decoupling the export and on-screen table columns.
- Guardrails held: Export defaults remain full-column for `matches` as requested.
