/**
 * Shared date-range options for the analytics timeseries / breakdown widgets.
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

export const DEFAULT_RANGE = '30Days';

/** Falls back to the default when the persisted range is unknown. */
export function resolveRange(value: unknown): string {
    return typeof value === 'string' &&
        RANGES.some((range) => range.label === value)
        ? value
        : DEFAULT_RANGE;
}

export function availableRangeLabels(): string[] {
    return RANGES.map((range) => range.label);
}

export function rangeDates(rangeLabel: string): {
    fromDate: Date;
    toDate: Date;
    interval: Interval;
} {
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
