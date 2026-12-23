import type { Candle, ScanRecord } from './types.ts';

export interface CsvParseResult {
  ok: boolean;
  candles: Candle[];
  error?: string;
  warnings: string[];
}

function parseTimestamp(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const num = Number(trimmed);
  if (Number.isFinite(num)) {
    // Handle Unix seconds vs milliseconds
    return num < 10_000_000_000 ? num * 1000 : num;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCandlesCsv(csvText: string): CsvParseResult {
  const warnings: string[] = [];
  if (!csvText || !csvText.trim()) {
    return { ok: false, candles: [], error: 'CSV file is empty.', warnings };
  }

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      ok: false,
      candles: [],
      error: 'CSV must contain a header row and at least one data row.',
      warnings,
    };
  }

  if (lines.length > 5001) {
    return {
      ok: false,
      candles: [],
      error: 'CSV exceeds the 5,000 candle limit. Please trim older rows.',
      warnings,
    };
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findCol = (aliases: string[]) => header.findIndex((h) => aliases.includes(h));

  const timeIdx = findCol(['timestamp', 'time', 'date', 'datetime', 'opentime']);
  const openIdx = findCol(['open', 'o']);
  const highIdx = findCol(['high', 'h']);
  const lowIdx = findCol(['low', 'l']);
  const closeIdx = findCol(['close', 'c']);
  const volIdx = findCol(['volume', 'vol', 'v']);

  if (openIdx < 0 || highIdx < 0 || lowIdx < 0 || closeIdx < 0) {
    return {
      ok: false,
      candles: [],
      error:
        'Missing required OHLC headers. Expected columns like: timestamp,open,high,low,close,volume',
      warnings,
    };
  }

  const candles: Candle[] = [];
  let skippedInvalid = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const open = Number(cols[openIdx]);
    const high = Number(cols[highIdx]);
    const low = Number(cols[lowIdx]);
    const close = Number(cols[closeIdx]);
    const volume = volIdx >= 0 && cols[volIdx] !== '' ? Number(cols[volIdx]) : undefined;
    const timestamp =
      timeIdx >= 0 ? parseTimestamp(cols[timeIdx] ?? '') : Date.now() - (lines.length - i) * 300_000;

    if (
      !Number.isFinite(timestamp) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      high <= 0 ||
      low <= 0 ||
      close <= 0
    ) {
      skippedInvalid++;
      continue;
    }

    if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) {
      skippedInvalid++;
      continue;
    }

    candles.push({
      timestamp,
      open,
      high,
      low,
      close,
      volume: volume !== undefined && Number.isFinite(volume) && volume >= 0 ? volume : undefined,
    });
  }

  if (skippedInvalid > 0) {
    warnings.push(`Skipped ${skippedInvalid} row(s) with invalid OHLC or timestamp values.`);
  }

  if (candles.length === 0) {
    return {
      ok: false,
      candles: [],
      error: 'No valid candle rows were found after validation.',
      warnings,
    };
  }

  // Sort chronologically and deduplicate timestamps
  candles.sort((a, b) => a.timestamp - b.timestamp);
  const deduped: Candle[] = [];
  let dupes = 0;
  for (const c of candles) {
    if (deduped.length > 0 && deduped[deduped.length - 1].timestamp === c.timestamp) {
      deduped[deduped.length - 1] = c;
      dupes++;
    } else {
      deduped.push(c);
    }
  }
  if (dupes > 0) {
    warnings.push(`Merged ${dupes} duplicate timestamp(s).`);
  }

  return { ok: true, candles: deduped, warnings };
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const formulaNeutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaNeutralized.replace(/"/g, '""')}"`;
}

export function candlesToSampleCsv(candles: Candle[]): string {
  const header = 'timestamp,open,high,low,close,volume';
  const rows = candles.map((c) =>
    [
      new Date(c.timestamp).toISOString(),
      c.open,
      c.high,
      c.low,
      c.close,
      c.volume ?? 0,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export function historyToCsv(records: ScanRecord[]): string {
  const header = [
    'Timestamp',
    'Asset',
    'Timeframe',
    'Data Source',
    'Educational Bias',
    'AI Confidence (Model Assessment %)',
    'Technical Bias',
    'AI Bias',
    'Agreement',
    'RSI',
    'EMA Trend',
    'MACD Status',
    'Data Quality',
    'Detected Patterns',
    'Explanation',
  ].join(',');

  const rows = records.map((r) =>
    [
      sanitizeCsvCell(r.timestamp),
      sanitizeCsvCell(r.asset),
      sanitizeCsvCell(r.timeframe),
      sanitizeCsvCell(r.dataSourceLabel),
      sanitizeCsvCell(r.fusion.bias),
      sanitizeCsvCell(r.fusion.confidenceScore),
      sanitizeCsvCell(r.technical.bias),
      sanitizeCsvCell(r.ai?.bias ?? 'NOT RUN'),
      sanitizeCsvCell(r.fusion.agreementStatus),
      sanitizeCsvCell(r.technical.rsi.value ?? 'N/A'),
      sanitizeCsvCell(r.technical.ema.trend),
      sanitizeCsvCell(r.technical.macd.status),
      sanitizeCsvCell(r.technical.dataQuality.level),
      sanitizeCsvCell(r.technical.patterns.map((p) => p.name).join('; ')),
      sanitizeCsvCell(r.fusion.explanation),
    ].join(','),
  );

  return [header, ...rows].join('\n');
}
