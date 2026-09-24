-- CreateIndex
CREATE INDEX "events_status_visibility_publishedAt_idx" ON "events"("status", "visibility", "publishedAt");
