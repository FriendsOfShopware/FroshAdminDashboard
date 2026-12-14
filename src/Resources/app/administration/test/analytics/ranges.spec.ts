import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    DEFAULT_RANGE,
    availableRangeLabels,
    rangeDates,
    resolveRange,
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
    });

    it('falls back to the default for unknown persisted values', () => {
        expect(resolveRange(undefined)).toBe(DEFAULT_RANGE);
        expect(resolveRange('notARange')).toBe(DEFAULT_RANGE);
        expect(resolveRange('currentYear')).toBe('currentYear');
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
});
