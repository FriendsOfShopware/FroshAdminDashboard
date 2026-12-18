import './frosh-analytics-timeseries.scss';
import template from './frosh-analytics-timeseries.html.twig';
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

export interface SeriesPoint {
    x: number;
    y: number;
}

export interface TimeseriesResult {
    series: SeriesPoint[];
    summary: number;
}

/** A fetcher resolves the chart data for a date range / sales channel. */
export type TimeseriesFetcher = (
    fromDate: Date,
    toDate: Date,
    interval: Interval,
    salesChannelId: string | null
) => Promise<TimeseriesResult>;

/**
 * Reusable base for the analytics time-series widgets. Renders the core
 * `sw-chart-card` with its built-in range picker and delegates data loading to
 * the `fetcher` prop, so each concrete widget only supplies its criteria logic.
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
            type: Function as PropType<TimeseriesFetcher>,
            required: true,
        },
        seriesName: {
            type: String,
            required: true,
        },
        chartType: {
            type: String,
            required: false,
            default: 'line',
        },
        // 'money' formats the summary/tooltip as currency, 'number' as plain.
        valueFormat: {
            type: String,
            required: false,
            default: 'number',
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
        series: SeriesPoint[];
        summary: number;
        isLoading: boolean;
        selectedRange: string;
        rangeFrom: string;
        rangeTo: string;
        currentRangeDates: {
            fromDate: Date;
            toDate: Date;
            interval: Interval;
        } | null;
    } {
        return {
            series: [],
            summary: 0,
            isLoading: true,
            selectedRange: DEFAULT_RANGE,
            rangeFrom: '',
            rangeTo: '',
            currentRangeDates: null,
        };
    },

    computed: {
        availableRanges(): string[] {
            return availableRangeLabels();
        },

        isCustomRange(): boolean {
            return this.selectedRange === CUSTOM_RANGE;
        },

        /** sw-chart-card seeds its own select from this index on creation. */
        defaultRangeIndex(): number {
            return Math.max(
                0,
                this.availableRanges.indexOf(this.selectedRange)
            );
        },

        salesChannelId(): string | null {
            return this.settings.salesChannelId ?? null;
        },

        chartSeries(): Array<{ name: string; data: SeriesPoint[] }> {
            return [{ name: this.seriesName, data: this.series }];
        },

        currencyFilter() {
            return Shopware.Filter.getByName('currency');
        },

        systemCurrencyISOCode(): string {
            return Shopware.Context.app.systemCurrencyISOCode ?? 'EUR';
        },

        formattedSummary(): string {
            return this.formatChartValue(this.summary, 2);
        },

        fillEmptyValues(): 'hour' | 'day' {
            return this.currentRangeDates?.interval.interval === 'hour'
                ? 'hour'
                : 'day';
        },

        chartOptions(): Record<string, unknown> {
            return {
                // Apex prints the value on every point for some series; the
                // widgets are too small for that, the tooltip covers it.
                dataLabels: {
                    enabled: false,
                },
                xaxis: {
                    type: 'datetime',
                    min: this.currentRangeDates?.fromDate.getTime(),
                    labels: {
                        datetimeUTC: false,
                    },
                },
                yaxis: {
                    min: 0,
                    labels: {
                        formatter: (value: number) =>
                            this.formatChartValue(value, 0),
                    },
                },
                tooltip: {
                    y: {
                        formatter: (value: number) =>
                            this.formatChartValue(value, 2),
                    },
                },
            };
        },
    },

    created() {
        this.applySelection(readRangeSelection(this.settings));
        void this.load();
    },

    mounted() {
        this.labelRangeSelect();
    },

    methods: {
        formatChartValue(value: number, decimals: number): string {
            const amount = Number.isFinite(value) ? value : 0;

            if (this.valueFormat === 'money') {
                return this.currencyFilter(
                    amount,
                    this.systemCurrencyISOCode,
                    decimals
                );
            }

            const factor = 10 ** decimals;
            return new Intl.NumberFormat().format(
                Math.round(amount * factor) / factor
            );
        },

        /**
         * The core sw-chart-card renders an unlabelled range picker: a native
         * <select> up to Shopware 6.7.13, an mt-select text input from 6.7.14
         * on (and the select variant appears only after it stops loading). We
         * don't own that markup, so poll briefly and add an aria-label for a11y
         * (axe: select-name / label).
         */
        labelRangeSelect(attempt = 0): void {
            const control = this.$el?.querySelector?.(
                'select, .mt-select-selection-list__input'
            );
            if (control) {
                if (!control.getAttribute('aria-label')) {
                    control.setAttribute(
                        'aria-label',
                        this.$tc('frosh-admin-dashboard.analytics.rangeLabel')
                    );
                }
                return;
            }
            if (attempt < 20) {
                window.setTimeout(
                    () => this.labelRangeSelect(attempt + 1),
                    150
                );
            }
        },

        async load(): Promise<void> {
            if (
                !this.acl.can('order.viewer') &&
                !this.acl.can('customer.viewer')
            ) {
                this.isLoading = false;
                return;
            }

            this.isLoading = true;
            const { fromDate, toDate, interval } = rangeDates(
                this.selectedRange,
                { from: this.rangeFrom, to: this.rangeTo }
            );
            this.currentRangeDates = { fromDate, toDate, interval };

            try {
                const result = await this.fetcher(
                    fromDate,
                    toDate,
                    interval,
                    this.salesChannelId
                );
                this.series = result.series;
                this.summary = result.summary;
            } catch {
                this.series = [];
                this.summary = 0;
            } finally {
                this.isLoading = false;
                // The range <select> only renders once loading stops.
                this.$nextTick(() => this.labelRangeSelect());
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
