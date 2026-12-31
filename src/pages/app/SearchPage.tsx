import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import { EntryCard } from '../../components/EntryCard';
import { yearOf } from '../../lib/date';
import { computeTagFrequency } from '../../lib/stats';

export function SearchPage() {
  const { entries } = useJournal();
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);

  const initialTag = searchParams.get('tag') || '';
  const initialQuery = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [selectedTag, setSelectedTag] = useState<string | null>(initialTag || null);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');

  useEffect(() => {
    const tag = searchParams.get('tag');
    const q = searchParams.get('q');
    if (tag !== null) setSelectedTag(tag || null);
    if (q !== null) setQuery(q);
    if (searchParams.get('focus') === '1' || window.innerWidth > 768) {
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Debounced sync of query to URL (nice shareable links, without spamming history).
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (query.trim()) next.set('q', query.trim());
        else next.delete('q');
        next.delete('focus');
        return next;
      }, { replace: true });
    }, 250);
    return () => clearTimeout(t);
  }, [query, setSearchParams]);

  const years = useMemo(() => {
    const s = new Set<number>();
    for (const e of entries) if (e.content.trim()) s.add(yearOf(e.date));
    return Array.from(s).sort((a, b) => b - a);
  }, [entries]);

  const topTags = useMemo(() => computeTagFrequency(entries, 10), [entries]);

  const results = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = entries.filter((e) => {
      if (!e.content.trim()) return false;
      if (selectedTag && !e.tags.includes(selectedTag)) return false;
      if (yearFilter !== 'all' && e.date.slice(0, 4) !== yearFilter) return false;
      if (tokens.length) {
        const haystack = `${e.content}\n${e.promptText || ''}\n${e.tags.join(' ')}`.toLowerCase();
        if (!tokens.every((t) => haystack.includes(t))) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      const cmp = a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      return sort === 'newest' ? -cmp : cmp;
    });
  }, [entries, query, selectedTag, yearFilter, sort]);

  const clearFilters = () => {
    setQuery('');
    setSelectedTag(null);
    setYearFilter('all');
    setSearchParams({}, { replace: true });
  };

  const hasFilters = query.trim().length > 0 || selectedTag !== null || yearFilter !== 'all';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Search your five years</h1>
          <p className="page-subtitle">Find a phrase, a person, a feeling, or a tag across every year you’ve written. Nothing leaves your device.</p>
        </div>
      </div>

      <div className="search-bar-wrap">
        <SearchIcon size={19} className="search-bar-icon" />
        <input
          ref={inputRef}
          type="search"
          className="input search-bar-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try “river”, “mom and I”, or multiple words together…"
          aria-label="Search journal entries"
        />
        {query ? (
          <button type="button" className="icon-btn" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }} onClick={() => setQuery('')} aria-label="Clear search">
            <X size={16} />
          </button>
        ) : (
          <span className="search-shortcut-hint">/</span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 22 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="select" style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }} value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} aria-label="Filter by year">
            <option value="all">All years ({years.length})</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select className="select" style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }} value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')} aria-label="Sort results">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          {selectedTag && (
            <button type="button" className="filter-chip active" onClick={() => setSelectedTag(null)}>
              #{selectedTag} <X size={12} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: 3 }} />
            </button>
          )}
          {hasFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Reset filters</button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--text-muted)' }}>
            {results.length} {results.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {topTags.length > 0 && (
          <div className="chip-filter-row">
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tags:</span>
            {topTags.map(([tag]) => (
              <button
                key={tag}
                type="button"
                className={`filter-chip ${selectedTag === tag ? 'active' : ''}`}
                style={{ padding: '3px 10px', fontSize: 12 }}
                onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {results.length === 0 ? (
        <div className="card empty-state">
          <h3>{entries.length === 0 ? 'Your journal is still empty' : 'Nothing matched'}</h3>
          <p>{entries.length === 0 ? 'Write your first entry on the Five-Year Log, and it will be instantly searchable here.' : 'Try fewer words, another year, or clear your filters.'}</p>
        </div>
      ) : (
        <div>
          {results.slice(0, 150).map((entry) => (
            <SearchResultItem key={entry.id} entry={entry} query={query} />
          ))}
          {results.length > 150 && (
            <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', padding: 16 }}>
              Showing the first 150 of {results.length} matches — narrow your search to see more specific results.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import type { JournalEntry } from '../../lib/types';

function SearchResultItem({ entry, query }: { entry: JournalEntry; query: string }) {
  return (
    <div className="search-result-card" style={{ padding: 0, background: 'transparent', border: 'none' }}>
      <EntryCard entry={entry} showDate highlightQuery={query} />
    </div>
  );
}
