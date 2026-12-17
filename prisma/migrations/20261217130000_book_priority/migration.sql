-- AlterTable
ALTER TABLE "Book" ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Book_priority_idx" ON "Book"("priority");
