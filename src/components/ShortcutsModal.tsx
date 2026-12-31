import React from 'react';
import { SHORTCUT_GROUPS } from '../lib/shortcuts';
import { Modal } from './Modal';

export function ShortcutsList() {
  return (
    <div className="shortcuts-groups">
      {SHORTCUT_GROUPS.map((group) => (
        <div key={group.title} className="shortcut-group">
          <h3 className="shortcut-group-title">{group.title}</h3>
          <div className="shortcut-list">
            {group.items.map((item) => (
              <div key={item.action + item.keys.join('')} className="shortcut-row">
                <span className="shortcut-action">
                  {item.action}
                  {item.where && <span className="shortcut-where">{item.where}</span>}
                </span>
                <span className="shortcut-keys">
                  {item.keys.map((k, idx) =>
                    k === 'or' ? (
                      <span key={idx} className="kbd-sep">or</span>
                    ) : (
                      <kbd key={idx} className="kbd">{k}</kbd>
                    ),
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0', gridColumn: '1 / -1' }}>
        On a Mac, use <kbd className="kbd">⌘</kbd> Command instead of <kbd className="kbd">Ctrl</kbd>. During the guided tour, use <kbd className="kbd">←</kbd> and <kbd className="kbd">→</kbd> to move between steps.
      </p>
    </div>
  );
}

export function ShortcutsModal({ open, onClose, onStartTour }: { open: boolean; onClose: () => void; onStartTour?: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      footer={
        <>
          {onStartTour && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onClose();
                onStartTour();
              }}
            >
              Take the guided tour
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </>
      }
    >
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 18, marginTop: 0 }}>
        Shortcuts are optional — everything in Fiveyearsbook also works with a mouse or touch.
      </p>
      <ShortcutsList />
    </Modal>
  );
}
