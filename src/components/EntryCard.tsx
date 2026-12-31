import React, { useState } from 'react';
import { ArrowUpRight, Hourglass, Pencil, Trash2 } from 'lucide-react';
import type { JournalEntry } from '../lib/types';
import { useJournal } from '../context/JournalContext';
import { countWords } from '../lib/stats';
import { formatFullDate, todayKey } from '../lib/date';
import { EntryEditor, MOODS } from './EntryEditor';
import { Modal } from './Modal';
import { AppLink } from './AppLink';

interface EntryCardProps {
  entry: JournalEntry;
  showDate?: boolean;
  compact?: boolean;
  highlightQuery?: string;
  /** Precomputed matched words from fuzzy search (highlights the real words in the entry). */
  highlightTerms?: string[];
}

import { escapeRegExp } from '../lib/hooks';

function highlightText(text: string, query?: string, explicitTerms?: string[]): React.ReactNode {
  const source = explicitTerms && explicitTerms.length ? explicitTerms.join(' ') : query;
  if (!source || !source.trim()) return text;
  const tokens = source.trim().split(/\s+/).filter(Boolean).map(escapeRegExp).sort((a, b) => b.length - a.length);
  if (!tokens.length) return text;
  const re = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
}

export function EntryCard({ entry, showDate = false, compact = false, highlightQuery, highlightTerms }: EntryCardProps) {
  const { deleteEntry } = useJournal();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const mood = entry.mood ? MOODS.find((m) => m.value === entry.mood) : null;
  const isFuture = entry.date > todayKey();
  const words = countWords(entry.content);

  if (editing) {
    return (
      <EntryEditor
        date={entry.date}
        entry={entry}
        compact={compact}
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <article className={`entry-card ${compact ? 'compact' : ''} ${isFuture ? 'future-entry' : ''}`}>
      {entry.promptText && <div className="entry-prompt">“{entry.promptText}”</div>}
      {showDate && (
        <div className="entry-card-date-row">
          <span>{formatFullDate(entry.date)}</span>
          {isFuture && (
            <span className="pill pill-accent pill-mono">
              <Hourglass size={11} /> Future note
            </span>
          )}
        </div>
      )}
      <div className="entry-body">{highlightText(entry.content, highlightQuery, highlightTerms)}</div>
      {(mood || entry.tags.length > 0 || showDate) && (
        <div className="entry-meta-row">
          <div className="entry-meta-tags">
            {mood && (
              <span className="mood-label">
                <span className="mood-dot-mini" style={{ background: mood.color }} />
                {mood.label}
              </span>
            )}
            {entry.tags.map((t) => (
              <AppLink key={t} to={`/search?tag=${encodeURIComponent(t)}`} className="badge-tag">
                #{t}
              </AppLink>
            ))}
          </div>
          <span className="entry-wordcount">{words}w</span>
        </div>
      )}
      <div className="entry-actions">
        {showDate && (
          <AppLink to={`?date=${entry.date}`} className="entry-action-btn" title="Open on Five-Year Log">
            <ArrowUpRight size={14} /> Open
          </AppLink>
        )}
        <button type="button" className="entry-action-btn" onClick={() => setEditing(true)} aria-label="Edit entry">
          <Pencil size={13} /> <span className="action-text">Edit</span>
        </button>
        <button type="button" className="entry-action-btn danger" onClick={() => setConfirmDelete(true)} aria-label="Delete entry">
          <Trash2 size={13} />
        </button>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this memory?"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                deleteEntry(entry.id);
                setConfirmDelete(false);
              }}
            >
              Delete entry
            </button>
          </>
        }
      >
        <p style={{ color: 'var(--text-secondary)', marginBottom: 12 }}>
          This will permanently remove this entry from {formatFullDate(entry.date)}.
        </p>
        <blockquote style={{ fontFamily: 'var(--font-serif)', margin: '0 0 12px', padding: '10px 14px', background: 'var(--bg-subtle)', borderRadius: 8, fontStyle: 'italic' }}>
          “{entry.content.slice(0, 220)}{entry.content.length > 220 ? '…' : ''}”
        </blockquote>
        <p className="field-hint">Tip: a snapshot in Settings can still recover recently deleted entries if you took one beforehand.</p>
      </Modal>
    </article>
  );
}


