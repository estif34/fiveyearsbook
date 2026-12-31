import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import { EntryCard } from '../../components/EntryCard';
import { yearOf } from '../../lib/date';
import { computeTagFrequency } from '../../lib/stats';
import { fuzzySearchEntries } from '../../lib/search';

export function SearchPage() {
  const { entries } = useJournal();
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedTag, setSelectedTag] = useState<string | null>(searchParams.get('tag') || null);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sort, setSort] = useState<'relevance' | 'newest' | 'oldest'>('relevance');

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

  const topTags = useMemo(() => computeTagFrequency(entries, 8), [entries]);

  const results = useMemo(() => {
    const matched = fuzzySearchEntries(entries, query);
    const filtered = matched.filter(({ entry }) => {
      if (selectedTag && !entry.tags.includes(selectedTag)) return false;
      if (yearFilter !== 'all' && entry.date.slice(0, 4) !== yearFilter) return false;
      return true;
    });
    if (sort === 'newest' || (sort === 'relevance' && !query.trim())) {
      filtered.sort((a, b) => (a.entry.date < b.entry.date ? 1 : -1));
    } else if (sort === 'oldest') {
      filtered.sort((a, b) => (a.entry.date < b.entry.date ? -1 : 1));
    }
    return filtered;
  }, [entries, query, selectedTag, yearFilter, sort]);

  const hasFilters = query.trim().length > 0 || selectedTag !== null || yearFilter !== 'all';

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Search</h1>
          <p className="page-subtitle">Typos are okay — fuzzy search finds close matches automatically.</p>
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
          placeholder="Search entries, prompts, or tags…"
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="select" style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }} value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} aria-label="Filter by year">
            <option value="all">All years ({years.length})</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select className="select" style={{ width: 'auto', padding: '6px 12px', fontSize: 13 }} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort results">
            <option value="relevance">Best match</option>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          {selectedTag && (
            <button type="button" className="filter-chip active" onClick={() => setSelectedTag(null)}>
              #{selectedTag} <X size={12} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: 3 }} />
            </button>
          )}
          {hasFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQuery(''); setSelectedTag(null); setYearFilter('all'); setSearchParams({}, { replace: true }); }}>Reset</button>
          )}
          <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--text-muted)' }}>
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </span>
        </div>

        {topTags.length > 0 && (
          <div className="chip-filter-row">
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
          <h3>{entries.length === 0 ? 'No entries yet' : 'No matches found'}</h3>
          <p>{entries.length === 0 ? 'Write your first entry to search it here.' : 'Try fewer or different words, or reset filters.'}</p>
        </div>
      ) : (
        <div>
          {results.slice(0, 150).map(({ entry, matchedTerms }) => (
            <div key={entry.id} style={{ marginBottom: 12 }}>
              <EntryCard entry={entry} showDate highlightQuery={query} highlightTerms={matchedTerms} />
            </div>
          ))}
          {results.length > 150 && (
            <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', padding: 12 }}>
              Showing 150 of {results.length} matches.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
