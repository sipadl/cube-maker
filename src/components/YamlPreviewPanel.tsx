import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';

interface YamlPreviewPanelProps {
  yamlText: string;
  errorCount: number;
  warningCount: number;
  onDownload: () => void;
}

export function YamlPreviewPanel({
  yamlText,
  errorCount,
  warningCount,
  onDownload,
}: YamlPreviewPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(yamlText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-2 text-[11px]">
          {errorCount > 0 ? (
            <span className="rounded bg-rose-500/15 px-2 py-0.5 font-medium text-rose-300">
              {errorCount} error{errorCount > 1 ? 's' : ''}
            </span>
          ) : (
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-300">
              Valid
            </span>
          )}
          {warningCount > 0 && (
            <span className="rounded bg-amber-500/15 px-2 py-0.5 font-medium text-amber-300">
              {warningCount} warning{warningCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
          >
            <Download className="h-3.5 w-3.5" />
            manifest.yaml
          </button>
        </div>
      </div>

      <pre className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-[12px] leading-relaxed text-slate-200">
        <code>{yamlText}</code>
      </pre>
    </div>
  );
}
