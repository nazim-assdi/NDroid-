import { useCallback, useEffect, useRef, useState } from 'react';
import type { DownloadItem, StoreApp } from '../types/store';
import { formatEta, type ReleaseAssetInfo } from '../utils/releaseUtils';

const HISTORY_KEY = 'ndroid_downloads_history_v1';

interface StartDownloadInput {
  appId: string;
  appName: string;
  appAccent: string;
  fileName: string;
  version: string;
  url: string;
  totalBytes: number;
  isUpdate?: boolean;
  isSourceArchive?: boolean;
  autoInstall?: boolean;
}

function loadHistory(): DownloadItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DownloadItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 30).map((item) => ({
      ...item,
      status:
        item.status === 'downloading' || item.status === 'resolving' || item.status === 'installing'
          ? 'paused'
          : item.status,
      speedBps: 0,
      etaText: '—',
      objectUrl: undefined,
    }));
  } catch {
    return [];
  }
}

type PartialFileWriter = {
  write(data: Uint8Array): Promise<void>;
  seek(position: number): Promise<void>;
  truncate(size: number): Promise<void>;
  close(): Promise<void>;
};

type PartialFileHandle = {
  getFile(): Promise<File>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<PartialFileWriter>;
};

async function getPartialFileHandle(id: string, create = true): Promise<PartialFileHandle | null> {
  try {
    const storage = navigator.storage as StorageManager & { getDirectory?: () => Promise<any> };
    if (!storage.getDirectory) return null;
    const root = await storage.getDirectory();
    return await root.getFileHandle(`ndroid-${id}.part`, { create }) as PartialFileHandle;
  } catch {
    return null;
  }
}

async function removePartialFile(id: string): Promise<void> {
  try {
    const storage = navigator.storage as StorageManager & { getDirectory?: () => Promise<any> };
    if (!storage.getDirectory) return;
    const root = await storage.getDirectory();
    await root.removeEntry(`ndroid-${id}.part`);
  } catch {
    // The file may not exist or OPFS may be unavailable.
  }
}

