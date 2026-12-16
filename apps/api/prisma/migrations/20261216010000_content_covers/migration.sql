CREATE TABLE "ContentCover" (
  "id" TEXT PRIMARY KEY,
  "mimeType" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  "toolId" TEXT UNIQUE REFERENCES "Tool"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "articleId" TEXT UNIQUE REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContentCover_one_parent" CHECK (("toolId" IS NULL) <> ("articleId" IS NULL))
);
