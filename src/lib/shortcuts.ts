export interface ShortcutItem {
  keys: string[];
  action: string;
  where?: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

/**
 * Single source of truth for keyboard shortcuts — rendered by the in-app `?`
 * dialog, the homepage shortcuts table, and documented in DOCS.
 * Only shortcuts actually implemented in code belong here.
 */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Everywhere in the app',
    items: [
      { keys: ['?'], action: 'Open this shortcuts list' },
      { keys: ['/'], action: 'Open Search and focus the search box' },
      { keys: ['Esc'], action: 'Close a dialog or cancel an open editor' },
      { keys: ['Tab'], action: 'Move between controls (kept inside open dialogs)' },
    ],
  },
  {
    title: 'Writing entries',
    items: [
      { keys: ['Ctrl', 'S'], action: 'Save the entry you are editing', where: 'Entry editor (⌘S on Mac)' },
      { keys: ['Ctrl', 'Enter'], action: 'Save the entry you are editing', where: 'Entry editor (⌘Enter on Mac)' },
      { keys: ['Enter', 'or', ','], action: 'Add a tag', where: 'Tag field in editor' },
    ],
  },
  {
    title: 'Five-Year Log',
    items: [
      { keys: ['T'], action: 'Jump to today’s page', where: 'Five-Year Log' },
      { keys: ['['], action: 'Previous day', where: 'Five-Year Log' },
      { keys: [']'], action: 'Next day', where: 'Five-Year Log' },
    ],
  },
];
