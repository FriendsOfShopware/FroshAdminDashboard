import { mountShopwareComponent } from '@friendsofshopware/vitest-shopware-admin-bridge/test-utils';
import { describe, expect, it, vi } from 'vitest';
import '../../src/main';

const fetcher = vi.fn(async () => ({ series: [], summary: 0 }));

function mountTimeseries(chartCardTemplate: string) {
    return mountShopwareComponent('frosh-analytics-timeseries', {
        props: {
            fetcher,
            seriesName: 'Sales',
        },
        global: {
            mocks: { $tc: (key: string) => key },
            stubs: {
                'sw-chart-card': { template: chartCardTemplate },
            },
        },
    });
}

describe('frosh-analytics-timeseries', () => {
    it('labels the native range select rendered by sw-chart-card (Shopware <= 6.7.13)', async () => {
        const wrapper = await mountTimeseries(
            '<div class="sw-chart-card"><select /></div>'
        );

        expect(wrapper.get('select').attributes('aria-label')).toBe(
            'frosh-admin-dashboard.analytics.rangeLabel'
        );
    });

    it('labels the mt-select range input rendered by sw-chart-card (Shopware >= 6.7.14)', async () => {
        const wrapper = await mountTimeseries(
            '<div class="sw-chart-card"><input class="mt-select-selection-list__input" /></div>'
        );

        expect(
            wrapper
                .get('.mt-select-selection-list__input')
                .attributes('aria-label')
        ).toBe('frosh-admin-dashboard.analytics.rangeLabel');
    });

    it('offers a custom range and hides the date fields until it is selected', async () => {
        fetcher.mockClear();
        const wrapper = await mountTimeseries(
            '<div class="sw-chart-card"><select /></div>'
        );

        expect(wrapper.vm.availableRanges).toContain('custom');
        expect(wrapper.find('input[type="date"]').exists()).toBe(false);

        await wrapper.vm.onRangeUpdate('custom');

        const inputs = wrapper.findAll('input[type="date"]');
        expect(inputs).toHaveLength(2);
        const emitted = wrapper.emitted('update-settings')?.at(-1)?.[0] as {
            range: string;
            rangeFrom: string;
            rangeTo: string;
        };
        expect(emitted.range).toBe('custom');
        expect(emitted.rangeFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(emitted.rangeTo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(emitted.rangeFrom <= emitted.rangeTo).toBe(true);
    });

    it('loads and persists an inclusive custom from/to date', async () => {
        fetcher.mockClear();
        const wrapper = await mountShopwareComponent(
            'frosh-analytics-timeseries',
            {
                props: {
                    fetcher,
                    seriesName: 'Sales',
                    settings: {
                        range: 'custom',
                        rangeFrom: '2026-01-01',
                        rangeTo: '2026-01-31',
                    },
                },
                global: {
                    mocks: { $tc: (key: string) => key },
                    stubs: {
                        'sw-chart-card': {
                            template:
                                '<div class="sw-chart-card"><select /></div>',
                        },
                    },
                },
            }
        );

        const inputs = wrapper.findAll('input[type="date"]');
        expect(inputs[0].element.value).toBe('2026-01-01');
        expect(inputs[1].element.value).toBe('2026-01-31');
        expect(fetcher).toHaveBeenCalledWith(
            new Date(2026, 0, 1, 0, 0, 0, 0),
            new Date(2026, 0, 31, 23, 59, 59, 999),
            expect.objectContaining({ interval: 'day' }),
            null
        );

        await inputs[1].setValue('2026-02-15');
        await inputs[1].trigger('change');

        expect(wrapper.emitted('update-settings')?.at(-1)?.[0]).toEqual({
            range: 'custom',
            rangeFrom: '2026-01-01',
            rangeTo: '2026-02-15',
        });
    });
});
