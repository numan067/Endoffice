import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OfficeFile } from '../types';
import { OperationType, db, handleFirestoreError, isFirestoreOfflineError } from '../firebase';
import { loadBlob, saveBlob } from './blobStore';
import {
  compressBytes,
  compressJsonPayload,
  decompressBytes,
  decompressJsonPayload,
} from './compression';

const MAX_PAYLOAD_CHARS = 850_000;
const CHUNK_CHAR_SIZE = 600_000;
const MAX_CHUNKS = 20;

export interface CloudSyncSummary {
  files: OfficeFile[];
  totalOriginalBytes: number;
  totalCompressedBytes: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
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

function safeDocId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'doc_1';
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'ENDoffice Kullanıcısı').slice(
    0,
    120,
  );
  const photoUrl = user.photoURL ? user.photoURL.slice(0, 500) : undefined;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        ownerId: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) payload.photoUrl = photoUrl;
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        ownerId: user.uid,
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (photoUrl) updatePayload.photoUrl = photoUrl;
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    if (isFirestoreOfflineError(error)) return;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudFile(
  userId: string,
  file: OfficeFile,
  includeBinaryChunks = false,
): Promise<{ originalBytes: number; compressedBytes: number; savedPercent: number }> {
  const fileId = safeDocId(file.id);
  const filePath = `users/${userId}/files/${fileId}`;
  const ref = doc(db, 'users', userId, 'files', fileId);

  // Compress file JSON payload with Gzip/Deflate level 9
  const normalizedFile: OfficeFile = {
    ...file,
    id: fileId,
    title: (file.title.trim() || 'Adsız Dosya').slice(0, 200),
    ext: (file.ext ?? '').replace(/^\./, '').toLowerCase().slice(0, 16),
  };

  const { payload, stats } = await compressJsonPayload(normalizedFile);
  if (payload.length > MAX_PAYLOAD_CHARS) {
    throw new Error('Dosya içeriği sıkıştırılmış halde bile bulut sınırını (850 KB) aşıyor.');
  }

  let chunkCount = 0;
  let totalOriginal = stats.originalBytes;
  let totalCompressed = stats.compressedBytes;
  let preparedChunks: string[] = [];

  const blobKey = normalizedFile.pdf?.blobKey ?? normalizedFile.office?.blobKey;
  if (includeBinaryChunks && blobKey) {
    const rawBuf = await loadBlob(blobKey);
    if (rawBuf) {
      const rawBytes = new Uint8Array(rawBuf);
      const compressedBin = await compressBytes(rawBytes);
      const b64 = bytesToBase64(compressedBin);
      const slices: string[] = [];
      for (let i = 0; i < b64.length; i += CHUNK_CHAR_SIZE) {
        slices.push(b64.slice(i, i + CHUNK_CHAR_SIZE));
      }
      if (slices.length <= MAX_CHUNKS) {
        preparedChunks = slices;
        chunkCount = slices.length;
        totalOriginal += rawBytes.byteLength;
        totalCompressed += compressedBin.byteLength;
      }
    }
  }

  try {
    const existingSnap = await getDoc(ref);
    const keepChunkCount =
      includeBinaryChunks
        ? chunkCount
        : existingSnap.exists()
          ? Number(existingSnap.data().chunkCount ?? 0)
          : 0;

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: userId,
        title: normalizedFile.title,
        fileType: normalizedFile.type,
        ext: normalizedFile.ext ?? '',
        compressedPayload: payload,
        originalBytes: Math.min(totalOriginal, 50_000_000),
        compressedBytes: Math.min(stats.compressedBytes, MAX_PAYLOAD_CHARS),
        chunkCount: keepChunkCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: normalizedFile.title,
        ext: normalizedFile.ext ?? '',
        compressedPayload: payload,
        originalBytes: Math.min(totalOriginal, 50_000_000),
        compressedBytes: Math.min(stats.compressedBytes, MAX_PAYLOAD_CHARS),
        chunkCount: keepChunkCount,
        updatedAt: serverTimestamp(),
      });
    }

    if (includeBinaryChunks && preparedChunks.length > 0) {
      for (let i = 0; i < preparedChunks.length; i += 1) {
        const chunkRef = doc(db, 'users', userId, 'files', fileId, 'chunks', `chunk_${i}`);
        const chunkSnap = await getDoc(chunkRef);
        if (!chunkSnap.exists()) {
          await setDoc(chunkRef, {
            ownerId: userId,
            index: i,
            data: preparedChunks[i],
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(chunkRef, {
            data: preparedChunks[i],
          });
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, filePath);
  }

  const savedPercent =
    totalOriginal === 0
      ? 0
      : Math.max(0, Math.round(((totalOriginal - totalCompressed) / totalOriginal) * 100));

  return {
    originalBytes: totalOriginal,
    compressedBytes: totalCompressed,
    savedPercent,
  };
}

export async function loadCloudFiles(userId: string): Promise<CloudSyncSummary> {
  const path = `users/${userId}/files`;
  try {
    const q = query(
      collection(db, 'users', userId, 'files'),
      where('ownerId', '==', userId),
      limit(100),
    );
    const snap = await getDocs(q);
    const files: OfficeFile[] = [];
    let totalOriginalBytes = 0;
    let totalCompressedBytes = 0;

    for (const d of snap.docs) {
      const data = d.data();
      totalOriginalBytes += Number(data.originalBytes ?? 0);
      totalCompressedBytes += Number(data.compressedBytes ?? 0);
      if (typeof data.compressedPayload === 'string') {
        try {
          const decoded = await decompressJsonPayload<OfficeFile>(data.compressedPayload);
          files.push({
            ...decoded,
            id: d.id,
          });
        } catch {
          // Skip corrupted record gracefully
        }
      }
    }

    return { files, totalOriginalBytes, totalCompressedBytes };
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      return { files: [], totalOriginalBytes: 0, totalCompressedBytes: 0 };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureCloudBlobCached(
  userId: string,
  file: OfficeFile,
): Promise<boolean> {
  const blobKey = file.pdf?.blobKey ?? file.office?.blobKey;
  if (!blobKey) return false;
  const existingLocal = await loadBlob(blobKey);
  if (existingLocal) return true;

  const chunksPath = `users/${userId}/files/${safeDocId(file.id)}/chunks`;
  try {
    const q = query(
      collection(db, 'users', userId, 'files', safeDocId(file.id), 'chunks'),
      where('ownerId', '==', userId),
      limit(MAX_CHUNKS),
    );
    const snap = await getDocs(q);
    if (snap.empty) return false;
    const b64 = snap.docs
      .sort((a, b) => Number(a.data().index ?? 0) - Number(b.data().index ?? 0))
      .map((d) => String(d.data().data ?? ''))
      .join('');
    const compressedBytes = base64ToBytes(b64);
    const rawBytes = await decompressBytes(compressedBytes);
    const bufferCopy = new Uint8Array(rawBytes.byteLength);
    bufferCopy.set(rawBytes);
    await saveBlob(blobKey, bufferCopy.buffer);
    return true;
  } catch (error) {
    if (isFirestoreOfflineError(error)) return false;
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }
}

export async function deleteCloudFile(userId: string, fileId: string): Promise<void> {
  const safeId = safeDocId(fileId);
  const path = `users/${userId}/files/${safeId}`;
  try {
    // Delete any binary chunks first while parent still exists (Master Gate requirement)
    const chunksQ = query(
      collection(db, 'users', userId, 'files', safeId, 'chunks'),
      where('ownerId', '==', userId),
      limit(MAX_CHUNKS),
    );
    const chunksSnap = await getDocs(chunksQ);
    for (const chunkDoc of chunksSnap.docs) {
      await deleteDoc(chunkDoc.ref);
    }
    await deleteDoc(doc(db, 'users', userId, 'files', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
