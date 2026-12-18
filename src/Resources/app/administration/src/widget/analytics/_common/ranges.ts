/**
 * Shared date-range options for the analytics timeseries / breakdown widgets.
 *
 * Presets are rolling or calendar windows. `custom` is an inclusive pair of
 * local calendar dates (`rangeFrom` / `rangeTo`, `YYYY-MM-DD`) chosen by the
 * admin and stored with the widget settings.
 */

import type { Interval } from './interval';
import { intervalFromDates } from './interval';

export interface RangeOption {
    label: string;
    /** Start offset in days before now. Omitted for calendar ranges such as currentYear. */
    days?: number;
    /** End offset in days before now; defaults to now. */
    endDays?: number;
}

export const RANGES: RangeOption[] = [
    { label: 'currentYear' },
    { label: '720Days', days: 720 },
    { label: '720To360Days', days: 720, endDays: 360 },
    { label: '360Days', days: 360 },
    { label: '180Days', days: 180 },
    { label: '90Days', days: 90 },
    { label: '60Days', days: 60 },
    { label: '30Days', days: 30 },
    { label: '14Days', days: 14 },
    { label: '7Days', days: 7 },
    { label: 'yesterday', days: 1 },
];

export const CUSTOM_RANGE = 'custom';

export const DEFAULT_RANGE = '30Days';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface CustomRangeBounds {
    from: string;
    to: string;
}

export interface RangeSelection {
    selectedRange: string;
    rangeFrom: string;
    rangeTo: string;
}

/** Falls back to the default when the persisted range is unknown. */
export function resolveRange(value: unknown): string {
    if (value === CUSTOM_RANGE) {
        return CUSTOM_RANGE;
    }

    return typeof value === 'string' &&
        RANGES.some((range) => range.label === value)
        ? value
        : DEFAULT_RANGE;
}

export function availableRangeLabels(): string[] {
    return [...RANGES.map((range) => range.label), CUSTOM_RANGE];
}

/** Local calendar date as `YYYY-MM-DD`. */
export function formatDateOnly(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` calendar date. Overflows such as 2026-02-31 are rejected. */
export function parseDateOnly(value: unknown): Date | null {
    if (typeof value !== 'string') {
        return null;
    }

    const match = DATE_ONLY.exec(value);
    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    return date;
}

/** Last 30 local calendar days, ending today. */
export function defaultCustomBounds(now = new Date()): CustomRangeBounds {
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const from = new Date(to);
    from.setDate(from.getDate() - 30);

    return { from: formatDateOnly(from), to: formatDateOnly(to) };
}

/**
 * Keep only real calendar dates, fill gaps from the 30-day default, and order
 * the pair so the start is on or before the end.
 */
export function normalizeCustomBounds(
    fromValue: unknown,
    toValue: unknown,
    now = new Date()
): CustomRangeBounds {
    const fallback = defaultCustomBounds(now);
    let from = parseDateOnly(fromValue) ? String(fromValue) : fallback.from;
    let to = parseDateOnly(toValue) ? String(toValue) : fallback.to;

    if (from > to) {
        [from, to] = [to, from];
    }

    return { from, to };
}

export function readRangeSelection(
    settings?: {
        range?: unknown;
        rangeFrom?: unknown;
        rangeTo?: unknown;
    } | null
): RangeSelection {
    const bounds = normalizeCustomBounds(
        settings?.rangeFrom,
        settings?.rangeTo
    );

    return {
        selectedRange: resolveRange(settings?.range),
        rangeFrom: bounds.from,
        rangeTo: bounds.to,
    };
}

export function selectionFromRange(
    range: string,
    from: unknown,
    to: unknown
): RangeSelection {
    const bounds = normalizeCustomBounds(from, to);

    return {
        selectedRange: resolveRange(range),
        rangeFrom: bounds.from,
        rangeTo: bounds.to,
    };
}

/** Settings patch persisted on the placement. Presets leave stored dates alone. */
export function persistedRangeSettings(selection: RangeSelection): {
    range: string;
    rangeFrom?: string;
    rangeTo?: string;
} {
    if (selection.selectedRange !== CUSTOM_RANGE) {
        return { range: selection.selectedRange };
    }

    return {
        range: CUSTOM_RANGE,
        rangeFrom: selection.rangeFrom,
        rangeTo: selection.rangeTo,
    };
}

export function rangeDates(
    rangeLabel: string,
    custom?: { from?: unknown; to?: unknown }
): {
    fromDate: Date;
    toDate: Date;
    interval: Interval;
} {
    if (resolveRange(rangeLabel) === CUSTOM_RANGE) {
        const bounds = normalizeCustomBounds(custom?.from, custom?.to);
        const from = parseDateOnly(bounds.from) ?? new Date();
        const to = parseDateOnly(bounds.to) ?? from;
        // Inclusive local days: midnight on the start date through the last
        // millisecond of the end date. Date-only filters then read back the
        // same calendar days via local Y-M-D.
        const fromDate = new Date(
            from.getFullYear(),
            from.getMonth(),
            from.getDate(),
            0,
            0,
            0,
            0
        );
        const toDate = new Date(
            to.getFullYear(),
            to.getMonth(),
            to.getDate(),
            23,
            59,
            59,
            999
        );

        return {
            fromDate,
            toDate,
            interval: intervalFromDates(fromDate, toDate),
        };
    }

    const range =
        RANGES.find((entry) => entry.label === resolveRange(rangeLabel)) ??
        RANGES[0];

    // Use the true current instant so the `lte` bound includes records created
    // in the last few hours. (`dateWithUserTimezone()` shifts the instant by
    // the user offset and would undercount recent data.)
    const toDate = new Date();
    let fromDate: Date;

    if (range.label === 'currentYear') {
        // Calendar year to date in the user's local timezone.
        fromDate = new Date(toDate.getFullYear(), 0, 1);
    } else {
        fromDate = new Date();
        fromDate.setDate(fromDate.getDate() - (range.days ?? 0));
        if (range.endDays) {
            toDate.setDate(toDate.getDate() - range.endDays);
        }
    }

    return { fromDate, toDate, interval: intervalFromDates(fromDate, toDate) };
}
