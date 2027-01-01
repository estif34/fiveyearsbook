import React, { useEffect, useRef, useState } from 'react';
import { Hash, Save, Tag, X } from 'lucide-react';
import type { JournalEntry } from '../lib/types';
import { useJournal } from '../context/JournalContext';
import { useToast } from '../context/ToastContext';
import { countWords } from '../lib/stats';
import { normalizeTags } from '../lib/db';
import { formatFullDate } from '../lib/date';

export const MOODS: { value: number; label: string; color: string }[] = [
  { value: 1, label: 'Heavy', color: '#7d8794' },
  { value: 2, label: 'Low', color: '#7b94a8' },
  { value: 3, label: 'Okay', color: '#c2a265' },
  { value: 4, label: 'Good', color: '#6f9e79' },
  { value: 5, label: 'Bright', color: '#c95c33' },
];

interface EntryEditorProps {
  date: string;
  entry?: JournalEntry | null;
  initialPromptText?: string | null;
  promptNonce?: number;
  draftScope?: string;
  hideDateLine?: boolean;
  compact?: boolean;
  autoFocus?: boolean;
  onSaved?: (entry: JournalEntry | null) => void;
  onCancel?: () => void;
}

function draftKey(date: string, entryId?: string, scope?: string) {
  return `fyb.draft.${entryId || 'new-' + date}${scope ? ':' + scope : ''}`;
}

interface StoredDraft {
  content: string;
  tags?: string[];
  mood?: number;
  promptText?: string;
}

function readStoredDraft(date: string, scope?: string): StoredDraft | null {
  try {
    const saved = localStorage.getItem(draftKey(date, undefined, scope));
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Partial<StoredDraft>;
    if (parsed && typeof parsed.content === 'string' && parsed.content) {
      return parsed as StoredDraft;
    }
  } catch {
    // ignore storage/JSON errors
  }
  return null;
}

