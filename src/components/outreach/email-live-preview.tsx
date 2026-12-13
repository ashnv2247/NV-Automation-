"use client";

import { useState } from "react";
import { Eye, EyeOff, FileText, Monitor, Smartphone } from "lucide-react";

interface EmailLivePreviewProps {
  subject?: string;
  previewText?: string;
  htmlContent?: string;
  plainTextContent?: string;
  defaultOpen?: boolean;
  title?: string;
}

export function EmailLivePreview({
  subject = "",
  previewText = "",
  htmlContent = "",
  plainTextContent = "",
  defaultOpen = true,
  title = "Live Email Preview"
}: EmailLivePreviewProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [mode, setMode] = useState<"html" | "text">("html");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
          >
            {open ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{open ? "Hide" : "Show"}</span>
          </button>
        </div>

        {open && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setMode("html")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  mode === "html" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>HTML</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("text")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  mode === "text" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="h-3 w-3" />
                <span>Plain Text</span>
              </button>
            </div>

            <div className="inline-flex rounded-xl border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                title="Desktop preview"
                aria-label="Desktop preview"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  viewport === "desktop" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                title="Mobile preview"
                aria-label="Mobile preview"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  viewport === "mobile" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Mobile</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="space-y-3 p-4">
          <div className="rounded-xl border bg-muted/20 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-semibold text-muted-foreground">Subject:</span>
              <span className="font-medium text-foreground">{subject || "No subject"}</span>
            </div>
            {previewText && (
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-muted-foreground">Preheader:</span>
                <span className="text-muted-foreground">{previewText}</span>
              </div>
            )}
          </div>

          <div className="flex justify-center rounded-xl border bg-muted/15 p-3">
            {mode === "html" ? (
              <iframe
                title="Live email HTML preview"
                sandbox=""
                referrerPolicy="no-referrer"
                className={`h-80 rounded-xl border bg-white transition-all ${
                  viewport === "mobile" ? "w-[375px] max-w-full" : "w-full"
                }`}
                srcDoc={`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><body style="margin:16px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;line-height:1.5;">${htmlContent || "<p style='color:#64748b'>No HTML content yet.</p>"}</body>`}
              />
            ) : (
              <pre
                className={`h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border bg-background p-4 font-mono text-xs leading-relaxed text-foreground transition-all ${
                  viewport === "mobile" ? "w-[375px] max-w-full" : "w-full"
                }`}
              >
                {plainTextContent || "No plain text content yet."}
              </pre>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Sandboxed preview — scripts, forms, frames, and remote images are blocked for safety.
          </p>
        </div>
      )}
    </section>
  );
}
