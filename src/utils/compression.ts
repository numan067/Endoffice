import JSZip from 'jszip';
import { OfficeFile } from '../types';
import { loadBlob, saveBlob } from './blobStore';

export interface CompressionStats {
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function compressBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(toArrayBuffer(input));
    await writer.close();
    const outBuf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(outBuf);
  }

  // Fallback: JSZip DEFLATE level 9 (maximum compression)
  const zip = new JSZip();
  zip.file('d', input, { compression: 'DEFLATE', compressionOptions: { level: 9 } });
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
}

export async function decompressBytes(input: Uint8Array): Promise<Uint8Array> {
  // Check gzip magic header (1F 8B)
  const isGzip = input.length >= 2 && input[0] === 0x1f && input[1] === 0x8b;
  if (isGzip && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    await writer.write(toArrayBuffer(input));
    await writer.close();
    const outBuf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(outBuf);
  }

  const zip = await JSZip.loadAsync(input);
  const entry = zip.file('d');
  if (!entry) throw new Error('Arşiv verisi bulunamadı.');
  return entry.async('uint8array');
}

export async function compressJsonPayload<T>(
  data: T,
): Promise<{ payload: string; stats: CompressionStats }> {
  const json = JSON.stringify(data);
  const rawBytes = new TextEncoder().encode(json);
  const packed = await compressBytes(rawBytes);
  const savedPercent =
    rawBytes.length === 0
      ? 0
      : Math.max(0, Math.round(((rawBytes.length - packed.length) / rawBytes.length) * 100));

  return {
    payload: bytesToBase64(packed),
    stats: {
      originalBytes: rawBytes.length,
      compressedBytes: packed.length,
      savedPercent,
    },
  };
}

export async function decompressJsonPayload<T>(payload: string): Promise<T> {
  const packed = base64ToBytes(payload);
  const rawBytes = await decompressBytes(packed);
  const json = new TextDecoder('utf-8').decode(rawBytes);
  return JSON.parse(json) as T;
}

export async function measureWorkspaceCompression(files: OfficeFile[]): Promise<CompressionStats> {
  const { stats } = await compressJsonPayload(files);
  return stats;
}

export async function exportCompressedBackup(files: OfficeFile[]): Promise<{
  blob: Blob;
  stats: CompressionStats;
  filename: string;
}> {
  const zip = new JSZip();
  const manifestJson = JSON.stringify(files);
  let totalOriginal = new TextEncoder().encode(manifestJson).length;

  zip.file('manifest.json', manifestJson, {
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const blobsFolder = zip.folder('blobs');
  for (const file of files) {
    const key = file.pdf?.blobKey ?? file.office?.blobKey;
    if (!key || !blobsFolder) continue;
    const buf = await loadBlob(key);
    if (buf) {
      totalOriginal += buf.byteLength;
      blobsFolder.file(key, buf, {
        compression: 'DEFLATE',
        compressionOptions: { level: 9 },
      });
    }
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const savedPercent =
    totalOriginal === 0
      ? 0
      : Math.max(0, Math.round(((totalOriginal - blob.size) / totalOriginal) * 100));

  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    blob,
    filename: `ENDoffice-yedek-${dateStamp}.endz`,
    stats: {
      originalBytes: totalOriginal,
      compressedBytes: blob.size,
      savedPercent,
    },
  };
}

export async function importCompressedBackup(archiveFile: File): Promise<OfficeFile[]> {
  const buffer = await archiveFile.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const manifestEntry = zip.file('manifest.json');
  if (!manifestEntry) {
    throw new Error('Geçersiz ENDoffice yedek dosyası.');
  }
  const manifestText = await manifestEntry.async('string');
  const parsed = JSON.parse(manifestText) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Yedek manifesti okunamadı.');
  }

  const blobEntries = Object.values(zip.files).filter(
    (entry) => !entry.dir && entry.name.startsWith('blobs/'),
  );
  for (const entry of blobEntries) {
    const key = entry.name.slice('blobs/'.length);
    if (!key) continue;
    const data = await entry.async('arraybuffer');
    await saveBlob(key, data);
  }

  return parsed as OfficeFile[];
}
