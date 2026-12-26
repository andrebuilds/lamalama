-- CreateEnum
CREATE TYPE "NewsletterStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "NewsletterDelivery" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'BOUNCED', 'SUPPRESSED', 'COMPLAINED', 'SKIPPED');

-- AlterTable
ALTER TABLE "newsletter_subscribers" ADD COLUMN     "syncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "newsletters" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "NewsletterStatus" NOT NULL DEFAULT 'QUEUED',
    "errorMessage" TEXT,
    "automatic" BOOLEAN NOT NULL,
    "sentAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "newsletters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_sends" (
    "id" TEXT NOT NULL,
    "newsletterId" TEXT NOT NULL,
    "broadcastId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "newsletter_sends_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_recipients" (
    "newsletterId" TEXT NOT NULL,
    "subscriberId" TEXT NOT NULL,
    "sendId" TEXT NOT NULL,
    "delivery" "NewsletterDelivery" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "newsletter_recipients_pkey" PRIMARY KEY ("newsletterId","subscriberId")
);

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_sends_broadcastId_key" ON "newsletter_sends"("broadcastId");

-- CreateIndex
CREATE INDEX "newsletter_sends_newsletterId_idx" ON "newsletter_sends"("newsletterId");

-- CreateIndex
CREATE INDEX "newsletter_recipients_subscriberId_idx" ON "newsletter_recipients"("subscriberId");

-- CreateIndex
CREATE INDEX "newsletter_recipients_sendId_idx" ON "newsletter_recipients"("sendId");

-- AddForeignKey
ALTER TABLE "newsletter_sends" ADD CONSTRAINT "newsletter_sends_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "newsletters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newsletter_recipients" ADD CONSTRAINT "newsletter_recipients_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "newsletters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newsletter_recipients" ADD CONSTRAINT "newsletter_recipients_subscriberId_fkey" FOREIGN KEY ("subscriberId") REFERENCES "newsletter_subscribers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newsletter_recipients" ADD CONSTRAINT "newsletter_recipients_sendId_fkey" FOREIGN KEY ("sendId") REFERENCES "newsletter_sends"("id") ON DELETE CASCADE ON UPDATE CASCADE;
