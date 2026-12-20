import { OfficeFile } from '../types';
import { downloadArrayBuffer, saveBlob } from './blobStore';
import { loadFileHandle, writeHandleBytes } from './fileHandleStore';
import { serializeOfficeFile } from './officeExporters';

export interface SaveOverResult {
  mode: 'native-uri' | 'native-picker' | 'fs-handle' | 'download' | 'library-only';
  message: string;
}

function uint8ToBase64Chunk(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function writeBytesToNativeUri(
  sourceUri: string,
  bytes: Uint8Array,
): Promise<boolean> {
  const bridge = window.EndofficeNative;
  if (!bridge?.beginWriteUri || !bridge.appendWriteUriChunk || !bridge.commitWriteUri) {
    return false;
  }
  try {
    const token = bridge.beginWriteUri(sourceUri);
    if (!token) return false;
    const chunkSize = 192 * 1024;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      const ok = bridge.appendWriteUriChunk(token, uint8ToBase64Chunk(slice));
      if (!ok) {
        bridge.cancelWriteUri?.(token);
        return false;
      }
    }
    return Boolean(bridge.commitWriteUri(token));
  } catch {
    return false;
  }
}

async function saveViaNativePicker(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<boolean> {
  const bridge = window.EndofficeNative;
  if (!bridge?.beginTempSaveFile || !bridge.appendTempSaveChunk || !bridge.launchCreateDocument) {
    return false;
  }
  try {
    const tempId = bridge.beginTempSaveFile();
    if (!tempId) return false;
    const chunkSize = 192 * 1024;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      if (!bridge.appendTempSaveChunk(tempId, uint8ToBase64Chunk(slice))) {
        return false;
      }
    }
    return Boolean(bridge.launchCreateDocument(fileName, mimeType, tempId));
  } catch {
    return false;
  }
}

/**
 * Saves an edited file directly over the original file whenever possible:
 * 1) Android native ContentResolver write-back (`content://` URI with write grant)
 * 2) Web File System Access API (`FileSystemFileHandle`)
 * 3) Updates IndexedDB blob store (for PDFs & binary files)
 * 4) On Android read-only URI, optionally launches `ACTION_CREATE_DOCUMENT` picker
 * 5) Falls back cleanly to downloading with the exact original filename
 */
export async function saveFileOverOriginal(
  file: OfficeFile,
  options?: {
    pdfBytesOverride?: Uint8Array;
    forceExportDownload?: boolean;
  },
): Promise<SaveOverResult> {
  const serialized = await serializeOfficeFile(file, {
    pdfBytesOverride: options?.pdfBytesOverride,
  });

  // Always update local IndexedDB blob so reopening inside ENDoffice shows saved changes
  const blobKey = file.pdf?.blobKey ?? file.office?.blobKey;
  if (blobKey && serialized.bytes.byteLength > 0) {
    const copyBuf = serialized.bytes.buffer.slice(
      serialized.bytes.byteOffset,
      serialized.bytes.byteOffset + serialized.bytes.byteLength,
    ) as ArrayBuffer;
    await saveBlob(blobKey, copyBuf);
  }

  // 1. Try overwriting Android original content:// URI directly
  if (!options?.forceExportDownload && file.sourceUri && serialized.bytes.byteLength > 0) {
    const wrote = await writeBytesToNativeUri(file.sourceUri, serialized.bytes);
    if (wrote) {
      return {
        mode: 'native-uri',
        message: `${serialized.fileName} orijinal dosyasının üzerine kaydedildi.`,
      };
    }
  }

  // 2. Try overwriting web FileSystemFileHandle directly
  if (!options?.forceExportDownload && serialized.bytes.byteLength > 0) {
    const handle = await loadFileHandle(file.id);
    if (handle) {
      const wrote = await writeHandleBytes(handle, serialized.bytes);
      if (wrote) {
        return {
          mode: 'fs-handle',
          message: `${serialized.fileName} orijinal dosyasının üzerine kaydedildi.`,
        };
      }
    }
  }

  // 3. Explicit export or read-only external file -> Android Create Document picker or browser download
  if (options?.forceExportDownload || file.sourceUri) {
    if (window.EndofficeNative?.launchCreateDocument && serialized.bytes.byteLength > 0) {
      const launched = await saveViaNativePicker(
        serialized.fileName,
        serialized.mimeType,
        serialized.bytes,
      );
      if (launched) {
        return {
          mode: 'native-picker',
          message: file.sourceUri
            ? 'Kaynak dosya salt okunur olduğu için kaydetme konumu açıldı.'
            : `${serialized.fileName} için kaydetme konumu açıldı.`,
        };
      }
    }

    if (serialized.bytes.byteLength > 0) {
      const copyBuf = serialized.bytes.buffer.slice(
        serialized.bytes.byteOffset,
        serialized.bytes.byteOffset + serialized.bytes.byteLength,
      ) as ArrayBuffer;
      downloadArrayBuffer(serialized.fileName, copyBuf);
      return {
        mode: 'download',
        message: `${serialized.fileName} kaydedildi (indirildi).`,
      };
    }
  }

  // 4. In-app library document (always updated in state/localStorage/cloud by caller)
  return {
    mode: 'library-only',
    message: `${serialized.fileName} ENDoffice içine kaydedildi.`,
  };
}
