-- AlterTable
ALTER TABLE "users" ADD COLUMN     "exportEmails" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "exports" ADD COLUMN     "requestedById" TEXT;

-- CreateIndex
CREATE INDEX "exports_requestedById_idx" ON "exports"("requestedById");

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
