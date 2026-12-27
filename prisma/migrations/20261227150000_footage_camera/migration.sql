-- AlterTable
ALTER TABLE "footage" ADD COLUMN     "cameraDurationMs" INTEGER,
ADD COLUMN     "cameraKey" TEXT,
ADD COLUMN     "cameraOriginalKey" TEXT,
ADD COLUMN     "cameraSizeBytes" INTEGER;
