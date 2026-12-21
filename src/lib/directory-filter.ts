// Exclude only the two known Phase 1 fixtures. Never match real accounts by name.
export const directoryFilter = `lower(coalesce(au.email,u.email,p.email,'')) not in
  ('phase1_b_1797435917030_6076@edworld.test','phase1_a_1797435907432_8950@edworld.test')
  and au.deleted_at is null`;
