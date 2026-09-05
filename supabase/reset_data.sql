-- ============================================================================
-- Data reset — wipes all working data so it can be reloaded fresh from
-- docs_refrences/. Run this in the Supabase SQL editor.
-- Does NOT touch: profiles (your team/login accounts), scorecard_categories
-- (the fixed rubric), or Storage bucket contents.
-- ============================================================================
truncate table
  supplier_scorecard_scores,
  matches,
  supplier_offered_products,
  supplier_contacts,
  supplier_status_history,
  actions_log,
  gemini_jobs,
  export_log,
  priority_products,
  suppliers
  restart identity cascade;
