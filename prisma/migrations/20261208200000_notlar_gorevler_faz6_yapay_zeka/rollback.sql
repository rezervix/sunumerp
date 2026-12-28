-- Faz 6 Rollback (yalnızca Faz 6 Yapay Zeka tablolarını kaldırır; Faz 1-5 verilerine dokunmaz)

DROP TABLE IF EXISTS "NotesTasksAiDemoOutput";
DROP TABLE IF EXISTS "NotesTasksAiUsageLog";
DROP TABLE IF EXISTS "NotesTasksAiConsent";
DROP TABLE IF EXISTS "NotesTasksAiConfig";
