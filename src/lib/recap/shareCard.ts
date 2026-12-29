import {
  CHART_COLORS,
  CURRENCY_FORMAT_OPTIONS,
  EXPENSE_CATEGORIES,
  NUMBER_LOCALE,
} from '@/lib/constants';
import { logError } from '@/lib/errorLogger';
import type { RecapData } from './types';

/** Fixed 9:16 portrait export dimensions for social/story sharing. */
export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

const FALLBACK_FONT_FAMILY = 'Inter, system-ui, sans-serif';
const POSTER_SHEET_COLOR = '#FAF8F4';
const SAVER_STAMP_COLOR = '#D7F970';
const GRAIN_SIZE = 256;

let cachedGrainCanvas: HTMLCanvasElement | null = null;

/** Hex color palette for Canvas 2D share card rendering (light theme only). */
export interface ShareCardTheme {
  readonly bg: string;
  readonly accent: string;
  readonly ink: string;
}

/** Crisp warm Swiss editorial poster palette (light theme only). */
export const DEFAULT_SHARE_THEME: ShareCardTheme = {
  bg: '#F6F2EA',
  accent: '#FF5A36',
  ink: '#141413',
};

/** Single label/value row rendered on the share card. */
export interface ShareCardLine {
  readonly label: string;
  readonly value: string;
}

/** Non-PII proportion slice used to render the conic category disc. */
export interface ShareCardCategoryShare {
  readonly share: number;
  readonly colorIndex: number;
}

/** Pure, privacy-checked model drawn onto the share card canvas. */
export interface ShareCardModel {
  readonly title: string;
  readonly personaTitle: string;
  readonly personaSubtitle: string;
  readonly lines: readonly ShareCardLine[];
  readonly footer: string;
  readonly yearLabel?: string;
  readonly isSaver?: boolean;
  readonly categoryShares?: readonly ShareCardCategoryShare[];
}

interface ResolvedPosterFonts {
  readonly display: string;
  readonly wide: string;
  readonly body: string;
}

const DEFAULT_POSTER_FONTS: ResolvedPosterFonts = {
  display: FALLBACK_FONT_FAMILY,
  wide: FALLBACK_FONT_FAMILY,
  body: FALLBACK_FONT_FAMILY,
};

function formatAmount(amount: number, currencySymbol: string): string {
  const formatted = amount.toLocaleString(NUMBER_LOCALE, CURRENCY_FORMAT_OPTIONS);
  return `${formatted}\u00A0${currencySymbol}`;
}

function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

function formatActiveDays(activeDays: number, daysElapsed: number): string {
  if (daysElapsed > 0) {
    return `${activeDays} от ${daysElapsed}`;
  }
  return `${activeDays}`;
}

function formatTopCategory(recap: RecapData): string {
  if (!recap.topCategory) {
    return 'Няма данни';
  }
  return `${recap.topCategory.displayName} (${formatPercent(recap.topCategory.share)})`;
}

function buildCategoryShares(recap: RecapData): readonly ShareCardCategoryShare[] {
  return recap.categories
    .slice(0, 5)
    .filter((cat) => Number.isFinite(cat.share) && cat.share > 0)
    .map((cat) => {
      const idx = EXPENSE_CATEGORIES.indexOf(cat.category);
      const colorIndex = idx >= 0 ? idx : CHART_COLORS.length - 1;
      return {
        share: cat.share,
        colorIndex,
      };
    });
}

/**
 * Builds a pure model for the shareable recap poster.
 *
 * Privacy guarantees:
 * - Never includes entry descriptions or merchant labels in either mode.
 * - When `hideAmounts` is true, omits all monetary amounts and currency symbols,
 *   showing only shares/percentages, activity counts, and persona details.
 * - `categoryShares` carries only numeric proportions and palette indices.
 */
