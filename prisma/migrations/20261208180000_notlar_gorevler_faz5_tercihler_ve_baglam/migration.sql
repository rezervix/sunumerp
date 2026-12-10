-- Notlar ve Yapılacaklar — Faz 5 Eklemeli Migration (Kullanıcı Bildirim ve Klavye Kısayol Tercihleri)
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

CREATE TABLE IF NOT EXISTS "UserNotesTasksPrefs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "notificationPrefsJson" TEXT NOT NULL DEFAULT '{}',
    "shortcutsJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserNotesTasksPrefs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserNotesTasksPrefs_userId_key" ON "UserNotesTasksPrefs"("userId");
