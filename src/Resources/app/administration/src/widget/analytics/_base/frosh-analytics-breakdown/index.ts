import './frosh-analytics-breakdown.scss';
import template from './frosh-analytics-breakdown.html.twig';
import type { PropType } from 'vue';
import type { Interval } from '../../_common/interval';
import customRange from '../frosh-analytics-custom-range';
import {
    CUSTOM_RANGE,
    DEFAULT_RANGE,
    availableRangeLabels,
    persistedRangeSettings,
    rangeDates,
    readRangeSelection,
    selectionFromRange,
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

    components: {
        'frosh-analytics-custom-range': customRange,
    },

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
                rangeFrom?: string;
                rangeTo?: string;
            }>,
            required: false,
            default: () => ({}),
        },
    },

    data(): {
        rows: BreakdownRow[];
        isLoading: boolean;
        selectedRange: string;
        rangeFrom: string;
        rangeTo: string;
    } {
        return {
            rows: [],
            isLoading: true,
            selectedRange: DEFAULT_RANGE,
            rangeFrom: '',
            rangeTo: '',
        };
    },

    computed: {
        availableRanges(): string[] {
            return availableRangeLabels();
        },

        isCustomRange(): boolean {
            return this.selectedRange === CUSTOM_RANGE;
        },

        salesChannelId(): string | null {
            return this.settings.salesChannelId ?? null;
        },

        maxValue(): number {
            return this.rows.reduce((max, row) => Math.max(max, row.value), 0);
        },
    },

    created() {
        this.applySelection(readRangeSelection(this.settings));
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
                this.selectedRange,
                { from: this.rangeFrom, to: this.rangeTo }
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

        applySelection(selection: {
            selectedRange: string;
            rangeFrom: string;
            rangeTo: string;
        }): void {
            this.selectedRange = selection.selectedRange;
            this.rangeFrom = selection.rangeFrom;
            this.rangeTo = selection.rangeTo;
        },

        onRangeUpdate(range: string): void {
            const selection = selectionFromRange(
                range,
                this.rangeFrom,
                this.rangeTo
            );
            this.applySelection(selection);
            // Persisted through the grid so the pick survives a reload.
            this.$emit('update-settings', persistedRangeSettings(selection));
            void this.load();
        },

        onCustomRangeUpdate(bounds: { from: string; to: string }): void {
            const selection = selectionFromRange(
                CUSTOM_RANGE,
                bounds.from,
                bounds.to
            );
            if (
                selection.rangeFrom === this.rangeFrom &&
                selection.rangeTo === this.rangeTo
            ) {
                return;
            }

            this.applySelection(selection);
            this.$emit('update-settings', persistedRangeSettings(selection));
            void this.load();
        },
    },

    watch: {
        salesChannelId(): void {
            void this.load();
        },
    },
});