export function buildShareCardModel(
  recap: RecapData,
  opts: { hideAmounts: boolean },
): ShareCardModel {
  const lines: ShareCardLine[] = opts.hideAmounts
    ? [
        {
          label: 'Топ категория',
          value: formatTopCategory(recap),
        },
        {
          label: 'Спестявания',
          value: formatPercent(recap.totals.savingsRate),
        },
        {
          label: 'Активни дни',
          value: formatActiveDays(recap.counts.activeDays, recap.counts.daysElapsed),
        },
        {
          label: 'Записи',
          value: recap.counts.entries.toLocaleString(NUMBER_LOCALE),
        },
      ]
    : [
        {
          label: 'Разходи',
          value: formatAmount(recap.totals.expenses, recap.currencySymbol),
        },
        {
          label: 'Приходи',
          value: formatAmount(recap.totals.income, recap.currencySymbol),
        },
        {
          label: 'Нетно',
          value: formatAmount(recap.totals.net, recap.currencySymbol),
        },
        {
          label: 'Топ категория',
          value: formatTopCategory(recap),
        },
        {
          label: 'Активни дни',
          value: formatActiveDays(recap.counts.activeDays, recap.counts.daysElapsed),
        },
      ];

  return {
    title: `Финансов обзор · ${recap.label}`,
    personaTitle: recap.persona.title,
    personaSubtitle: recap.persona.subtitle,
    lines,
    footer: recap.label,
    yearLabel: String(recap.period.year),
    isSaver: recap.persona.isSaver,
    categoryShares: buildCategoryShares(recap),
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return hex;
}

function measureWidth(ctx: CanvasRenderingContext2D, text: string): number {
  if (typeof ctx.measureText === 'function') {
    const metrics = ctx.measureText(text);
    if (metrics && typeof metrics.width === 'number') {
      return metrics.width;
    }
  }
  return text.length * 16;
}

function truncateWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const ellipsis = '…';
  if (measureWidth(ctx, text) <= maxWidth) {
    return text;
  }

  const trimmed = text.trimEnd();
  if (measureWidth(ctx, `${trimmed}${ellipsis}`) <= maxWidth) {
    return `${trimmed}${ellipsis}`;
  }

  let candidate = trimmed;
  while (candidate.length > 0) {
    const lastSpace = candidate.lastIndexOf(' ');
    if (lastSpace > 0) {
      candidate = candidate.slice(0, lastSpace).trimEnd();
      if (measureWidth(ctx, `${candidate}${ellipsis}`) <= maxWidth) {
        return `${candidate}${ellipsis}`;
      }
    } else {
      break;
    }
  }

  candidate = trimmed;
  while (candidate.length > 0) {
    candidate = candidate.slice(0, -1).trimEnd();
    if (measureWidth(ctx, `${candidate}${ellipsis}`) <= maxWidth) {
      return `${candidate}${ellipsis}`;
    }
  }

  return ellipsis;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (measureWidth(ctx, candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        lines.push(truncateWithEllipsis(ctx, remaining, maxWidth));
        return lines;
      }
      current = words[i];
    }
  }

  if (lines.length < maxLines) {
    lines.push(truncateWithEllipsis(ctx, current, maxWidth));
  }
  return lines.slice(0, maxLines);
}

function readCssFontVar(varName: string): string {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return '';
  }

  if (typeof window.getComputedStyle !== 'function') {
    return '';
  }

  const rootVal = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (rootVal) {
    return rootVal;
  }

  if (document.body) {
    const bodyVal = window.getComputedStyle(document.body).getPropertyValue(varName).trim();
    if (bodyVal) {
      return bodyVal;
    }

    // Recap route fonts are scoped on the nested RecapPeriodLayout wrapper div.
    const divs = document.body.querySelectorAll?.('div');
    if (divs) {
      const limit = Math.min(divs.length, 20);
      for (let i = 0; i < limit; i++) {
        const val = window.getComputedStyle(divs[i]).getPropertyValue(varName).trim();
        if (val) {
          return val;
        }
      }
    }
  }

  return '';
}

function withFallback(fontFamily: string): string {
  const cleaned = fontFamily.trim();
  if (!cleaned) {
    return FALLBACK_FONT_FAMILY;
  }
  if (cleaned.includes('sans-serif')) {
    return cleaned;
  }
  return `${cleaned}, ${FALLBACK_FONT_FAMILY}`;
}

