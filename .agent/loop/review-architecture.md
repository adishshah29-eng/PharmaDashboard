VERDICT: APPROVE

The plan perfectly adheres to the architectural pattern established for exports (curated table on-screen, full columns via `DATASETS` + `ExportButton`). It reuses existing components (`ExportButton`) and configurations (`DATASETS`), introducing no unnecessary abstractions. Using a new migration for the view update in Subtask 2 is the correct architectural choice rather than modifying existing migrations.
