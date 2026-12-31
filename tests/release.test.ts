import { describe, it, expect } from 'vitest';
import { ErrorBoundary } from '../src/components/ErrorBoundary';

describe('ErrorBoundary release safety net', () => {
  it('converts thrown Error and non-Error values into recovery state', () => {
    const s1 = ErrorBoundary.getDerivedStateFromError(new Error('Render exploded'));
    expect(s1).toEqual({ hasError: true, message: 'Render exploded' });
    const s2 = ErrorBoundary.getDerivedStateFromError('plain string failure');
    expect(s2).toEqual({ hasError: true, message: 'plain string failure' });
  });
});
