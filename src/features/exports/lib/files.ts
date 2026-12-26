import type { ExportShape } from "../schema"

/**
 * The download's file name: "Launch video 9x16.mp4". Only characters every
 * file system accepts; never empty.
 */
export function downloadFileName(name: string, shape: ExportShape) {
  const safe = name
    .normalize("NFKD")
    .replace(/[^\w .()-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
  return `${safe || "Video"} ${shape.replace(":", "x")}.mp4`
}

/**
 * What an export is called. A video nobody named says "Untitled video",
 * which tells nothing in a downloads folder or an inbox: the product does.
 */
export function exportName(name: string, product: string) {
  return name === "Untitled video" && product.trim()
    ? `${product.trim()} video`
    : name
}

/** A Content-Disposition that downloads under `fileName`. */
export function attachment(fileName: string) {
  return `attachment; filename="${fileName.replace(/"/g, "")}"`
}
