-- 0002 already installed these objects. Keep this journal entry and the
-- corresponding snapshot, and verify the schema without repeating the DDL.
SELECT "approved" FROM "user" LIMIT 0;--> statement-breakpoint
SELECT "id", "token_hash" FROM "admin_invite" LIMIT 0;
