'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Keyboard } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', action: 'Play / Pause Master Deck' },
  { key: 'N / P', action: 'Next / Previous Track' },
  { key: '← / →', action: 'Seek Backward / Forward 10s' },
  { key: 'L', action: 'Toggle Synced Lyrics Preview Drawer' },
  { key: 'W', action: 'Toggle Floating Mini-Player Widget' },
  { key: 'E', action: 'Toggle 5-Band DSP EQ & Sleep Timer' },
  { key: 'M', action: 'Mute / Unmute Master Output' },
  { key: '/', action: 'Focus Vault Search Bar' },
  { key: '?', action: 'Show / Hide Keyboard Shortcuts' },
];

export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 z-50"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div className="pointer-events-auto w-full max-w-md border border-[#2a2a2a] bg-[#080808] text-[#eeede6] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#222222] pb-3">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#ff7a49]">
                  <Keyboard className="w-4 h-4" />
                  <span>KOVA Hardware Hotkeys</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close keyboard shortcuts"
                  className="w-7 h-7 flex items-center justify-center border border-[#262626] text-[#8a8880] hover:text-[#eeede6] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#1c1c1c]">
                {SHORTCUTS.map((s) => (
                  <div key={s.key} className="py-2 flex items-center justify-between gap-4 text-xs">
                    <span className="text-[#c9c7bf]">{s.action}</span>
                    <kbd className="px-2 py-0.5 border border-[#303030] bg-[#121212] font-mono text-[10px] text-[#ff7a49]">
                      {s.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
