import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCvDocumentText,
  extractTextFromDocxBytes,
  extractTextFromPdfBytes,
} from '../cv-file-extractor.ts';

function buildUncompressedZipEntry(filename: string, xmlContent: string): Uint8Array {
  const nameBytes = new TextEncoder().encode(filename);
  const dataBytes = new TextEncoder().encode(xmlContent);
  const total = 30 + nameBytes.length + dataBytes.length;
  const buf = new Uint8Array(total);
  const view = new DataView(buf.buffer);
  view.setUint32(0, 0x04034b50, true); // Local file header signature
  view.setUint16(8, 0, true); // Store (uncompressed)
  view.setUint32(18, dataBytes.length, true);
  view.setUint32(22, dataBytes.length, true);
  view.setUint16(26, nameBytes.length, true);
  buf.set(nameBytes, 30);
  buf.set(dataBytes, 30 + nameBytes.length);
  return buf;
}

test('extractTextFromDocxBytes reads word/document.xml text and decodes XML entities', async () => {
  const xml =
    '<w:document><w:body><w:p><w:r><w:t>Senior Backend &amp; Cloud Engineer</w:t></w:r></w:p><w:p><w:r><w:t>Go, Docker, PostgreSQL</w:t></w:r></w:p></w:body></w:document>';
  const zipBytes = buildUncompressedZipEntry('word/document.xml', xml);
  const text = await extractTextFromDocxBytes(zipBytes);
  assert.match(text, /Senior Backend & Cloud Engineer/);
  assert.match(text, /Go, Docker, PostgreSQL/);
});

test('extractTextFromPdfBytes extracts plain PDF Tj text operators', () => {
  const rawPdf = '%PDF-1.4\n1 0 obj <<>> stream\nBT (Rizky Engineer Resume) Tj (TypeScript React Go) Tj ET\nendstream';
  const text = extractTextFromPdfBytes(new TextEncoder().encode(rawPdf));
  assert.match(text, /Rizky Engineer Resume/);
  assert.match(text, /TypeScript React Go/);
});

test('extractCvDocumentText extracts .txt files and rejects invalid types or >10MB files', async () => {
  const txtFile = new File(['Experience in TypeScript & Go'], 'resume.txt', { type: 'text/plain' });
  const extracted = await extractCvDocumentText(txtFile);
  assert.equal(extracted.text, 'Experience in TypeScript & Go');

  const badFile = new File(['binary'], 'malware.exe', { type: 'application/octet-stream' });
  await assert.rejects(() => extractCvDocumentText(badFile), /Format file CV harus PDF, DOCX, TXT, atau MD/);

  const hugeMock = { name: 'huge.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 } as File;
  await assert.rejects(() => extractCvDocumentText(hugeMock), /Ukuran file CV maksimal 10 MB/);
});
