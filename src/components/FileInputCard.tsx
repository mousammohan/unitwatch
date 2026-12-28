import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { MAX_FILE_BYTES, autoMapColumns, parseSheet } from '../engine/parser';
import { CURRENCY_OPTIONS } from '../engine/types';
import type {
  ColumnMapping,
  CurrencyCode,
  FileConfig,
  NumberLocale,
  TaxBasis,
} from '../engine/types';

interface FileInputCardProps {
  stepNumber: number;
  title: string;
  subtitle: string;
  config: FileConfig;
  rawText: string;
  onRawTextChange: (text: string, fileName?: string) => void;
  onConfigChange: (next: FileConfig) => void;
  onClear: () => void;
  onError: (msg: string) => void;
}

const MAPPING_FIELDS: Array<{ key: keyof ColumnMapping; label: string; required?: boolean }> = [
  { key: 'sku', label: 'SKU / Code', required: true },
  { key: 'cost', label: 'Cost / Price', required: true },
  { key: 'pack', label: 'Pack Size / UOM' },
  { key: 'name', label: 'Item Name' },
  { key: 'barcode', label: 'Barcode / UPC' },
  { key: 'currency', label: 'Currency' },
  { key: 'sellingPrice', label: 'Selling Price' },
  { key: 'monthlyQty', label: 'Monthly Qty' },
];

export function FileInputCard({
  stepNumber,
  title,
  subtitle,
  config,
  rawText,
  onRawTextChange,
  onConfigChange,
  onClear,
  onError,
}: FileInputCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showMapping, setShowMapping] = useState(false);

  const ingestText = (text: string, fileName?: string) => {
    if (text.length > MAX_FILE_BYTES) {
      onError(`File is over 5 MB limit. Split the sheet into smaller files before loading.`);
      return;
    }
    const name = fileName || config.sheet?.fileName || 'pasted-list.csv';
    const sheet = text.trim() ? parseSheet(text, name) : null;
    const mapping = sheet ? autoMapColumns(sheet.headers) : config.mapping;
    onRawTextChange(text, name);
    onConfigChange({
      ...config,
      sheet,
      mapping,
    });
    if (sheet && (mapping.sku === -1 || mapping.cost === -1)) {
      setShowMapping(true);
    }
  };

  const handleFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      onError(`"${file.name}" exceeds the 5 MB browser safety limit.`);
      return;
    }
    if (file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls')) {
      onError('Export your Excel file as CSV or copy-paste cells directly from Excel / Google Sheets.');
      return;
    }
    try {
      const text = await file.text();
      ingestText(text, file.name);
    } catch {
      onError(`Could not read "${file.name}". Try copying and pasting the rows instead.`);
    }
  };

  const sheet = config.sheet;
  const mappingReady = Boolean(sheet && config.mapping.sku !== -1 && config.mapping.cost !== -1);
  const delimLabel =
    sheet?.delimiter === '\t' ? 'TSV (Excel paste)' : sheet?.delimiter === ';' ? 'Semicolon (EU)' : 'Comma (CSV)';

  return (
    <section className="card" aria-label={title}>
      <div className="card-header">
        <h2 className="card-title">
          <span className="step-num">{stepNumber}</span>
          {title}
        </h2>
        {sheet && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onClear();
              setShowMapping(false);
            }}
            aria-label={`Clear ${title}`}
          >
            <Trash2 size={14} />
            Clear
          </button>
        )}
      </div>

      <div className="card-body">
        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
        >
          <div className="dropzone-top">
            <span className="dropzone-hint">{subtitle}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => inputRef.current?.click()}
              >
                <Upload size={14} />
                Upload CSV / TSV
              </button>
            </div>
          </div>

          <textarea
            id={`paste-input-${stepNumber}`}
            className="paste-area"
            placeholder="Paste rows directly from Excel / Google Sheets, or drop a CSV/TSV file here..."
            value={rawText}
            onChange={(e) => ingestText(e.target.value, 'pasted-list.csv')}
            spellCheck={false}
            aria-label={`${title} CSV or spreadsheet paste box`}
          />

          {sheet && (
            <div className="sheet-meta">
              <span className="meta-chip">
                <FileSpreadsheet size={12} />
                {sheet.fileName}
              </span>
              <span className="meta-chip">{sheet.rows.length} rows</span>
              <span className="meta-chip">{delimLabel}</span>
              {sheet.headerRowIndex > 0 && (
                <span className="meta-chip">Header row {sheet.headerRowIndex + 1}</span>
              )}
              {sheet.skippedFooterRows > 0 && (
                <span className="meta-chip">{sheet.skippedFooterRows} footer skipped</span>
              )}
              {sheet.truncated && (
                <span className="meta-chip warn">Capped at 10,000 rows</span>
              )}
              <span className={`meta-chip ${mappingReady ? 'good' : 'warn'}`}>
                {mappingReady ? 'Columns mapped' : 'Map SKU & Cost'}
              </span>
            </div>
          )}
        </div>

        <div className="field-grid-3">
          <div className="field">
            <label htmlFor={`currency-${stepNumber}`}>Currency</label>
            <select
              id={`currency-${stepNumber}`}
              className="select"
              value={config.currency}
              onChange={(e) =>
                onConfigChange({ ...config, currency: e.target.value as CurrencyCode })
              }
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={`locale-${stepNumber}`}>Number Format</label>
            <select
              id={`locale-${stepNumber}`}
              className="select"
              value={config.locale}
              onChange={(e) =>
                onConfigChange({ ...config, locale: e.target.value as NumberLocale })
              }
            >
              <option value="auto">Auto (US/EU)</option>
              <option value="us">1,234.50 (US/UK)</option>
              <option value="eu">1.234,50 (EU)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={`tax-${stepNumber}`}>Tax Basis</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                id={`tax-${stepNumber}`}
                className="select"
                value={config.taxBasis}
                onChange={(e) =>
                  onConfigChange({ ...config, taxBasis: e.target.value as TaxBasis })
                }
              >
                <option value="excl">Excl. tax</option>
                <option value="incl">Incl. tax</option>
              </select>
              {config.taxBasis === 'incl' && (
                <input
                  type="number"
                  className="input mono"
                  style={{ width: 66 }}
                  min={0}
                  max={50}
                  step={0.5}
                  value={config.taxRate}
                  aria-label={`${title} tax rate percent`}
                  title="GST / VAT rate %"
                  onChange={(e) =>
                    onConfigChange({
                      ...config,
                      taxRate: Math.max(0, Math.min(50, parseFloat(e.target.value) || 0)),
                    })
                  }
                />
              )}
            </div>
          </div>
        </div>

        {sheet && (
          <>
            <button
              type="button"
              className="collapse-toggle"
              onClick={() => setShowMapping((v) => !v)}
            >
              {showMapping ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {showMapping ? 'Hide column mapping' : 'Adjust column mapping'}
            </button>

            {showMapping && (
              <div className="field-grid">
                {MAPPING_FIELDS.map(({ key, label, required }) => (
                  <div key={key} className="field">
                    <label htmlFor={`map-${stepNumber}-${key}`}>
                      {label}
                      {required ? ' *' : ''}
                    </label>
                    <select
                      id={`map-${stepNumber}-${key}`}
                      className="select"
                      value={config.mapping[key]}
                      onChange={(e) =>
                        onConfigChange({
                          ...config,
                          mapping: {
                            ...config.mapping,
                            [key]: parseInt(e.target.value, 10),
                          },
                        })
                      }
                    >
                      <option value={-1}>— Not mapped —</option>
                      {sheet.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
