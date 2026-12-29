import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Download,
  FileText,
  FlaskConical,
  GitCompare,
  Lock,
  Play,
  Search,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import type { AuditResult } from '../engine/types';

export type PaletteTabKey = 'audit' | 'menu' | 'skumap' | 'holds' | 'history' | 'tester';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  auditResult: AuditResult | null;
  canRunAudit: boolean;
  onNavigate: (tab: PaletteTabKey) => void;
  onTrySample: () => void;
  onRunAudit: () => void;
  onOpenCreditMemo: () => void;
  onExportBackup: () => void;
  onSearchSku: (sku: string) => void;
}

interface CommandItem {
  id: string;
  group: 'Actions' | 'Navigation' | 'Audited SKUs';
  label: string;
  hint: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  auditResult,
  canRunAudit,
  onNavigate,
  onTrySample,
  onRunAudit,
  onOpenCreditMemo,
  onExportBackup,
  onSearchSku,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      setQuery('');
      setActiveIdx(0);
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'act-sample',
        group: 'Actions',
        label: 'Load synthetic sample sheets',
        hint: 'Try Sample',
        icon: FlaskConical,
        run: onTrySample,
      },
      ...(canRunAudit
        ? [
            {
              id: 'act-run',
              group: 'Actions' as const,
              label: 'Run price audit comparison',
              hint: 'Audit',
              icon: Play,
              run: onRunAudit,
            },
          ]
        : []),
      ...(auditResult
        ? [
            {
              id: 'act-memo',
              group: 'Actions' as const,
              label: 'Open vendor credit claim memo',
              hint: 'Memo',
              icon: FileText,
              run: onOpenCreditMemo,
            },
          ]
        : []),
      {
        id: 'act-backup',
        group: 'Actions',
        label: 'Export workspace JSON backup',
        hint: 'JSON',
        icon: Download,
        run: onExportBackup,
      },
      { id: 'nav-audit', group: 'Navigation', label: 'Audit Overview', hint: 'Tab', icon: GitCompare, run: () => onNavigate('audit') },
      { id: 'nav-menu', group: 'Navigation', label: 'Menu Ripple', hint: 'Tab', icon: Utensils, run: () => onNavigate('menu') },
      { id: 'nav-sku', group: 'Navigation', label: 'SKU Map & Units', hint: 'Tab', icon: Tag, run: () => onNavigate('skumap') },
      { id: 'nav-holds', group: 'Navigation', label: 'Price Holds & Locks', hint: 'Tab', icon: Lock, run: () => onNavigate('holds') },
      { id: 'nav-history', group: 'Navigation', label: 'History & Backup', hint: 'Tab', icon: Clock, run: () => onNavigate('history') },
      { id: 'nav-tester', group: 'Navigation', label: 'Tester Kit', hint: 'Tab', icon: FlaskConical, run: () => onNavigate('tester') },
    ];

    if (auditResult) {
      auditResult.rows.slice(0, 20).forEach((r) => {
        list.push({
          id: `sku-${r.id}`,
          group: 'Audited SKUs',
          label: `${r.sku} — ${r.name}`,
          hint: r.deltaUnitPct !== null ? `${r.deltaUnitPct > 0 ? '+' : ''}${r.deltaUnitPct}%` : r.status,
          icon: Search,
          run: () => onSearchSku(r.sku),
        });
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter((it) => it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q) || it.group.toLowerCase().includes(q))
      .slice(0, 16);
  }, [auditResult, canRunAudit, onExportBackup, onNavigate, onOpenCreditMemo, onRunAudit, onSearchSku, onTrySample, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(items.length - 1, 0), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIdx]) {
        e.preventDefault();
        items[activeIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIdx, onClose]);

  if (!open) return null;

  const grouped: Record<string, CommandItem[]> = {};
  items.forEach((it) => {
    grouped[it.group] = [...(grouped[it.group] ?? []), it];
  });

  let runningIndex = 0;

  return (
    <div
      className="modal-backdrop cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div className="cmd-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={16} className="cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            placeholder="Jump to a tab, run an action, or search a SKU..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close command palette"
          >
            <X size={14} />
          </button>
        </div>

        <div className="cmd-list">
          {items.length === 0 ? (
            <div className="cmd-empty">No matching commands or SKUs.</div>
          ) : (
            Object.entries(grouped).map(([group, groupItems]) => (
              <div key={group} className="cmd-group">
                <div className="cmd-group-label">{group}</div>
                {groupItems.map((it) => {
                  const idx = runningIndex++;
                  const Icon = it.icon;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      className={`cmd-item ${idx === activeIdx ? 'active' : ''}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        it.run();
                        onClose();
                      }}
                    >
                      <Icon size={15} className="cmd-item-icon" />
                      <span className="cmd-item-label">{it.label}</span>
                      <span className="cmd-item-hint">{it.hint}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="cmd-footer">
          <span>Use arrow keys to navigate</span>
          <span>Enter to select · Esc to close</span>
        </div>
      </div>
    </div>
  );
}
