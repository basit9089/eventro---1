-- CreateIndex
CREATE INDEX "events_tags_idx" ON "events" USING GIN ("tags");