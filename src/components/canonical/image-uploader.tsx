"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Link2, Trash2, Upload } from "lucide-react";
import { CanonicalContentType } from "@/modules/canonical/workflow";

interface ImageUploaderProps {
  type: CanonicalContentType;
  recordId: string;
  imagePath: string | null;
  storedImageUrl: string | null | undefined;
  externalImageUrl: string | null;
  onUpdated: (updatedRecord: { image_path: string | null; stored_image_url?: string | null }) => void;
}

export function ImageUploader({
  type,
  recordId,
  imagePath,
  storedImageUrl,
  externalImageUrl,
  onUpdated
}: ImageUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [urlInput, setUrlInput] = useState(externalImageUrl ?? "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(externalImageUrl ?? "");
    setError(null);
  }, [recordId, externalImageUrl]);

  async function handleUrlUpload() {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError("Please enter an image URL.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const res = await fetch("/api/ops/canonical/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id: recordId, image_url: trimmed })
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Image URL upload failed.");
        return;
      }
      onUpdated(json.data);
    } catch {
      setError("Network error while fetching image URL.");
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("type", type);
      formData.append("id", recordId);
      formData.append("file", file);

      const res = await fetch("/api/ops/canonical/upload", {
        method: "POST",
        body: formData
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Image upload failed.");
        return;
      }
      onUpdated(json.data);
    } catch {
      setError("Network error during upload.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleRemove() {
    setError(null);
    setUploading(true);
    try {
      const res = await fetch("/api/ops/canonical", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_image", type, id: recordId })
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error?.message || "Failed to remove image.");
        return;
      }
      onUpdated(json.data);
    } finally {
      setUploading(false);
    }
  }

  const previewUrl = storedImageUrl || externalImageUrl;

  return (
    <div className="rounded-lg border bg-muted/25 p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">Permanent Image (Cloudinary)</span>
        {imagePath ? (
          <span className="text-emerald-700 dark:text-emerald-400 font-mono truncate max-w-[200px]" title={imagePath}>
            Stored: {imagePath.split("/").pop()}
          </span>
        ) : (
          <span className="text-muted-foreground">No stored file</span>
        )}
      </div>

      {previewUrl ? (
        <div className="relative w-full h-40 rounded-md overflow-hidden bg-background flex items-center justify-center">
          <img
            src={previewUrl}
            alt="Record preview"
            className="max-h-full max-w-full object-contain rounded outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
          />
        </div>
      ) : (
        <div className="w-full h-24 rounded-md border border-dashed bg-background/50 flex flex-col items-center justify-center text-muted-foreground gap-1.5">
          <ImageIcon className="h-5 w-5 opacity-70" aria-hidden="true" />
          <span>No image uploaded yet</span>
        </div>
      )}

      {error && <p className="text-rose-600 dark:text-rose-400 font-medium">{error}</p>}

      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 font-medium text-foreground cursor-pointer hover:bg-muted transition-colors shadow-sm">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? "Uploading..." : imagePath ? "Replace Image" : "Upload Image"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={uploading}
              className="sr-only"
              data-testid="canonical-image-input"
            />
          </label>
          {imagePath && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Link2 className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" aria-hidden="true" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleUrlUpload();
                }
              }}
              placeholder="Or paste image URL (https://...)"
              disabled={uploading}
              aria-label="Image URL to upload"
              className="w-full rounded-md border bg-background pl-8 pr-2.5 py-1.5 text-base sm:text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleUrlUpload}
            disabled={uploading || !urlInput.trim()}
            className="shrink-0 rounded-md border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-muted disabled:opacity-50 transition-colors shadow-sm"
          >
            {uploading ? "Fetching..." : "Upload URL"}
          </button>
        </div>
      </div>
    </div>
  );
}
