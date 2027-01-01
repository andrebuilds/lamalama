-- AlterTable
ALTER TABLE "footage" ADD COLUMN     "transcript" JSONB,
ADD COLUMN     "transcriptError" TEXT,
ADD COLUMN     "transcriptAskedAt" TIMESTAMP(3),
ADD COLUMN     "transcriptStatus" "FootageAnalysisStatus";
