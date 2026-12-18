import { mountShopwareComponent } from '@friendsofshopware/vitest-shopware-admin-bridge/test-utils';
import { describe, expect, it, vi } from 'vitest';
import '../../src/main';

const fetcher = vi.fn(async () => []);

describe('frosh-analytics-breakdown', () => {
    it('lists a custom range and persists the chosen dates', async () => {
        fetcher.mockClear();
        const wrapper = await mountShopwareComponent(
            'frosh-analytics-breakdown',
            {
                props: {
                    fetcher,
                    settings: {
                        range: 'custom',
                        rangeFrom: '2026-03-01',
                        rangeTo: '2026-03-10',
                    },
                },
                global: {
                    mocks: { $tc: (key: string) => key },
                    stubs: {
                        'sw-context-button': {
                            template:
                                '<div><slot name="button" /><slot /></div>',
                        },
                        'sw-context-menu-item': {
                            template:
                                '<button class="range-option" @click="$emit(\'click\')"><slot /></button>',
                        },
                        'mt-icon': true,
                        'sw-loader': true,
                    },
                },
            }
        );

        const options = wrapper.findAll('.range-option');
        expect(options.at(-1)?.text()).toBe(
            'frosh-admin-dashboard.analytics.range.custom'
        );
        expect(wrapper.get('input[type="date"]').element.value).toBe(
            '2026-03-01'
        );
        expect(fetcher).toHaveBeenCalledWith(
            new Date(2026, 2, 1, 0, 0, 0, 0),
            new Date(2026, 2, 10, 23, 59, 59, 999),
            expect.objectContaining({ interval: 'day' }),
            null
        );

        const preset = options.find(
            (option) =>
                option.text() ===
                'frosh-admin-dashboard.analytics.range.30Days'
        );
        await preset?.trigger('click');

        expect(wrapper.emitted('update-settings')?.at(-1)?.[0]).toEqual({
            range: '30Days',
        });
        expect(wrapper.find('input[type="date"]').exists()).toBe(false);
    });
});
