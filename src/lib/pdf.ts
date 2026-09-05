import { PDFParse } from "pdf-parse";

/**
 * Extract raw text from a PDF buffer (server-side).
 * Used to feed KYS forms into the Gemini extraction prompt.
 */
export async function pdfToText(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  try {
    const { text } = await parser.getText();
    return text.trim();
  } finally {
    await parser.destroy();
  }
}
