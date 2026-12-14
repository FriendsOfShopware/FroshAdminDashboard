import { describe, expect, it } from 'vitest';
import {
    CANCELLED_ORDER_STATE,
    baseOrderCriteria,
    excludeCancelledOrders,
} from '../../src/widget/analytics/_common/order-criteria';

interface Filter {
    type: string;
    field?: string;
    value?: unknown;
    operator?: string;
    queries?: Filter[];
}

function excludesCancelled(
    criteria: { filters: Filter[] },
    field: string
): boolean {
    return criteria.filters.some(
        (filter) =>
            filter.type === 'not' &&
            filter.operator === 'AND' &&
            (filter.queries ?? []).some(
                (query) =>
                    query.type === 'equals' &&
                    query.field === field &&
                    query.value === CANCELLED_ORDER_STATE
            )
    );
}

describe('sales order criteria', () => {
    it('excludes cancelled orders from sales aggregations', () => {
        const criteria = baseOrderCriteria('channel-1');

        expect(
            excludesCancelled(criteria, 'stateMachineState.technicalName')
        ).toBe(true);
        expect(criteria.filters).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    type: 'equals',
                    field: 'salesChannelId',
                    value: 'channel-1',
                }),
            ])
        );
    });

    it('keeps cancelled orders when the caller opts in (GMV)', () => {
        const criteria = baseOrderCriteria(null, { includeCancelled: true });

        expect(criteria.filters).toEqual([]);
    });

    it('excludes cancelled orders on line-item queries through the order state', () => {
        const { Criteria } = Shopware.Data;
        const criteria = new Criteria(1, 1);

        excludeCancelledOrders(
            criteria,
            'order.stateMachineState.technicalName'
        );

        expect(
            excludesCancelled(criteria, 'order.stateMachineState.technicalName')
        ).toBe(true);
    });
});
