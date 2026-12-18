import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    CUSTOM_RANGE,
    DEFAULT_RANGE,
    availableRangeLabels,
    normalizeCustomBounds,
    persistedRangeSettings,
    rangeDates,
    readRangeSelection,
    resolveRange,
    selectionFromRange,
} from '../../src/widget/analytics/_common/ranges';

describe('analytics ranges', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('lists currentYear ahead of the rolling day windows', () => {
        expect(availableRangeLabels()[0]).toBe('currentYear');
        expect(availableRangeLabels()).toContain('720Days');
        expect(availableRangeLabels()).toContain('720To360Days');
        expect(availableRangeLabels()).toContain('360Days');
        expect(availableRangeLabels()).toContain('30Days');
        expect(availableRangeLabels().at(-1)).toBe(CUSTOM_RANGE);
    });

    it('falls back to the default for unknown persisted values', () => {
        expect(resolveRange(undefined)).toBe(DEFAULT_RANGE);
        expect(resolveRange('notARange')).toBe(DEFAULT_RANGE);
        expect(resolveRange('currentYear')).toBe('currentYear');
        expect(resolveRange(CUSTOM_RANGE)).toBe(CUSTOM_RANGE);
    });

    it('starts currentYear on 1 January of the local calendar year', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 8, 15, 14, 30, 0));

        const { fromDate, toDate, interval } = rangeDates('currentYear');

        expect(fromDate.getFullYear()).toBe(2026);
        expect(fromDate.getMonth()).toBe(0);
        expect(fromDate.getDate()).toBe(1);
        expect(toDate.getTime()).toBe(
            new Date(2026, 8, 15, 14, 30, 0).getTime()
        );
        // Span is longer than ~6 months → monthly histogram buckets.
        expect(interval.interval).toBe('month');
    });

    it('keeps rolling windows as day offsets from now', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 20, 12, 0, 0));

        const { fromDate, toDate } = rangeDates('30Days');

        expect(toDate.getTime()).toBe(
            new Date(2026, 5, 20, 12, 0, 0).getTime()
        );
        expect(fromDate.getTime()).toBe(
            new Date(2026, 4, 21, 12, 0, 0).getTime()
        );
    });

    it('supports a 720-day rolling window', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 20, 12, 0, 0));

        const { fromDate, toDate } = rangeDates('720Days');

        expect(toDate.getTime()).toBe(
            new Date(2026, 5, 20, 12, 0, 0).getTime()
        );
        expect(fromDate.getTime()).toBe(
            new Date(2024, 5, 30, 12, 0, 0).getTime()
        );
    });

    it('supports the range from 720 to 360 days ago', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 20, 12, 0, 0));

        const { fromDate, toDate } = rangeDates('720To360Days');

        expect(fromDate.getTime()).toBe(
            new Date(2024, 5, 30, 12, 0, 0).getTime()
        );
        expect(toDate.getTime()).toBe(
            new Date(2025, 5, 25, 12, 0, 0).getTime()
        );
    });

    it('treats a custom range as inclusive local calendar days', () => {
        const { fromDate, toDate, interval } = rangeDates(CUSTOM_RANGE, {
            from: '2026-03-01',
            to: '2026-03-15',
        });

        expect(fromDate).toEqual(new Date(2026, 2, 1, 0, 0, 0, 0));
        expect(toDate).toEqual(new Date(2026, 2, 15, 23, 59, 59, 999));
        expect(interval.interval).toBe('day');
    });

    it('buckets a single custom day by hour and a long custom span by month', () => {
        expect(
            rangeDates(CUSTOM_RANGE, {
                from: '2026-03-01',
                to: '2026-03-01',
            }).interval.interval
        ).toBe('hour');
        expect(
            rangeDates(CUSTOM_RANGE, {
                from: '2025-01-01',
                to: '2026-03-01',
            }).interval.interval
        ).toBe('month');
    });

    it('repairs missing, impossible and reversed custom dates', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 20, 12, 0, 0));

        expect(normalizeCustomBounds('2026-02-31', 'nope')).toEqual({
            from: '2026-05-21',
            to: '2026-06-20',
        });
        expect(normalizeCustomBounds('2026-04-10', '2026-04-01')).toEqual({
            from: '2026-04-01',
            to: '2026-04-10',
        });
        expect(normalizeCustomBounds('2024-02-29', '2024-02-29')).toEqual({
            from: '2024-02-29',
            to: '2024-02-29',
        });

        const { fromDate, toDate } = rangeDates(CUSTOM_RANGE, {
            from: '2026-04-10',
            to: '2026-04-01',
        });
        expect(fromDate).toEqual(new Date(2026, 3, 1, 0, 0, 0, 0));
        expect(toDate).toEqual(new Date(2026, 3, 10, 23, 59, 59, 999));
    });

    it('persists custom dates and leaves them untouched for presets', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 5, 20, 12, 0, 0));

        expect(
            readRangeSelection({
                range: CUSTOM_RANGE,
                rangeFrom: '2026-01-02',
                rangeTo: '2026-01-09',
            })
        ).toEqual({
            selectedRange: CUSTOM_RANGE,
            rangeFrom: '2026-01-02',
            rangeTo: '2026-01-09',
        });

        const custom = selectionFromRange(
            CUSTOM_RANGE,
            '2026-01-02',
            '2026-01-09'
        );
        expect(persistedRangeSettings(custom)).toEqual({
            range: CUSTOM_RANGE,
            rangeFrom: '2026-01-02',
            rangeTo: '2026-01-09',
        });

        const preset = selectionFromRange('7Days', '2026-01-02', '2026-01-09');
        expect(persistedRangeSettings(preset)).toEqual({ range: '7Days' });
        expect(
            readRangeSelection({
                range: 'notARange',
                rangeFrom: '2026-13-40',
            }).selectedRange
        ).toBe(DEFAULT_RANGE);
    });
});
