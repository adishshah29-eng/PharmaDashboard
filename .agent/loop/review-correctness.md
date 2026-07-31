VERDICT: APPROVE

The plan accurately solves the missing status-history audit row issue during bulk KYS imports by reusing the exact same diffing logic from `jobs.ts`. Extracting the logic ensures consistency across both ingestion pathways.
