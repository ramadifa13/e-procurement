-- Run as database owner after every migration. Expect zero rows.
SELECT t.tablename, r.rolname, t.rowsecurity
FROM pg_tables t
CROSS JOIN pg_roles r
WHERE t.schemaname = 'public'
  AND r.rolname IN ('anon', 'authenticated')
  AND (NOT t.rowsecurity OR has_table_privilege(
    r.rolname, format('public.%I', t.tablename),
    'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'
  ));