function resolvePosterFonts(): ResolvedPosterFonts {
  const bodyRaw = readCssFontVar('--font-inter');
  const displayRaw = readCssFontVar('--font-recap-display');
  const wideRaw = readCssFontVar('--font-recap-wide');

  return {
    display: withFallback(displayRaw || bodyRaw),
    wide: withFallback(wideRaw || displayRaw || bodyRaw),
    body: withFallback(bodyRaw),
  };
}

function extractYearLabel(model: ShareCardModel): string {
  if (model.yearLabel && model.yearLabel.trim()) {
    return model.yearLabel.trim();
  }
  const match = model.footer.match(/\d{4}/);
  return match ? match[0] : '';
}

function getGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }

  if (cachedGrainCanvas) {
    return cachedGrainCanvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;

  const gCtx = canvas.getContext('2d');
  if (!gCtx || typeof gCtx.createImageData !== 'function' || typeof gCtx.putImageData !== 'function') {
    return null;
  }

  const imageData = gCtx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const data = imageData.data;

  // Deterministic lightweight LCG so paper grain is consistent and zero-allocation after caching.
  let seed = 0x5f3759df;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const tone = 195 + (seed % 60);
    data[i] = tone;
    data[i + 1] = tone;
    data[i + 2] = tone - 4;
    data[i + 3] = 255;
  }

  gCtx.putImageData(imageData, 0, 0);
  cachedGrainCanvas = canvas;
  return canvas;
}

