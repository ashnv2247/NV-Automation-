"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";

interface MagazinePdfViewerProps {
  pdfUrl: string;
  title: string;
}

function resolveEmbedPdfUrl(url: string): string {
  const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url;
}

function resolveDownloadPdfUrl(url: string): string {
  const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${match[1]}`;
  }
  return url;
}

export function MagazinePdfViewer({ pdfUrl, title }: MagazinePdfViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const embedUrl = resolveEmbedPdfUrl(pdfUrl);
  const downloadUrl = resolveDownloadPdfUrl(pdfUrl);
  const isGoogleDrive = /drive\.google\.com\/file\/d\//.test(pdfUrl);

  return (
    <div
      className={`overflow-hidden rounded-[12px] border border-[var(--hr-border)] bg-card ${
        expanded ? "fixed inset-4 z-50 flex flex-col shadow-2xl" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hr-border)] bg-[var(--hr-warm)] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--hr-ink)]">
          <FileText className="h-4 w-4 text-[var(--hr-forest)]" />
          <span className="truncate max-w-[220px]">{title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(50, z - 15))}
            aria-label="Zoom out"
            className="rounded-[7px] border border-[var(--hr-border)] bg-card p-1.5 text-xs hover:bg-[var(--hr-cream)]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[42px] text-center text-[11px] font-medium tabular-nums">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(200, z + 15))}
            aria-label="Zoom in"
            className="rounded-[7px] border border-[var(--hr-border)] bg-card p-1.5 text-xs hover:bg-[var(--hr-cream)]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Exit full screen" : "Full screen preview"}
            className="rounded-[7px] border border-[var(--hr-border)] bg-card p-1.5 text-xs hover:bg-[var(--hr-cream)]"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] bg-card px-2.5 py-1 text-xs font-medium hover:bg-[var(--hr-cream)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open</span>
          </a>

          <a
            href={downloadUrl}
            download
            className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] bg-card px-2.5 py-1 text-xs font-medium hover:bg-[var(--hr-cream)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </a>
        </div>
      </div>

      <div className={`relative w-full bg-neutral-100 dark:bg-neutral-900 ${expanded ? "flex-1" : "h-[420px]"}`}>
        {!loaded && !failed && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[var(--hr-muted)]">
            Loading PDF preview...
          </div>
        )}
        {failed ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[var(--hr-muted)]">
            <p>Unable to embed this PDF inline due to host restrictions.</p>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-3.5 py-2 font-semibold text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Original PDF</span>
            </a>
          </div>
        ) : (
          <iframe
            title={`${title} PDF`}
            src={isGoogleDrive ? embedUrl : `${embedUrl}#zoom=${zoom}`}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className="h-full w-full border-0"
          />
        )}
      </div>
    </div>
  );
}
