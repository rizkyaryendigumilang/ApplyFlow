/**
 * Lightweight client-side CV document text extraction for .txt, .md, .docx, and uncompressed PDF streams.
 * Runs fully in-browser without third-party bundle overhead.
 */

const MAX_CV_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 24000;

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser tidak mendukung DecompressionStream untuk membaca DOCX.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Extracts word/document.xml text from a ZIP (.docx) buffer using standard Central/Local headers.
 */
export async function extractTextFromDocxBytes(bytes: Uint8Array): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) {
      break;
    }
    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > bytes.length) break;

    const entryName = new TextDecoder().decode(bytes.subarray(nameStart, nameEnd));
    const dataStart = nameEnd + extraLen;
    if (dataStart + compressedSize > bytes.length) break;

    if (entryName === 'word/document.xml' && compressedSize > 0) {
      const slice = bytes.subarray(dataStart, dataStart + compressedSize);
      let xmlBytes: Uint8Array;
      if (compressionMethod === 0) {
        xmlBytes = slice;
      } else if (compressionMethod === 8) {
        xmlBytes = await inflateRawBytes(slice);
      } else {
        throw new Error(`Metode kompresi DOCX tidak didukung (${compressionMethod}).`);
      }
      const xml = new TextDecoder('utf-8').decode(xmlBytes);
      return decodeXmlEntities(xml).slice(0, MAX_EXTRACTED_CHARS);
    }

    if (compressedSize === 0 && (view.getUint16(offset + 6, true) & 0x08) !== 0) {
      // Data descriptor flag set; scan central directory instead
      break;
    }
    offset = dataStart + compressedSize;
  }

  // Fallback: locate End of Central Directory (0x06054b50) and scan CD entries
  for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i++) {
    if (view.getUint32(i, true) === 0x06054b50) {
      let cdOffset = view.getUint32(i + 16, true);
      const totalEntries = view.getUint16(i + 10, true);
      for (let e = 0; e < totalEntries && cdOffset + 46 <= bytes.length; e++) {
        if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
        const compressionMethod = view.getUint16(cdOffset + 10, true);
        const compressedSize = view.getUint32(cdOffset + 20, true);
        const nameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const commentLen = view.getUint16(cdOffset + 32, true);
        const localOffset = view.getUint32(cdOffset + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
        if (name === 'word/document.xml' && localOffset + 30 <= bytes.length) {
          const lNameLen = view.getUint16(localOffset + 26, true);
          const lExtraLen = view.getUint16(localOffset + 28, true);
          const dStart = localOffset + 30 + lNameLen + lExtraLen;
          const payload = bytes.subarray(dStart, dStart + compressedSize);
          const xmlBytes =
            compressionMethod === 0
              ? payload
              : compressionMethod === 8
              ? await inflateRawBytes(payload)
              : new Uint8Array();
          const xml = new TextDecoder('utf-8').decode(xmlBytes);
          return decodeXmlEntities(xml).slice(0, MAX_EXTRACTED_CHARS);
        }
        cdOffset += 46 + nameLen + extraLen + commentLen;
      }
      break;
    }
  }

  return '';
}

/**
 * Best-effort ASCII/UTF-8 text extraction for PDF files containing uncompressed text operators.
 */
export function extractTextFromPdfBytes(bytes: Uint8Array): string {
  const raw = new TextDecoder('latin1').decode(bytes);
  const segments: string[] = [];
  const tjMatches = raw.matchAll(/\(([^()\\]{2,200})\)\s*Tj/g);
  for (const m of tjMatches) {
    const cleaned = m[1].replace(/[^\x20-\x7E\n]/g, ' ').trim();
    if (cleaned) segments.push(cleaned);
    if (segments.length >= 600) break;
  }
  return segments.join(' ').replace(/\s+/g, ' ').trim().slice(0, MAX_EXTRACTED_CHARS);
}

export async function extractCvDocumentText(file: File): Promise<{
  text: string;
  note: string;
}> {
  if (file.size > MAX_CV_FILE_BYTES) {
    throw new Error('Ukuran file CV maksimal 10 MB.');
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || file.type.startsWith('text/')) {
    const text = (await file.text()).slice(0, MAX_EXTRACTED_CHARS).trim();
    return { text, note: text ? 'Teks diekstrak dari dokumen teks.' : 'Dokumen kosong.' };
  }
  if (
    lowerName.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const text = await extractTextFromDocxBytes(buf);
      return {
        text,
        note: text
          ? 'Teks berhasil diekstrak dari file DOCX.'
          : 'File DOCX tersimpan, namun teks tidak ditemukan.',
      };
    } catch {
      return { text: '', note: 'File DOCX tersimpan (ekstraksi teks otomatis tidak tersedia).' };
    }
  }
  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const buf = new Uint8Array(await file.arrayBuffer());
    const text = extractTextFromPdfBytes(buf);
    return {
      text,
      note: text
        ? 'Teks parsial diekstrak dari stream PDF.'
        : 'File PDF tersimpan (stream PDF terkompresi/gambar — isi ringkasan teks di profil atau formatter ATS untuk matching maksimal).',
    };
  }
  throw new Error('Format file CV harus PDF, DOCX, TXT, atau MD.');
}
