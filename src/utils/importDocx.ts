import mammoth from 'mammoth';

export interface ImportedDocxResult {
  html: string;
  fileName: string;
  warnings: string[];
}

export async function importDocxFile(file: File): Promise<ImportedDocxResult> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return {
    html: result.value || '<p></p>',
    fileName: file.name,
    warnings: result.messages.map((m) => m.message),
  };
}
