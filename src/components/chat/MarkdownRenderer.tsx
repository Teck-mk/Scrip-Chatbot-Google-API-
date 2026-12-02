import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function normalizeLatexDelimiters(markdown: string): string {
  // Split by fenced code blocks and inline code so code snippets aren't modified
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      return seg
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `\n$$\n${inner.trim()}\n$$\n`)
        .replace(/\\\((.*?)\\\)/g, (_m, inner) => `$${inner}$`);
    })
    .join('');
}

function isSafeHref(href?: string): boolean {
  if (!href) return false;
  const trimmed = href.trim().toLowerCase();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#')
  );
}

const CodeBlock: React.FC<{
  className?: string;
  children?: React.ReactNode;
}> = ({ className, children }) => {
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const match = /language-([\w-]+)/.exec(className || '');
  const lang = match ? match[1] : 'code';

  const extractText = (node: React.ReactNode): string => {
    if (typeof node === 'string') return node;
    if (typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (React.isValidElement(node)) {
      const props = node.props as { children?: React.ReactNode };
      return extractText(props.children);
    }
    return '';
  };

  const rawCode = useMemo(() => extractText(children).replace(/\n$/, ''), [children]);
  const lineCount = rawCode.split('\n').length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#090d16]">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-white/[0.06] bg-slate-100/70 dark:bg-white/[0.02]">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-400">
          <span>{lang}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{lineCount} Zeilen</span>
        </div>
        <div className="flex items-center gap-1.5">
          {lineCount > 18 && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {collapsed ? (
                <>
                  <ChevronRight className="w-3.5 h-3.5" />
                  Aufklappen
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Einklappen
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            aria-label="Code kopieren"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#2ea8ff]" />
                Kopiert
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Kopieren
              </>
            )}
          </button>
        </div>
      </div>
      {!collapsed && (
        <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono">
          <code className={className}>{children}</code>
        </pre>
      )}
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const normalized = useMemo(() => normalizeLatexDelimiters(content), [content]);

  return (
    <div className="scrip-prose text-slate-800 dark:text-slate-200 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const isBlock = Boolean(className) || String(children).includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/[0.07] text-[#0284c7] dark:text-[#7dd3fc] text-[0.86em] font-mono"
                {...props}
              >
                {children}
              </code>
            );
          },
          a({ href, children }) {
            if (!isSafeHref(href)) {
              return <span>{children}</span>;
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0284c7] dark:text-[#38bdf8] underline decoration-[#38bdf8]/40 underline-offset-2 hover:decoration-[#38bdf8] transition-colors"
              >
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/[0.08]">
                <table className="m-0">{children}</table>
              </div>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};
