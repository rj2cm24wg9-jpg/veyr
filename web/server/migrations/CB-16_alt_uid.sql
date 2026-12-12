-- CB-16: the alternate weapon (alt_uid). For the owner to run on the live realm; nothing here was applied by the PR.
-- One additive column, safe to run twice, no rows touched: every existing character gets null. No function reads or writes it yet
-- (see the CB-16 pull request). Mirrors the line in web/server/schema.sql: keep the two in step.
alter table vm_characters add column if not exists alt_uid text;