export function EntryEditor({
  date,
  entry,
  initialPromptText,
  promptNonce,
  draftScope,
  hideDateLine = false,
  compact = false,
  autoFocus = true,
  onSaved,
  onCancel,
}: EntryEditorProps) {
  const { saveEntry, settings, isDemo } = useJournal();
  const { toast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Hydrate any unsaved draft synchronously on first render so the textarea never flashes empty
  // or races passive-effect restoration (and persist never sees transient empty initial state).
  const effectiveDraftScope = isDemo ? (draftScope ? `demo-${draftScope}` : 'demo') : draftScope;
  const [initialDraft] = useState<StoredDraft | null>(() => (!entry ? readStoredDraft(date, effectiveDraftScope) : null));
  const [content, setContent] = useState(entry?.content ?? initialDraft?.content ?? '');
  const [mood, setMood] = useState<number | null>(entry?.mood ?? initialDraft?.mood ?? null);
  const [tags, setTags] = useState<string[]>(entry?.tags ?? (Array.isArray(initialDraft?.tags) ? initialDraft.tags : []));
  const [tagDraft, setTagDraft] = useState('');
  const [promptText, setPromptText] = useState<string | null>(entry?.promptText ?? initialDraft?.promptText ?? initialPromptText ?? null);
  const [hasDraft, setHasDraft] = useState(Boolean(initialDraft));
  const firstDraftRenderRef = useRef(true);

  // Update attached prompt if parent changes initialPromptText after editor is already mounted
  // (e.g. clicking "Answer question" while today's editor is already open).
  useEffect(() => {
    if (!entry && initialPromptText) {
      setPromptText(initialPromptText);
    }
  }, [initialPromptText, promptNonce, entry]);

  // Handle rare case where date/entry changes on the same mounted instance after initial mount.
  useEffect(() => {
    if (firstDraftRenderRef.current) {
      firstDraftRenderRef.current = false;
      return;
    }
    if (entry) return;
    const d = readStoredDraft(date, effectiveDraftScope);
    if (d) {
      setContent(d.content);
      if (Array.isArray(d.tags)) setTags(d.tags);
      if (d.mood) setMood(d.mood);
      if (d.promptText) setPromptText(d.promptText);
      setHasDraft(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, entry?.id, effectiveDraftScope]);

  // Persist draft locally on keystrokes for new entries (and modified existing ones).
  useEffect(() => {
    const baseContent = entry?.content ?? '';
    if (!content && mood === null && tags.length === 0) {
      try { localStorage.removeItem(draftKey(date, entry?.id, effectiveDraftScope)); } catch { /* ignore */ }
      return;
    }
    if (content === baseContent && !hasDraft && !entry) {
      // Only persist non-empty new text.
    }
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey(date, entry?.id, effectiveDraftScope),
          JSON.stringify({ content, mood, tags, promptText }),
        );
      } catch {
        // ignore
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [content, mood, tags, promptText, date, entry?.id, entry?.content, hasDraft, effectiveDraftScope]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, compact ? 72 : settings.entryStyle === 'compact' ? 68 : 120)}px`;
  }, [content, compact, settings.entryStyle]);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      const el = textareaRef.current;
      el.focus({ preventScroll: true });
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  const addTagFromDraft = () => {
    const parts = tagDraft.split(/[,#\s]+/).filter(Boolean);
    if (!parts.length) return;
    setTags((prev) => normalizeTags([...prev, ...parts]));
    setTagDraft('');
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(draftKey(date, entry?.id, effectiveDraftScope));
    } catch {
      // ignore
    }
  };

  const handleSave = () => {
    try {
      const saved = saveEntry({
        id: entry?.id,
        date,
        content,
        mood,
        tags,
        promptId: promptText ? entry?.promptId || 'custom' : null,
        promptText,
      });
      clearDraft();
      setHasDraft(false);
      if (saved) toast('Saved to your journal.', 'success');
      else toast('Entry removed because it was empty.', 'info');
      onSaved?.(saved);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save entry', 'error');
    }
  };

  const handleCancel = () => {
    if (!entry && !content.trim()) clearDraft();
    onCancel?.();
  };

  const isDirty = entry
    ? content !== entry.content || mood !== entry.mood || JSON.stringify(tags) !== JSON.stringify(entry.tags) || promptText !== entry.promptText
    : content.trim().length > 0 || mood !== null || tags.length > 0;

  return (
    <div className={`entry-editor ${compact ? 'compact' : ''}`}>
      {date && !entry && !hideDateLine && (
        <div className="editor-date-line">{formatFullDate(date)}</div>
      )}
      {promptText && (
        <div className="editor-prompt-chip">
          <span>“{promptText}”</span>
          <button type="button" onClick={() => setPromptText(null)} aria-label="Detach question" title="Detach question">
            <X size={12} />
          </button>
        </div>
      )}
      <textarea
        ref={textareaRef}
        className="entry-textarea"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={settings.entryStyle === 'compact' ? 'One honest line is plenty…' : 'What happened today? One line is plenty — or write as much as you like…'}
        aria-label={`Journal entry for ${date}`}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'Enter')) {
            e.preventDefault();
            if (isDirty || !entry) handleSave();
          } else if (e.key === 'Escape' && onCancel) {
            e.preventDefault();
            handleCancel();
          }
        }}
      />
      <div className="editor-toolbar">
        <div className="editor-moods" role="group" aria-label="Mood (optional)">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              className={`mood-dot ${mood === m.value ? 'selected' : ''}`}
              style={{ ['--mood-color' as string]: m.color }}
              onClick={() => setMood(mood === m.value ? null : m.value)}
              title={`${m.label} (optional)`}
              aria-label={`Mood: ${m.label}`}
              aria-pressed={mood === m.value}
            >
              <span />
            </button>
          ))}
          <span className="mood-caption">{mood ? MOODS.find((m) => m.value === mood)?.label : 'Mood'}</span>
        </div>
        <div className="editor-tags-inline">
          <Tag size={13} className="muted-icon" />
          <input
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTagFromDraft();
              } else if (e.key === 'Backspace' && !tagDraft && tags.length) {
                setTags((prev) => prev.slice(0, -1));
              }
            }}
            onBlur={() => { if (tagDraft.trim()) addTagFromDraft(); }}
            placeholder="Add tag + Enter"
            aria-label="Add tag"
            className="tag-inline-input"
          />
        </div>
      </div>
      {tags.length > 0 && (
        <div className="editor-tag-chips">
          {tags.map((t) => (
            <button key={t} type="button" className="badge-tag editor-tag-chip" onClick={() => setTags(tags.filter((x) => x !== t))} title="Remove tag">
              #{t} <X size={10} />
            </button>
          ))}
        </div>
      )}
      <div className="editor-footer">
        <span className="editor-meta-left">
          {countWords(content)} {countWords(content) === 1 ? 'word' : 'words'}
          {hasDraft && !isDirty ? ' · draft restored' : isDirty && !entry ? ' · draft kept locally' : ''}
        </span>
        <div className="editor-actions">
          {onCancel && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCancel}>
              Cancel
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={!isDirty && Boolean(entry)}>
            <Save size={13} />
            {entry ? 'Save changes' : 'Save entry'}
            <kbd className="kbd-hint">⌘/Ctrl S</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}

export function TagIcon({ size = 13 }: { size?: number }) {
  return <Hash size={size} />;
}
