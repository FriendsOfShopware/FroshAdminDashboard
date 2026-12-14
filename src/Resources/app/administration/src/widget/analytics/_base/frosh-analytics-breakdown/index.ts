import './frosh-analytics-breakdown.scss';
import template from './frosh-analytics-breakdown.html.twig';
import type { PropType } from 'vue';
import type { Interval } from '../../_common/interval';
import {
    DEFAULT_RANGE,
    availableRangeLabels,
    rangeDates,
    resolveRange,
} from '../../_common/ranges';

export interface BreakdownRow {
    id: string;
    name: string;
    /** Raw numeric value used for the proportion bar. */
    value: number;
    /** Display string (already formatted as money / count / percentage). */
    formattedValue: string;
}

export type BreakdownFetcher = (
    fromDate: Date,
    toDate: Date,
    interval: Interval,
    salesChannelId: string | null
) => Promise<BreakdownRow[]>;

/**
 * Reusable base for the analytics "top-N / breakdown" widgets. Renders a ranked
 * list with a proportional bar per row and a range picker, delegating the data
 * to the `fetcher` prop.
 */
export default Shopware.Component.wrapComponentConfig({
    template,

    inject: ['acl'],

    emits: ['update-settings'],

    props: {
        fetcher: {
            type: Function as PropType<BreakdownFetcher>,
            required: true,
        },
        settings: {
            type: Object as PropType<{
                salesChannelId?: string | null;
                range?: string;
            }>,
            required: false,
            default: () => ({}),
        },
    },

    data(): {
        rows: BreakdownRow[];
        isLoading: boolean;
        selectedRange: string;
    } {
        return {
            rows: [],
            isLoading: true,
            selectedRange: DEFAULT_RANGE,
        };
    },

    computed: {
        availableRanges(): string[] {
            return availableRangeLabels();
        },

        salesChannelId(): string | null {
            return this.settings.salesChannelId ?? null;
        },

        maxValue(): number {
            return this.rows.reduce((max, row) => Math.max(max, row.value), 0);
        },
    },

    created() {
        this.selectedRange = resolveRange(this.settings.range);
        void this.load();
    },

    methods: {
        barWidth(row: BreakdownRow): string {
            if (this.maxValue <= 0) {
                return '0%';
            }
            return `${Math.max(2, Math.round((row.value / this.maxValue) * 100))}%`;
        },

        async load(): Promise<void> {
            if (!this.acl.can('order.viewer')) {
                this.isLoading = false;
                return;
            }

            this.isLoading = true;
            const { fromDate, toDate, interval } = rangeDates(
                this.selectedRange
            );

            try {
                this.rows = await this.fetcher(
                    fromDate,
                    toDate,
                    interval,
                    this.salesChannelId
                );
            } catch {
                this.rows = [];
            } finally {
                this.isLoading = false;
            }
        },

        onRangeUpdate(range: string): void {
            this.selectedRange = range;
            // Persisted through the grid so the pick survives a reload.
            this.$emit('update-settings', { range });
            void this.load();
        },
    },

    watch: {
        salesChannelId(): void {
            void this.load();
        },
    },
});
