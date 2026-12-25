-- 039 — Question drafts + the owner's switch for lab pre-loading.
--
-- WHAT THIS DOES (purely additive — nothing existing is touched):
--   * questions.is_draft: a question saved while a teacher was offline (or saved as a draft) is kept apart from the
--     usable question bank until the teacher explicitly publishes it. Existing questions are all non-draft.
--   * platform_flags.lab_preload: the platform owner's switch (Controls page) for pre-loading an OPEN sitting's
--     questions onto a student's computer. Off by default.
alter table questions add column if not exists is_draft boolean not null default false;
create index if not exists idx_questions_drafts on questions (school_id, created_by) where is_draft;

alter table platform_flags add column if not exists lab_preload boolean not null default false;
