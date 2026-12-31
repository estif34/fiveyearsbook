import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AlertCircle, Check, Copy, ExternalLink, FileText, Info, Lightbulb, Menu, Search, X } from 'lucide-react';
import { LogoWordmark, ThemeToggle } from '../components/Logo';
import { AppLink, SmartLink } from '../components/AppLink';
import { appTarget, GITHUB_URL } from '../lib/urls';

// Import canonical Markdown documentation directly from /docs at build time.
// Single source of truth: GitHub /docs/*.md and the /docs website never diverge.
const rawDocs = import.meta.glob('../../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

interface DocEntry {
  slug: string;
  filename: string;
  title: string;
  body: string;
}

function buildDocList(): DocEntry[] {
  return Object.entries(rawDocs)
    .map(([path, body]) => {
      const filename = path.split('/').pop() || path;
      const slug = filename.replace(/\.md$/, '');
      const headingMatch = body.match(/^#\s+(.+)$/m);
      const title = headingMatch ? headingMatch[1].replace(/[*_`]/g, '').trim() : slug;
      return { slug, filename, title, body };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

const DOCS = buildDocList();

export function DocsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [filter, setFilter] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeDoc = useMemo(() => DOCS.find((d) => d.slug === slug) || null, [slug]);

  useEffect(() => {
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
    if (activeDoc) {
      document.title = `${activeDoc.title} — Fiveyearsbook Docs`;
    } else {
      document.title = 'Documentation — Fiveyearsbook';
    }
  }, [activeDoc, slug]);

  if (!slug && DOCS.length > 0) {
    return <Navigate to={`/docs/${DOCS[0].slug}`} replace />;
  }

  const filteredDocs = DOCS.filter((d) => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    return d.title.toLowerCase().includes(q) || d.body.toLowerCase().includes(q);
  });

  const activeIndex = activeDoc ? DOCS.findIndex((d) => d.slug === activeDoc.slug) : -1;
  const prevDoc = activeIndex > 0 ? DOCS[activeIndex - 1] : null;
  const nextDoc = activeIndex >= 0 && activeIndex < DOCS.length - 1 ? DOCS[activeIndex + 1] : null;

  return (
    <div className="docs-shell">
      <header className="docs-topbar">
        <div className="docs-topbar-left">
          <button type="button" className="icon-btn docs-mobile-menu-btn" onClick={() => setMobileNavOpen((o) => !o)} aria-label="Toggle documentation menu">
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link to="/" aria-label="Back to Fiveyearsbook homepage">
            <LogoWordmark />
          </Link>
          <span className="docs-badge">DOCS</span>
        </div>
        <div className="docs-topbar-right">
          <a href={`${GITHUB_URL}/tree/main/docs`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" title="View Markdown source on GitHub">
            <span>Edit on GitHub</span>
            <ExternalLink size={13} />
          </a>
          <AppLink to="" className="btn btn-primary btn-sm">
            <span>Open app</span>
          </AppLink>
          <ThemeToggle />
        </div>
      </header>

      <div className="docs-layout">
        <aside className={`docs-sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Documentation navigation">
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
            <input
              className="input docs-filter-input"
              style={{ paddingLeft: 32 }}
              placeholder="Filter docs…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter documentation pages"
            />
          </div>
          <nav className="docs-nav-list">
            {filteredDocs.map((doc) => (
              <Link
                key={doc.slug}
                to={`/docs/${doc.slug}`}
                className={`docs-nav-link ${activeDoc?.slug === doc.slug ? 'active' : ''}`}
              >
                <span className="docs-nav-num">{doc.slug.split('-')[0]}</span>
                <span>{doc.title.replace(/^Documentation:\s*/i, '')}</span>
              </Link>
            ))}
            {filteredDocs.length === 0 && (
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '8px 10px' }}>No pages match “{filter}”.</p>
            )}
          </nav>
          <div className="docs-sidebar-foot">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: 'var(--text-secondary)', fontWeight: 500 }}>
              <FileText size={13} /> Source of truth
            </div>
            These pages are rendered straight from <code>docs/*.md</code> in the open-source repository — the exact files on GitHub.
          </div>
        </aside>

        <main className="docs-main">
          {activeDoc ? (
            <>
              <div className="docs-breadcrumb">
                <Link to="/docs">DOCS</Link>
                <span>/</span>
                <span>{activeDoc.slug}</span>
                <a
                  href={`${GITHUB_URL}/blob/main/docs/${activeDoc.filename}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  View source <ExternalLink size={11} />
                </a>
              </div>
              <article className="docs-article doc-prose">
                <MarkdownRenderer body={activeDoc.body} />
              </article>
              <div className="docs-pager" style={{ maxWidth: 800 }}>
                {prevDoc ? (
                  <Link to={`/docs/${prevDoc.slug}`} className="docs-pager-link">
                    <span>← Previous</span>
                    <strong>{prevDoc.title}</strong>
                  </Link>
                ) : <div />}
                {nextDoc ? (
                  <Link to={`/docs/${nextDoc.slug}`} className="docs-pager-link next">
                    <span>Next →</span>
                    <strong>{nextDoc.title}</strong>
                  </Link>
                ) : (
                  <SmartLink target={appTarget()} className="docs-pager-link next">
                    <span>Ready to write?</span>
                    <strong>Open your Five-Year Log →</strong>
                  </SmartLink>
                )}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <h3>Page not found</h3>
              <p>That documentation page doesn’t exist. Pick a chapter from the sidebar.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function extractText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function PreBlock({ children }: { children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const code = extractText(children).replace(/\n$/, '');
  return (
    <div className="doc-pre-wrap">
      <button
        type="button"
        className="doc-copy-btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {
            // ignore clipboard failures
          }
        }}
      >
        {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? 'Copied' : 'Copy'}
      </button>
      <pre>{children}</pre>
    </div>
  );
}

function MarkdownRenderer({ body }: { body: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        pre({ children }) {
          return <PreBlock>{children}</PreBlock>;
        },
        code({ className, children, ...props }) {
          const isInline = !className;
          return (
            <code className={isInline ? 'doc-code-inline' : className} {...props}>
              {children}
            </code>
          );
        },
        a({ href = '', children }) {
          // Markdown links use relative ./XX-slug.md paths so they work on GitHub.
          // Translate them to /docs/XX-slug SPA links in the web DOCS viewer.
          const mdLinkMatch = href.match(/^(?:\.\/)?(\d{2}-[a-z0-9-]+)\.md(?:#.*)?$/i);
          if (mdLinkMatch) {
            return <Link to={`/docs/${mdLinkMatch[1]}`}>{children}</Link>;
          }
          if (href.startsWith('#')) {
            return <a href={href}>{children}</a>;
          }
          const external = /^https?:\/\//i.test(href);
          return (
            <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
              {children}
            </a>
          );
        },
        table({ children }) {
          return (
            <div className="doc-table-wrap">
              <table>{children}</table>
            </div>
          );
        },
        blockquote({ children }) {
          // Parse GitHub-style alerts: > [!NOTE], > [!WARNING], etc.
          const text = extractText(children).trim();
          const alertMatch = text.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i);
          if (alertMatch) {
            const kind = alertMatch[1].toLowerCase();
            const label = kind.charAt(0).toUpperCase() + kind.slice(1);
            return (
              <blockquote className={`doc-callout ${kind}`}>
                <div className="doc-callout-label">
                  {kind === 'warning' || kind === 'caution' ? <AlertCircle size={15} /> : kind === 'tip' ? <Lightbulb size={15} /> : <Info size={15} />}
                  {label}
                </div>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p({ children: pChildren }) {
                      const t = extractText(pChildren).trim();
                      if (t.startsWith(alertMatch[0])) {
                        // Strip leading [!TYPE] token from paragraph children
                        const cleaned = String(pChildren)
                          .replace(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, '')
                          .trim();
                        return cleaned ? <p>{cleaned}</p> : null;
                      }
                      return <p>{pChildren}</p>;
                    },
                  }}
                >
                  {text}
                </ReactMarkdown>
              </blockquote>
            );
          }
          return <blockquote>{children}</blockquote>;
        },
      }}
    >
      {body}
    </ReactMarkdown>
  );
}