function drawConicProportionDisc(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  shares: readonly ShareCardCategoryShare[],
  theme: ShareCardTheme,
  fonts: ResolvedPosterFonts,
): void {
  ctx.save();

  // Subtle drop plate behind disc
  ctx.fillStyle = theme.ink;
  ctx.beginPath();
  ctx.arc(centerX + 8, centerY + 8, radius, 0, Math.PI * 2);
  ctx.fill();

  // Base paper fill
  ctx.fillStyle = POSTER_SHEET_COLOR;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();

  const totalShare = shares.reduce((sum, slice) => sum + slice.share, 0);
  const startOffset = -Math.PI / 2;

  if (shares.length > 0 && totalShare > 0) {
    let angle = startOffset;
    const remainder = Math.max(0, 1 - totalShare);

    shares.forEach((slice) => {
      const normalized = totalShare > 1 ? slice.share / totalShare : slice.share;
      const sweep = normalized * Math.PI * 2;
      const color =
        CHART_COLORS[slice.colorIndex >= 0 && slice.colorIndex < CHART_COLORS.length
          ? slice.colorIndex
          : CHART_COLORS.length - 1];

      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, radius, angle, angle + sweep);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 2;
      ctx.stroke();

      angle += sweep;
    });

    if (remainder > 0.01) {
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, radius, angle, startOffset + Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(theme.ink, 0.08);
      ctx.fill();

      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  } else {
    // Empty-data editorial geometric disc
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(theme.accent, 0.14);
    ctx.fill();
  }

  // Crisp outer ring
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Dashed technical crosshair
  if (typeof ctx.setLineDash === 'function') {
    ctx.setLineDash([8, 8]);
  }
  ctx.strokeStyle = hexToRgba(theme.ink, 0.52);
  ctx.lineWidth = 2;

  const crosshairPad = 24;
  ctx.beginPath();
  ctx.moveTo(centerX - radius - crosshairPad, centerY);
  ctx.lineTo(centerX + radius + crosshairPad, centerY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(centerX, centerY - radius - crosshairPad);
  ctx.lineTo(centerX, centerY + radius + crosshairPad);
  ctx.stroke();

  if (typeof ctx.setLineDash === 'function') {
    ctx.setLineDash([]);
  }

  // Inner concentric hub ring
  ctx.fillStyle = POSTER_SHEET_COLOR;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(centerX, centerY, 9, 0, Math.PI * 2);
  ctx.fill();

  // Technical caption under disc
  ctx.font = `700 20px ${fonts.body}`;
  ctx.fillStyle = hexToRgba(theme.ink, 0.62);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('ДЯЛОВЕ · ТОП 5', centerX, centerY + radius + 34);

  ctx.restore();
}

function drawSaverStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  theme: ShareCardTheme,
  fonts: ResolvedPosterFonts,
): void {
  const label = 'СТРАТЕГ';
  const width = 224;
  const height = 62;

  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  if (typeof ctx.rotate === 'function') {
    ctx.rotate(-0.075);
  }

  // Hard ink offset shadow
  ctx.fillStyle = theme.ink;
  ctx.fillRect(-width / 2 + 5, -height / 2 + 5, width, height);

  // Acid lime ink stamp body
  ctx.fillStyle = SAVER_STAMP_COLOR;
  ctx.fillRect(-width / 2, -height / 2, width, height);

  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(-width / 2, -height / 2, width, height);

  ctx.font = `900 28px ${fonts.wide}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);

  ctx.restore();
}

function drawFooterStampSeal(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  yearLabel: string,
  theme: ShareCardTheme,
  fonts: ResolvedPosterFonts,
): void {
  const shortYear = yearLabel.length >= 2 ? `'${yearLabel.slice(-2)}` : "'26";

  ctx.save();
  ctx.translate(centerX, centerY);
  if (typeof ctx.rotate === 'function') {
    ctx.rotate(-0.17);
  }

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = `900 34px ${fonts.wide}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortYear, 0, 2);

  ctx.restore();
}

function drawFittedValue(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  fontFamily: string,
): void {
  let size = baseSize;
  ctx.font = `900 ${size}px ${fontFamily}`;

  while (size > minSize && measureWidth(ctx, text) > maxWidth) {
    size -= 4;
    ctx.font = `900 ${size}px ${fontFamily}`;
  }

  const display = measureWidth(ctx, text) > maxWidth
    ? truncateWithEllipsis(ctx, text, maxWidth)
    : text;

  ctx.fillText(display, x, y);
}

/**
 * Draws a museum-grade 1080x1920 Swiss Editorial Poster onto a 2D canvas context.
 */
export function drawShareCard(
  ctx: CanvasRenderingContext2D,
  model: ShareCardModel,
  theme: ShareCardTheme = DEFAULT_SHARE_THEME,
  fonts: ResolvedPosterFonts = DEFAULT_POSTER_FONTS,
): void {
  const width = SHARE_CARD_WIDTH;
  const height = SHARE_CARD_HEIGHT;

  // Poster frame geometry
  const frameMargin = 64;
  const sheetX = frameMargin;
  const sheetY = frameMargin;
  const sheetW = width - frameMargin * 2;
  const sheetH = height - frameMargin * 2;
  const innerPadX = 56;
  const contentX = sheetX + innerPadX;
  const contentW = sheetW - innerPadX * 2;
  const yearLabel = extractYearLabel(model);

  // 1. Warm paper ground
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Hard offset ink shadow plate (+12px, +12px)
  ctx.fillStyle = theme.ink;
  ctx.fillRect(sheetX + 12, sheetY + 12, sheetW, sheetH);

  // Inner poster sheet
  ctx.fillStyle = POSTER_SHEET_COLOR;
  ctx.fillRect(sheetX, sheetY, sheetW, sheetH);

  // 2. Giant cropped year watermark clipped strictly inside the poster sheet
  if (yearLabel) {
    ctx.save();
    if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
      ctx.beginPath();
      ctx.rect(sheetX, sheetY, sheetW, sheetH);
      ctx.clip();
    }

    const previousAlpha = ctx.globalAlpha;
    ctx.globalAlpha = 0.055;
    ctx.font = `900 340px ${fonts.wide}`;
    ctx.fillStyle = theme.ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(yearLabel, sheetX + sheetW + 32, sheetY + 146);
    ctx.globalAlpha = previousAlpha ?? 1;
    ctx.restore();
  }

  // 3. Header editorial masthead band
  const mastheadTop = sheetY + 48;

  ctx.font = `700 24px ${fonts.body}`;
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ТВОЯТА ГОДИНА', contentX, mastheadTop);

  ctx.font = `900 84px ${fonts.display}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ОБЗОР', contentX, mastheadTop + 30);

  // Right-aligned period badge
  ctx.font = `800 30px ${fonts.wide}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(model.footer.toUpperCase(), contentX + contentW, mastheadTop + 12);

  // Small geometric accent bar under period
  ctx.fillStyle = theme.accent;
  ctx.fillRect(contentX + contentW - 110, mastheadTop + 62, 110, 10);

  // 3px solid ink masthead rule
  const headerRuleY = mastheadTop + 138;
  ctx.fillStyle = theme.ink;
  ctx.fillRect(contentX, headerRuleY, contentW, 3);

  // 4. Hero persona (left) + Data-driven conic proportion disc (right)
  const heroTop = headerRuleY + 64;
  const discRadius = 152;
  const discCenterX = contentX + contentW - discRadius - 12;
  const discCenterY = heroTop + 216;
  const heroTextWidth = contentW - discRadius * 2 - 72;

  // Eyebrow marker + label
  ctx.fillStyle = theme.accent;
  ctx.fillRect(contentX, heroTop + 5, 16, 16);

  ctx.font = `800 22px ${fonts.body}`;
  ctx.fillStyle = hexToRgba(theme.ink, 0.72);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ФИНАНСОВ ПРОФИЛ', contentX + 30, heroTop);

  // Giant wrapped persona title
  ctx.font = `900 78px ${fonts.display}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleLines = wrapText(ctx, model.personaTitle, heroTextWidth, 2);
  let cursorY = heroTop + 48;
  titleLines.forEach((line) => {
    ctx.fillText(line, contentX, cursorY);
    cursorY += 86;
  });

  // Short accent rule below title
  ctx.fillStyle = theme.accent;
  ctx.fillRect(contentX, cursorY + 12, 84, 6);
  cursorY += 40;

  // Wrapped persona subtitle with safe ellipsis truncation
  ctx.font = `500 32px ${fonts.body}`;
  ctx.fillStyle = hexToRgba(theme.ink, 0.78);
  const subtitleLines = wrapText(ctx, model.personaSubtitle, heroTextWidth, 4);
  subtitleLines.forEach((line) => {
    ctx.fillText(line, contentX, cursorY);
    cursorY += 46;
  });

  // Optional Acid Lime rotated 'СТРАТЕГ' ink stamp when isSaver is true
  if (model.isSaver) {
    drawSaverStamp(ctx, contentX, Math.max(cursorY + 34, heroTop + 372), theme, fonts);
  }

  // Right-side data-driven conic proportion disc
  drawConicProportionDisc(
    ctx,
    discCenterX,
    discCenterY,
    discRadius,
    model.categoryShares ?? [],
    theme,
    fonts,
  );

  // 5. Swiss 2x2 editorial stat grid (zero rounded SaaS cards)
  const gridTop = headerRuleY + 616;
  const gridBottom = sheetY + sheetH - 220;
  const gridHeight = gridBottom - gridTop;

  // Top & bottom 3px solid rules
  ctx.fillStyle = theme.ink;
  ctx.fillRect(contentX, gridTop, contentW, 3);
  ctx.fillRect(contentX, gridBottom - 3, contentW, 3);

  const lines = model.lines;
  const pairCount = Math.floor(lines.length / 2);
  const hasRemainder = lines.length % 2 === 1;
  const totalRows = Math.max(pairCount + (hasRemainder ? 1 : 0), 1);
  const rowHeight = gridHeight / totalRows;
  const colWidth = contentW / 2;

  for (let row = 0; row < totalRows; row++) {
    const rowY = gridTop + row * rowHeight;

    // Intersecting horizontal 2px hairline rule between rows
    if (row > 0) {
      ctx.fillStyle = theme.ink;
      ctx.fillRect(contentX, rowY, contentW, 2);
    }

    const isLastFullWidth = hasRemainder && row === totalRows - 1;
    if (isLastFullWidth) {
      const item = lines[lines.length - 1];
      if (item) {
        const indexLabel = String(lines.length).padStart(2, '0');
        ctx.font = `700 22px ${fonts.body}`;
        ctx.fillStyle = hexToRgba(theme.ink, 0.45);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(indexLabel, contentX + contentW - 8, rowY + 34);

        ctx.font = `800 24px ${fonts.body}`;
        ctx.fillStyle = hexToRgba(theme.ink, 0.65);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(item.label.toUpperCase(), contentX + 8, rowY + 34);

        ctx.fillStyle = theme.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        drawFittedValue(
          ctx,
          item.value,
          contentX + 8,
          rowY + rowHeight - 40,
          contentW - 24,
          64,
          36,
          fonts.wide,
        );
      }
      continue;
    }

    // Vertical 2px hairline rule splitting the 2 columns
    ctx.fillStyle = theme.ink;
    ctx.fillRect(contentX + colWidth, rowY, 2, rowHeight);

    for (let col = 0; col < 2; col++) {
      const idx = row * 2 + col;
      const item = lines[idx];
      if (!item) continue;

      const cellX = contentX + col * colWidth + (col === 0 ? 8 : 34);
      const cellMaxW = colWidth - 42;
      const indexLabel = String(idx + 1).padStart(2, '0');

      // Cell index number top-right
      ctx.font = `700 22px ${fonts.body}`;
      ctx.fillStyle = hexToRgba(theme.ink, 0.4);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(indexLabel, cellX + cellMaxW, rowY + 34);

      // Tracked uppercase label
      ctx.font = `800 23px ${fonts.body}`;
      ctx.fillStyle = hexToRgba(theme.ink, 0.66);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label.toUpperCase(), cellX, rowY + 34);

      // Bold tabular value
      ctx.fillStyle = idx === 0 ? theme.accent : theme.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      drawFittedValue(
        ctx,
        item.value,
        cellX,
        rowY + rowHeight - 44,
        cellMaxW,
        56,
        30,
        fonts.wide,
      );
    }
  }

  // 6. Discreet poster footer + rotated circular stamp seal
  const footerTop = gridBottom;
  const footerCenterY = footerTop + (sheetY + sheetH - footerTop) / 2;

  ctx.font = `800 28px ${fonts.wide}`;
  ctx.fillStyle = theme.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(model.footer, contentX, footerCenterY - 18);

  ctx.font = `600 20px ${fonts.body}`;
  ctx.fillStyle = hexToRgba(theme.ink, 0.58);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ЛИЧЕН ФИНАНСОВ ОБЗОР', contentX, footerCenterY + 22);

  drawFooterStampSeal(ctx, contentX + contentW - 64, footerCenterY, yearLabel, theme, fonts);

  // 7. Outer crisp 4px ink border over poster sheet
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(sheetX, sheetY, sheetW, sheetH);

  // 8. Fast cached 256x256 procedural grain overlay (skipped cleanly in mocked/jsdom contexts)
  if (typeof ctx.createPattern === 'function') {
    const grainCanvas = getGrainCanvas();
    if (grainCanvas) {
      const pattern = ctx.createPattern(grainCanvas, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalAlpha = 0.04;
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }
  }
}

