import { db } from './db.js';
import { parseYouTubeUrl, parseYouTubeResource } from './youtube.js';
import { resolveResourceName } from './resourceMetadata.js';
import { savePdfToStorage, getPdfFromStorage, deletePdfFromStorage } from './pdfStorage.js';

export const resourceVideoId = resource => parseYouTubeUrl(resource?.url || resource?.youtubeUrl || '') ||
  (/^[A-Za-z0-9_-]{11}$/.test(resource?.videoId || '') ? resource.videoId : null);
export const safeResourceUrl = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
export function studyResourceDisplay(resource) {
  const parsed = parseYouTubeResource(resource.url || resource.youtubeUrl || '');
  if (resource.type === 'image') return { label: 'Image', icon: '🖼' };
  if (resource.type === 'pdf') return { label: 'PDF', icon: '📄' };
  if (resource.playlistId || parsed?.playlistId || ['playlist', 'youtube_playlist'].includes(resource.type)) return { label: 'YouTube Playlist', icon: '▶' };
  if (resourceVideoId(resource) || ['youtube', 'youtube_video'].includes(resource.type)) {
    const original = resource.url || resource.youtubeUrl || '';
    const short = parsed && new URL(safeResourceUrl(original) || 'https://' + original).pathname.startsWith('/shorts/');
    return { label: short ? 'YouTube Short' : 'YouTube Video', icon: '▶' };
  }
  return { label: 'Website', icon: '🔗' };
}

export function detectedLinkLabel(value) {
  const url = value.trim();
  return safeResourceUrl(url) || parseYouTubeResource(url) ? studyResourceDisplay({ url }).label : '';
}

export async function prepareStudyLink(subjectId, value, name = '') {
  const original = value.trim();
  const parsed = parseYouTubeResource(original);
  const url = safeResourceUrl(original) || (parsed ? safeResourceUrl('https://' + original) : null);
  if (!url) throw new Error('Enter a valid HTTP or HTTPS link.');
  const domain = new URL(url).hostname.replace(/^www\./, '');
  const type = parsed?.playlistId ? 'youtube_playlist' : parsed?.videoId ? 'youtube_video' : 'website';
  const title = await resolveResourceName({ customName: name, url });
  return { ...parsed, title, type, url: safeResourceUrl(original) ? original : url, domain, subjectId, dateAdded: new Date().toISOString() };
}

export async function saveStudyPdf(subjectId, file) {
  if (!file || !(await file.slice(0, 1024).text()).includes('%PDF-')) throw new Error('Choose a valid PDF file.');
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const fingerprint = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const existing = db.getResources().find(resource => resource.subjectId === subjectId && resource.pdfFingerprint === fingerprint);
  if (existing && await getPdfFromStorage(existing.pdfStorageId || existing.id)) return existing;
  const pdfStorageId = existing ? existing.pdfStorageId || existing.id : 'subject-pdf-' + crypto.randomUUID();
  if (!await savePdfToStorage(pdfStorageId, file, file.name)) throw new Error('The PDF could not be saved on this device.');
  if (existing) return existing;
  const resource = db.addResource({
    subjectId, type: 'pdf', title: file.name, pdfFileName: file.name, hasPdfFile: true, pdfStorageId,
    pdfFingerprint: fingerprint, dateAdded: new Date().toISOString()
  });
  if (resource.pdfStorageId !== pdfStorageId) await deletePdfFromStorage(pdfStorageId);
  return resource;
}
