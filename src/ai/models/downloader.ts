import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { unzipSync } from 'fflate';

import type { InstalledModel, ModelCatalogItem } from '@/types/pocket';

function getModelsRoot(): Directory {
  const root = new Directory(Paths.document, 'models');
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }
  return root;
}

export function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? uri.slice('file://'.length) : uri;
}

export function getAvailableDiskMb(): number | null {
  if (Platform.OS === 'web') return null;
  try {
    return Math.round(Paths.availableDiskSpace / (1024 * 1024));
  } catch {
    return null;
  }
}

export async function downloadCatalogModel(
  item: ModelCatalogItem,
  onProgress?: (fraction: number) => void,
): Promise<Omit<InstalledModel, 'downloadedAt'>> {
  if (Platform.OS === 'web') {
    throw new Error('Offline model downloads require Android or iOS.');
  }

  const root = getModelsRoot();
  const modelDir = new Directory(root, item.id);
  if (modelDir.exists) {
    modelDir.delete();
  }
  modelDir.create({ intermediates: true, idempotent: true });

  const archiveFile = new File(Paths.cache, item.fileName);
  if (archiveFile.exists) {
    archiveFile.delete();
  }

  const task = File.createDownloadTask(item.downloadUrl, archiveFile, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      if (totalBytes > 0) {
        onProgress?.(Math.min(0.88, (bytesWritten / totalBytes) * 0.88));
      }
    },
  });

  const downloaded = await task.downloadAsync();
  if (!downloaded || !downloaded.exists) {
    throw new Error(`Download cancelled or incomplete for ${item.name}.`);
  }

  onProgress?.(0.92);

  let totalExtractedBytes = 0;
  if (item.archiveFormat === 'zip') {
    const zipBytes = await downloaded.bytes();
    const entries = unzipSync(zipBytes);
    const entryNames = Object.keys(entries);

    // Detect whether the zip wraps everything inside a single top-level directory
    const firstSegments = new Set(
      entryNames
        .map((n) => n.split('/').filter(Boolean)[0])
        .filter((s): s is string => Boolean(s)),
    );
    const stripTopFolder = firstSegments.size === 1 ? Array.from(firstSegments)[0] : null;

    for (const rawName of entryNames) {
      if (rawName.endsWith('/')) continue;
      const bytes = entries[rawName];
      let relPath = rawName.replace(/^\/+/, '');
      if (stripTopFolder && relPath.startsWith(`${stripTopFolder}/`)) {
        relPath = relPath.slice(stripTopFolder.length + 1);
      }
      if (!relPath || relPath.includes('..')) continue;

      const parts = relPath.split('/').filter(Boolean);
      const fileName = parts.pop();
      if (!fileName) continue;

      let parentDir = modelDir;
      for (const folder of parts) {
        parentDir = new Directory(parentDir, folder);
        if (!parentDir.exists) {
          parentDir.create({ intermediates: true, idempotent: true });
        }
      }

      const outFile = new File(parentDir, fileName);
      outFile.create({ overwrite: true, intermediates: true });
      await outFile.write(bytes);
      totalExtractedBytes += bytes.byteLength;
    }

    downloaded.delete();
  } else {
    const targetFile = new File(modelDir, item.fileName);
    await downloaded.move(targetFile);
    totalExtractedBytes = targetFile.size ?? item.sizeMb * 1024 * 1024;
  }

  onProgress?.(1);

  return {
    id: item.id,
    name: item.name,
    role: item.role,
    localPath: stripFileScheme(modelDir.uri),
    sizeBytes: totalExtractedBytes || item.sizeMb * 1024 * 1024,
    isActive: true,
  };
}

export async function deleteLocalModel(localPath: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const uri = localPath.startsWith('file://') ? localPath : `file://${localPath}`;
  try {
    const dir = new Directory(uri);
    if (dir.exists) {
      dir.delete();
    }
  } catch {
    try {
      const file = new File(uri);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Ignore cleanup failures
    }
  }
}
