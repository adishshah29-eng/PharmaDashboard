import mammoth from "mammoth";

/**
 * Extract raw text from a .docx buffer (server-side).
 * Used to feed KYS forms into the Gemini extraction prompt.
 */
export async function docxToText(buffer: Buffer): Promise<string> {
  const { value } = await mammoth.extractRawText({ buffer });
  return value.trim();
}
