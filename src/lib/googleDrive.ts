/**
 * Helpers that turn Google Drive / Google Sheets share links into URLs that
 * can be fetched directly (CSV) or used in an <img src> (pictures).
 * Non-Google URLs and local paths (e.g. /images/foo.png) are returned unchanged.
 */

function extractDriveFileId(url: string): string | null {
  if (!/^(https?:\/\/)?(drive|docs)\.google\.com\//.test(url)) return null;
  // https://drive.google.com/file/d/<id>/view?usp=sharing
  const pathMatch = url.match(/\/file\/d\/([\w-]+)/);
  if (pathMatch) return pathMatch[1];
  // https://drive.google.com/open?id=<id> or .../uc?id=<id>&export=...
  const queryMatch = url.match(/[?&]id=([\w-]+)/);
  if (queryMatch) return queryMatch[1];
  return null;
}

/** Share link → direct download link for a CSV file (Drive file or Google Sheet). */
export function toCsvDownloadUrl(url: string): string {
  const trimmed = url.trim();

  // Google Sheets: https://docs.google.com/spreadsheets/d/<id>/edit#gid=<gid>
  const sheetMatch = trimmed.match(/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
  if (sheetMatch) {
    if (/\/pub\b|\/export\b|output=csv|format=csv/.test(trimmed)) return trimmed;
    const gid = trimmed.match(/[#&?]gid=(\d+)/)?.[1];
    return `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=csv${
      gid ? `&gid=${gid}` : ''
    }`;
  }

  const fileId = extractDriveFileId(trimmed);
  if (fileId) return `https://drive.google.com/uc?export=download&id=${fileId}`;

  return trimmed;
}

/** Share link → URL that renders as an image (Drive's own viewer pages do not). */
export function toImageUrl(url: string): string {
  const trimmed = url.trim();
  const fileId = extractDriveFileId(trimmed);
  return fileId ? `https://lh3.googleusercontent.com/d/${fileId}` : trimmed;
}
