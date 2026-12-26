/**
 * Drops the query of every link in a renderer's error: a clip's link is
 * signed (whoever has it can download the file) and errors go to the logs.
 * Links also come percent-encoded, inside the renderer's own proxy links.
 */
export function withoutSignedLinks(text: string) {
  return text
    .replace(/(?:\?|%3F)X-Amz-[^\s\])"'&]*(?:&[^\s\])"']*)?/gi, "?[signed]")
    .replace(/X-Amz-[^\s\])"']*/gi, "[signed]")
}