/**
 * Renders the share card model onto an offscreen 1080x1920 canvas and returns a PNG Blob.
 * Returns `null` if Canvas 2D is unavailable (e.g. headless DOM environments like jsdom).
 */
export async function renderShareCardBlob(
  model: ShareCardModel,
  theme: ShareCardTheme = DEFAULT_SHARE_THEME,
): Promise<Blob | null> {
  if (typeof document === 'undefined') {
    return null;
  }

  const fonts = resolvePosterFonts();

  try {
    if (document.fonts) {
      const loadTasks: Promise<unknown>[] = [];
      if (typeof document.fonts.load === 'function') {
        loadTasks.push(document.fonts.load(`900 84px ${fonts.display}`));
        loadTasks.push(document.fonts.load(`800 56px ${fonts.wide}`));
        loadTasks.push(document.fonts.load(`700 28px ${fonts.body}`));
      }
      if (loadTasks.length > 0) {
        await Promise.allSettled(loadTasks);
      }
      if (document.fonts.ready) {
        await document.fonts.ready;
      }
    }
  } catch (err) {
    // Log font readiness failure and continue cleanly with system fallback fonts.
    logError('recap_share_fonts', err, {}, 'warning');
  }

  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  drawShareCard(ctx, model, theme, fonts);

  if (typeof canvas.toBlob !== 'function') {
    return null;
  }

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/png');
  });
}