function triggerBrowserSave(blobUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function useDownloadManager(
  onNotify: (text: string, tone?: 'success' | 'info') => void,
  autoInstallAfterDownload = true
) {
  const [downloads, setDownloads] = useState<DownloadItem[]>(() => loadHistory());

  // Runtime mutable refs for streaming chunks & abort controllers
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const chunksRef = useRef<Map<string, Uint8Array[]>>(new Map());
  const receivedRef = useRef<Map<string, number>>(new Map());
  const onNotifyRef = useRef(onNotify);

  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  // Persist download metadata (never blobs)
  useEffect(() => {
    try {
      const serializable = downloads.slice(0, 30).map(({ objectUrl: _ignored, ...rest }) => rest);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore quota issues
    }
  }, [downloads]);

  // Clean up active requests on unmount
  useEffect(() => {
    return () => {
      for (const ctrl of controllersRef.current.values()) {
        ctrl.abort();
      }
    };
  }, []);

  const patchItem = useCallback((id: string, patch: Partial<DownloadItem>) => {
    setDownloads((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }, []);

  const runStream = useCallback(
    async (item: DownloadItem, resumeFromByte: number) => {
      const existingCtrl = controllersRef.current.get(item.id);
      if (existingCtrl) {
        existingCtrl.abort();
      }

      const controller = new AbortController();
      controllersRef.current.set(item.id, controller);

      let chunks: Uint8Array[] = [];
      let received = resumeFromByte > 0 ? resumeFromByte : 0;
      const partialFile = await getPartialFileHandle(item.id, true);
      let partialWriter: PartialFileWriter | null = null;

      if (partialFile) {
        if (resumeFromByte > 0) {
          received = (await partialFile.getFile()).size;
        } else {
          const truncateWriter = await partialFile.createWritable({ keepExistingData: false });
          await truncateWriter.close();
          received = 0;
        }
      } else {
        chunks = resumeFromByte > 0 ? chunksRef.current.get(item.id) ?? [] : [];
        received = resumeFromByte > 0 ? receivedRef.current.get(item.id) ?? 0 : 0;
        if (resumeFromByte === 0) chunks = [];
        chunksRef.current.set(item.id, chunks);
      }
      receivedRef.current.set(item.id, received);

      patchItem(item.id, {
        status: 'downloading',
        errorMessage: undefined,
        speedBps: 0,
        etaText: 'Connecting…',
      });

      const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MB — stays well under Cloud Run's 32 MB response cap
      const MAX_CHUNK_RETRIES = 2;

      try {
        let total = item.totalBytes;
        let lastTick = performance.now();
        let bytesSinceTick = 0;
        let smoothedSpeed = 0;
        let supportsResume = true;

        const updateProgress = (force = false) => {
          const now = performance.now();
          const elapsed = now - lastTick;
          if (!force && elapsed < 200) return;
          if (elapsed > 0) {
            const instantSpeed = (bytesSinceTick / elapsed) * 1000;
            smoothedSpeed =
              smoothedSpeed === 0 ? instantSpeed : smoothedSpeed * 0.65 + instantSpeed * 0.35;
          }
          const remaining = Math.max(0, total - received);
          patchItem(item.id, {
            receivedBytes: received,
            totalBytes: total,
            speedBps: smoothedSpeed,
            etaText: formatEta(remaining, smoothedSpeed),
            supportsResume,
          });
          lastTick = now;
          bytesSinceTick = 0;
        };

        const streamBody = async (response: Response) => {
          if (!response.body) {
            throw new Error('Browser streaming is unavailable for this response.');
          }
          const reader = response.body.getReader();
          if (partialFile) {
            partialWriter = await partialFile.createWritable({ keepExistingData: true });
            await partialWriter.seek(received);
          }
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (!value) continue;
              if (partialWriter) {
                await partialWriter.write(value);
              } else {
                chunks.push(value);
                chunksRef.current.set(item.id, chunks);
              }
              received += value.byteLength;
              bytesSinceTick += value.byteLength;
              receivedRef.current.set(item.id, received);
              updateProgress(false);
            }
          } finally {
            // Closing commits the last received bytes; interrupted transfers can resume after restart.
            if (partialWriter) {
              await partialWriter.close();
              partialWriter = null;
            }
          }
        };

        let chunkStreamFailures = 0;
        while (true) {
          if (controller.signal.aborted) return;

          const startByte = received;
          const endByte =
            total > 0 ? Math.min(startByte + CHUNK_SIZE - 1, total - 1) : startByte + CHUNK_SIZE - 1;
          const chunkStartChunksLen = chunks.length;
          const chunkStartReceived = received;

          let response: Response | null = null;
          let lastErr: Error | null = null;

          for (let attempt = 0; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
            if (controller.signal.aborted) return;
            try {
              const resp = await fetch(item.proxyUrl, {
                headers: { Range: `bytes=${startByte}-${endByte}` },
                signal: controller.signal,
              });

              if (resp.status === 416 && total > 0 && received >= total) {
                response = resp;
                break;
              }

              if (!resp.ok && resp.status !== 206) {
                let detail = `Download failed (HTTP ${resp.status})`;
                try {
                  const ct = resp.headers.get('content-type') || '';
                  if (ct.includes('application/json')) {
                    const errJson = (await resp.json()) as { error?: string };
                    if (errJson?.error) detail = errJson.error;
                  }
                } catch {
                  // Keep HTTP status fallback
                }
                const err = new Error(detail);
                if (resp.status >= 500 && attempt < MAX_CHUNK_RETRIES) {
                  lastErr = err;
                  await new Promise((r) => window.setTimeout(r, 450 * (attempt + 1)));
                  continue;
                }
                throw err;
              }

              response = resp;
              break;
            } catch (err) {
              if (controller.signal.aborted) return;
              lastErr = err instanceof Error ? err : new Error('Network error during chunk download.');
              if (attempt < MAX_CHUNK_RETRIES) {
                await new Promise((r) => window.setTimeout(r, 450 * (attempt + 1)));
                continue;
              }
              throw lastErr;
            }
          }

          if (!response) {
            throw lastErr || new Error('Download failed after retries.');
          }

          if (response.status === 416) {
            break;
          }

          const acceptRanges = response.headers.get('accept-ranges') || '';
          const contentRange = response.headers.get('content-range') || '';
          const contentLength = Number(response.headers.get('content-length') || '0');

          const rangeMatch = contentRange.match(/\/(\d+)$/);
          if (rangeMatch) {
            total = Number(rangeMatch[1]);
          } else if (contentLength > 0 && total === 0) {
            total = response.status === 206 ? startByte + contentLength : contentLength;
          }

          supportsResume = acceptRanges.includes('bytes') || response.status === 206;

          // Upstream ignored Range header and sent full 200 OK body — stream it once and exit loop
          if (response.status === 200) {
            if (startByte > 0) {
              if (partialFile) {
                const resetWriter = await partialFile.createWritable({ keepExistingData: false });
                await resetWriter.close();
              } else {
                chunks = [];
                chunksRef.current.set(item.id, chunks);
              }
              received = 0;
              receivedRef.current.set(item.id, 0);
            }
            patchItem(item.id, { totalBytes: total, supportsResume: false });
            await streamBody(response);
            updateProgress(true);
            break;
          }

          patchItem(item.id, { totalBytes: total, supportsResume: true });
          try {
            await streamBody(response);
            chunkStreamFailures = 0;
            updateProgress(true);
          } catch (chunkErr) {
            if (controller.signal.aborted) return;
            if (partialFile) {
              const rollbackWriter = await partialFile.createWritable({ keepExistingData: true });
              await rollbackWriter.truncate(chunkStartReceived);
              await rollbackWriter.close();
            } else {
              chunks = chunks.slice(0, chunkStartChunksLen);
              chunksRef.current.set(item.id, chunks);
            }
            received = chunkStartReceived;
            receivedRef.current.set(item.id, received);
            if (chunkStreamFailures < MAX_CHUNK_RETRIES) {
              chunkStreamFailures += 1;
              await new Promise((r) => window.setTimeout(r, 450 * chunkStreamFailures));
              continue;
            }
            throw chunkErr;
          }

          // Completed when we reached known total OR received less than requested chunk size
          const chunkBytes = received - chunkStartReceived;
          if (chunkBytes === 0) {
            break;
          }
          if (total > 0 && received >= total) {
            break;
          }
          if (total === 0 && chunkBytes < endByte - startByte + 1) {
            total = received;
            break;
          }
        }

        // Brief preparing/installing handoff before saving the verified installer file
        patchItem(item.id, {
          status: 'installing',
          receivedBytes: received,
          totalBytes: Math.max(total, received),
          speedBps: 0,
          etaText: 'Preparing installer…',
        });

        await new Promise((resolve) => window.setTimeout(resolve, 420));
        if (controller.signal.aborted) {
          return;
        }

        const blob: Blob = partialFile
          ? await partialFile.getFile()
          : new Blob(chunks as BlobPart[], { type: 'application/octet-stream' });
        const objectUrl = URL.createObjectURL(blob);

        controllersRef.current.delete(item.id);
        chunksRef.current.delete(item.id);
        receivedRef.current.delete(item.id);

        const completedItem: DownloadItem = {
          ...item,
          status: 'completed',
          receivedBytes: received,
          totalBytes: Math.max(total, received),
          speedBps: 0,
          etaText: item.isSourceArchive ? 'Archive ready' : 'Installer ready',
          completedAt: Date.now(),
          objectUrl,
          supportsResume,
        };

        patchItem(item.id, {
          status: 'completed',
          receivedBytes: completedItem.receivedBytes,
          totalBytes: completedItem.totalBytes,
          speedBps: 0,
          etaText: completedItem.etaText,
          completedAt: completedItem.completedAt,
          objectUrl,
        });

        const shouldAutoInstall =
          autoInstallAfterDownload &&
          item.autoInstall === true &&
          !item.isSourceArchive &&
          /\.(exe|msi|msix|appx|msixbundle|appxbundle)$/i.test(item.fileName);
        let autoInstallQueued = false;
        if (shouldAutoInstall && window.ndroidNative) {
          try {
            const prepared = await window.ndroidNative.queueAutoInstall(item.fileName);
            autoInstallQueued = prepared.ok;
          } catch {
            autoInstallQueued = false;
          }
        }
        triggerBrowserSave(objectUrl, item.fileName);
        onNotifyRef.current(
          item.isSourceArchive
            ? `${item.appName} source archive (.zip) downloaded`
            : autoInstallQueued
              ? `${item.appName} downloaded — Windows installer will start automatically`
              : `${item.appName} installer downloaded — run it to complete Windows setup`
        );
      } catch (err) {
        if (partialWriter) {
          try { await partialWriter.close(); } catch { /* Keep the last committed part. */ }
          partialWriter = null;
        }
        if (controller.signal.aborted) return;
        controllersRef.current.delete(item.id);
        const msg = err instanceof Error ? err.message : 'Network error during download.';
        patchItem(item.id, {
          status: 'error',
          speedBps: 0,
          etaText: '—',
          errorMessage: msg,
        });
        onNotifyRef.current(`Download failed: ${item.fileName} — ${msg}`, 'info');
      }
    },
    [autoInstallAfterDownload, patchItem]
  );

  const startDownload = useCallback(
    (input: StartDownloadInput) => {
      const id = `dl-${input.appId}-${Date.now().toString(36)}`;
      const proxyUrl = `/api/github/download?url=${encodeURIComponent(input.url)}&name=${encodeURIComponent(input.fileName)}`;
      const item: DownloadItem = {
        id,
        appId: input.appId,
        appName: input.appName,
        appAccent: input.appAccent,
        fileName: input.fileName,
        version: input.version,
        url: input.url,
        proxyUrl,
        status: 'downloading',
        receivedBytes: 0,
        totalBytes: input.totalBytes,
        speedBps: 0,
        etaText: 'Starting…',
        startedAt: Date.now(),
        supportsResume: true,
        isUpdate: input.isUpdate,
        isSourceArchive: input.isSourceArchive,
        autoInstall: input.autoInstall,
      };

      setDownloads((prev) => [item, ...prev]);
      onNotifyRef.current(`Downloading ${input.fileName}`);
      void runStream(item, 0);
      return id;
    },
    [runStream]
  );

  const installApp = useCallback(
    async (app: StoreApp, isUpdate = false) => {
      const id = `dl-${app.id}-${Date.now().toString(36)}`;
      const placeholder: DownloadItem = {
        id,
        appId: app.id,
        appName: app.name,
        appAccent: app.accentColor,
        fileName: app.installerFileName || `${app.name} Windows installer`,
        version: app.version,
        url: app.installerUrl || app.homepageUrl || app.repoUrl,
        proxyUrl: '',
        status: 'resolving',
        receivedBytes: 0,
        totalBytes: Math.round((app.sizeMB || 0) * 1024 * 1024),
        speedBps: 0,
        etaText: 'Finding installer…',
        startedAt: Date.now(),
        supportsResume: true,
        isUpdate,
        autoInstall: true,
      };

      const resolveController = new AbortController();
      controllersRef.current.set(id, resolveController);

      setDownloads((prev) => [placeholder, ...prev]);
      onNotifyRef.current(`Preparing ${app.name} for install…`, 'info');

      try {
        const resp = await fetch('/api/app/resolve-artifact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            repoUrl: app.repoUrl,
            installerUrl: app.installerUrl,
            installerFileName: app.installerFileName,
            version: app.version,
            name: app.name,
          }),
          signal: resolveController.signal,
        });

        const data = (await resp.json()) as {
          source?: string | null;
          version?: string | null;
          releaseUrl?: string | null;
          asset?: ReleaseAssetInfo | null;
          sourceArchive?: { name: string; url: string; branch: string } | null;
          error?: string;
        };

        if (!resp.ok) {
          throw new Error(data.error || `Could not locate installer (HTTP ${resp.status})`);
        }

        if (!data.asset || !data.asset.browserDownloadUrl) {
          controllersRef.current.delete(id);
          const hasSource = Boolean(data.sourceArchive?.url && data.sourceArchive?.name);
          patchItem(id, {
            status: 'error',
            etaText: '—',
            url: data.releaseUrl || app.homepageUrl || app.repoUrl,
            fallbackDownloadUrl: hasSource ? data.sourceArchive!.url : undefined,
            fallbackFileName: hasSource ? data.sourceArchive!.name : undefined,
            errorMessage: hasSource
              ? 'No Windows .exe/.msi installer published for this repo — download the source code (.zip) or open GitHub.'
              : 'No direct Windows installer found — open official download page.',
          });
          onNotifyRef.current(
            hasSource
              ? `No Windows installer for ${app.name} — use "Download source (.zip)" in Downloads.`
              : `No direct Windows binary found for ${app.name}. Open the official link in Downloads.`,
            'info'
          );
          return id;
        }

        const resolvedAsset = data.asset;
        const resolvedVersion = data.version || app.version;
        const proxyUrl = `/api/github/download?url=${encodeURIComponent(resolvedAsset.browserDownloadUrl)}&name=${encodeURIComponent(resolvedAsset.name)}`;
        const resolvedItem: DownloadItem = {
          ...placeholder,
          fileName: resolvedAsset.name,
          version: resolvedVersion,
          url: resolvedAsset.browserDownloadUrl,
          proxyUrl,
          totalBytes: resolvedAsset.size > 0 ? resolvedAsset.size : placeholder.totalBytes,
          status: 'downloading',
          etaText: 'Connecting…',
        };

        patchItem(id, resolvedItem);
        void runStream(resolvedItem, 0);
        return id;
      } catch (err) {
        if (resolveController.signal.aborted) {
          return id;
        }
        controllersRef.current.delete(id);
        const msg = err instanceof Error ? err.message : 'Unable to resolve installer.';
        patchItem(id, {
          status: 'error',
          speedBps: 0,
          etaText: '—',
          errorMessage: msg,
        });
        onNotifyRef.current(`Install lookup failed for ${app.name}`, 'info');
        return id;
      }
    },
    [patchItem, runStream]
  );

  const pauseDownload = useCallback(
    (id: string) => {
      const ctrl = controllersRef.current.get(id);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(id);
      }
      const received = receivedRef.current.get(id);
      patchItem(id, {
        status: 'paused',
        speedBps: 0,
        etaText: 'Paused',
        ...(typeof received === 'number' ? { receivedBytes: received } : {}),
      });
    },
    [patchItem]
  );

  const resumeDownload = useCallback(
    (id: string) => {
      const target = downloads.find((d) => d.id === id);
      if (!target || !target.proxyUrl) return;
      void (async () => {
        const partial = await getPartialFileHandle(id, false);
        const diskOffset = partial ? (await partial.getFile()).size : 0;
        const hasChunks = chunksRef.current.has(id) && (receivedRef.current.get(id) ?? 0) > 0;
        const offset = diskOffset > 0 ? diskOffset : hasChunks ? receivedRef.current.get(id) ?? 0 : 0;
        void runStream(target, offset);
      })();
    },
    [downloads, runStream]
  );

  const cancelDownload = useCallback(
    (id: string) => {
      const ctrl = controllersRef.current.get(id);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(id);
      }
      chunksRef.current.delete(id);
      receivedRef.current.delete(id);
      void removePartialFile(id);
      patchItem(id, {
        status: 'canceled',
        speedBps: 0,
        etaText: 'Canceled',
      });
    },
    [patchItem]
  );

  const downloadSourceArchive = useCallback(
    (id: string) => {
      const target = downloads.find((d) => d.id === id);
      if (!target || !target.fallbackDownloadUrl || !target.fallbackFileName) return;
      const fileName = target.fallbackFileName;
      const proxyUrl = `/api/github/download?url=${encodeURIComponent(target.fallbackDownloadUrl)}&name=${encodeURIComponent(fileName)}`;
      const updated: DownloadItem = {
        ...target,
        fileName,
        url: target.fallbackDownloadUrl,
        proxyUrl,
        status: 'downloading',
        receivedBytes: 0,
        totalBytes: 0,
        speedBps: 0,
        etaText: 'Connecting…',
        errorMessage: undefined,
        isSourceArchive: true,
        autoInstall: false,
      };
      patchItem(id, updated);
      onNotifyRef.current(`Downloading source archive: ${fileName}`);
      void runStream(updated, 0);
    },
    [downloads, patchItem, runStream]
  );

  const retryDownload = useCallback(
    (id: string) => {
      const target = downloads.find((d) => d.id === id);
      if (!target || !target.proxyUrl) return;
      chunksRef.current.delete(id);
      receivedRef.current.delete(id);
      void removePartialFile(id).then(() => {
        void runStream(target, 0);
      });
    },
    [downloads, runStream]
  );

  const saveAgain = useCallback(
    (id: string) => {
      const target = downloads.find((d) => d.id === id);
      if (!target) return;
      if (target.objectUrl) {
        triggerBrowserSave(target.objectUrl, target.fileName);
        onNotifyRef.current(`Saving ${target.fileName}`);
      } else if (target.proxyUrl) {
        triggerBrowserSave(target.proxyUrl, target.fileName);
        onNotifyRef.current(`Starting save for ${target.fileName}`);
      }
    },
    [downloads]
  );

  const removeDownload = useCallback((id: string) => {
    const ctrl = controllersRef.current.get(id);
    if (ctrl) {
      ctrl.abort();
      controllersRef.current.delete(id);
    }
    chunksRef.current.delete(id);
    receivedRef.current.delete(id);
    void removePartialFile(id);
    setDownloads((prev) => {
      const target = prev.find((d) => d.id === id);
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((d) => d.id !== id);
    });
  }, []);

  const clearCompleted = useCallback(() => {
    setDownloads((prev) => {
      for (const item of prev) {
        if ((item.status === 'completed' || item.status === 'canceled') && item.objectUrl) {
          URL.revokeObjectURL(item.objectUrl);
        }
      }
      return prev.filter(
        (d) =>
          d.status === 'resolving' ||
          d.status === 'downloading' ||
          d.status === 'paused' ||
          d.status === 'installing' ||
          d.status === 'error'
      );
    });
  }, []);

  const pauseAll = useCallback(() => {
    for (const d of downloads) {
      if (d.status === 'downloading') {
        pauseDownload(d.id);
      }
    }
  }, [downloads, pauseDownload]);

  const resumeAll = useCallback(() => {
    for (const d of downloads) {
      if (d.status === 'paused') {
        resumeDownload(d.id);
      }
    }
  }, [downloads, resumeDownload]);

  const activeCount = downloads.filter(
    (d) =>
      d.status === 'resolving' ||
      d.status === 'downloading' ||
      d.status === 'paused' ||
      d.status === 'installing'
  ).length;

  return {
    downloads,
    activeCount,
    startDownload,
    installApp,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    downloadSourceArchive,
    retryDownload,
    saveAgain,
    removeDownload,
    clearCompleted,
    pauseAll,
    resumeAll,
  };
}
