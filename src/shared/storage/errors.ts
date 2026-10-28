import { AppError } from "@/shared/lib/errors"

export function storageFailed(cause: unknown): AppError {
  return new AppError(
    "PROVIDER_FAILED",
    "We couldn't reach file storage. Try again in a moment.",
    { cause }
  )
}
