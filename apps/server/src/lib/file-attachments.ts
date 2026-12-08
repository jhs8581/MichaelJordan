import path from 'node:path';

export type AttachmentKind = 'image' | 'video' | 'file';

const EXT_MIME_PAIRS: Array<[string, string]> = [
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.bmp', 'image/bmp'],
  ['.heic', 'image/heic'],
  ['.heif', 'image/heif'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime'],
  ['.m4v', 'video/mp4'],
  ['.avi', 'video/x-msvideo'],
  ['.mkv', 'video/x-matroska'],
  ['.zip', 'application/zip'],
  ['.pdf', 'application/pdf'],
  ['.txt', 'text/plain'],
  ['.csv', 'text/csv'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
];

export const ALLOWED_ATTACHMENT_EXTS = new Set(EXT_MIME_PAIRS.map(([ext]) => ext));

export const ATTACHMENT_EXT_MIME: Record<string, string> = EXT_MIME_PAIRS.reduce<Record<string, string>>(
  (acc, [ext, mime]) => {
    acc[ext] = mime;
    return acc;
  },
  {},
);

export function getExtensionFromFilename(filename: string): string {
  return path.extname(filename).toLowerCase();
}

export function getMimeTypeForExtension(ext: string): string | undefined {
  return ATTACHMENT_EXT_MIME[ext.toLowerCase()];
}

export function getAttachmentKind(input: { fileUrl?: string | null; fileName?: string | null; fileMimeType?: string | null }): AttachmentKind {
  const mime = input.fileMimeType?.toLowerCase();
  if (mime) {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
  }
  const source = input.fileName ?? input.fileUrl ?? '';
  const ext = getExtensionFromFilename(source);
  const byExtMime = getMimeTypeForExtension(ext);
  if (byExtMime?.startsWith('image/')) return 'image';
  if (byExtMime?.startsWith('video/')) return 'video';
  return 'file';
}

export function sanitizeOriginalFileName(filename: string): string {
  const base = path.basename(filename).trim();
  const normalized = base.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
  if (normalized.length <= 255) return normalized;
  const ext = getExtensionFromFilename(normalized);
  const nameOnly = normalized.slice(0, normalized.length - ext.length);
  return `${nameOnly.slice(0, 255 - ext.length)}${ext}`;
}
