import { useState, type ReactNode } from 'react';
import { Check, Copy, Download } from 'lucide-react';

interface YamlPreviewPanelProps {
  yamlText: string;
  errorCount: number;
  warningCount: number;
  onDownload: () => void;
}

function renderYamlLine(line: string): ReactNode {
  if (line.trim() === '---') {
    return <span className="font-semibold text-purple-400">---</span>;
  }
  if (line.trimStart().startsWith('#')) {
    return <span className="text-slate-500">{line}</span>;
  }

  const kvMatch = line.match(/^(\s*(?:-\s+)?)([a-zA-Z0-9_.-]+)(:\s*)(.*)$/);
  if (kvMatch) {
    const [, indent, key, colon, val] = kvMatch;
    const isNumOrBool = /^(true|false|\d+)$/.test(val.trim());
    return (
      <>
        <span>{indent}</span>
        <span className="text-sky-700 dark:text-sky-400">{key}</span>
        <span className="text-slate-400 dark:text-slate-500">{colon}</span>
        <span
          className={
            isNumOrBool
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-emerald-700 dark:text-emerald-300'
          }
        >
          {val}
        </span>
      </>
    );
  }

  const listMatch = line.match(/^(\s*-\s+)(.*)$/);
  if (listMatch) {
    const [, bullet, val] = listMatch;
    return (
      <>
        <span className="text-slate-500">{bullet}</span>
        <span className="text-emerald-300">{val}</span>
      </>
    );
  }

  return <span className="text-slate-200">{line}</span>;
}

export function YamlPreviewPanel({
  yamlText,
  errorCount,
  warningCount,
  onDownload,
}: YamlPreviewPanelProps) {
  const [copied, setCopied] = useState(false);
  const lines = yamlText.split('\n');

  const handleCopy = async () => {
    await navigator.clipboard.writeText(yamlText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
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
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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

      <div className="flex-1 overflow-auto bg-slate-50 py-3 font-mono text-[12px] leading-relaxed dark:bg-slate-950">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-slate-200/50 dark:hover:bg-slate-900/60">
                <td className="w-10 select-none pr-3 text-right text-[11px] text-slate-400 dark:text-slate-600">
                  {idx + 1}
                </td>
                <td className="whitespace-pre pr-4">{renderYamlLine(line)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
