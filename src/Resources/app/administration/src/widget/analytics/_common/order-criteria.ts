/**
 * Order-aggregation criteria helpers for the analytics widgets. The native
 * admin `Criteria` exposes the full DAL aggregation API (histogram / terms /
 * sum / count), which these helpers compose.
 */

import type { Interval } from './interval';
import { histogramField } from './interval';

const { Criteria } = Shopware.Data;

type Aggregation = ReturnType<typeof Criteria.sum>;

/** The admin user's IANA timezone (defaults to UTC) — used to bucket histograms by local days. */
export function userTimeZone(): string {
    return (
        (Shopware.Store.get('session').currentUser?.timeZone as string) ?? 'UTC'
    );
}

/**
 * Format a real instant as the UTC datetime string the DAL range filter expects
 * (`Y-m-d H:i:s`). The input `Date` must encode the true instant (e.g. a plain
 * `new Date()`); never a value from `dateWithUserTimezone()`, which shifts the
 * instant by the user's offset and would undercount the most recent records.
 */
export function toStorageDateTime(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Calendar date (`Y-m-d`) of a local instant, for date-only DAL fields such as
 * `order.orderDate`. The local calendar date is what an admin picks in the
 * custom range; the UTC date of that instant can fall on the previous or next
 * day and would shift the filter.
 */
export function toStorageDateOnly(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

/** Order-state technical name Shopware uses for a cancelled order. */
export const CANCELLED_ORDER_STATE = 'cancelled';

/**
 * Leave cancelled orders out of a sales aggregation.
 *
 * The filter targets the order state (`order.state`), which is a to-one
 * association. A historical cancelled payment on an order that was later paid
 * does not match. This is the same cut the core dashboard order-amount query
 * makes: a cancelled order is omitted even when its payment is still paid.
 *
 * `stateField` is `stateMachineState.technicalName` on the order entity and
 * `order.stateMachineState.technicalName` on line items.
 */
export function excludeCancelledOrders(
    criteria: InstanceType<typeof Criteria>,
    stateField = 'stateMachineState.technicalName'
): InstanceType<typeof Criteria> {
    criteria.addFilter(
        Criteria.not('AND', [
            Criteria.equals(stateField, CANCELLED_ORDER_STATE),
        ])
    );

    return criteria;
}

export function baseOrderCriteria(
    salesChannelId?: string | null,
    options?: { includeCancelled?: boolean }
): InstanceType<typeof Criteria> {
    const criteria = new Criteria(1, 1);
    criteria.setTotalCountMode(0);

    if (salesChannelId) {
        criteria.addFilter(Criteria.equals('salesChannelId', salesChannelId));
    }

    // GMV follows Shopware's turnover definition and still counts cancelled orders.
    if (!options?.includeCancelled) {
        excludeCancelledOrders(criteria);
    }

    return criteria;
}

/**
 * Shopware Commercial's TurnoverCollector skips SaaS test orders
 * (`custom_fields.saas_test_order = true`). Missing / null is kept.
 */
export function excludeSaasTestOrders(
    criteria: InstanceType<typeof Criteria>
): InstanceType<typeof Criteria> {
    // DAL stores/compares the JSON boolean as the string "true". A real boolean
    // `true` does not match, so test orders would be counted as GMV.
    criteria.addFilter(
        Criteria.not('AND', [
            Criteria.equals('customFields.saas_test_order', 'true'),
        ])
    );

    return criteria;
}

export function dateRangeFilter(
    fromDate: Date,
    toDate: Date
): ReturnType<typeof Criteria.range> {
    return Criteria.range('orderDate', {
        gte: toStorageDateOnly(fromDate),
        lte: toStorageDateOnly(toDate),
    });
}

/** Histogram over the order date, with a nested aggregation. Bucketed by the user's timezone. */
export function groupedByDateHistogram(
    interval: Interval,
    nested: Aggregation
): ReturnType<typeof Criteria.histogram> {
    return Criteria.histogram(
        'groupedByDate',
        histogramField(interval, 'orderDateTime', 'orderDate'),
        interval.interval,
        interval.format,
        nested,
        userTimeZone()
    );
}

/** Terms(currencyFactor) -> histogram(date) -> nested, used to normalise multi-currency sums. */
export function groupedByCurrencyFactorHistogram(
    interval: Interval,
    nested: Aggregation,
    bucketName: string
): ReturnType<typeof Criteria.terms> {
    return Criteria.terms(
        bucketName,
        'currencyFactor',
        null,
        null,
        Criteria.histogram(
            'orderDate',
            histogramField(interval, 'orderDateTime', 'orderDate'),
            interval.interval,
            interval.format,
            nested,
            userTimeZone()
        )
    );
}

export function parseCurrencyFactor(value: string | number): number | null {
    const factor = Number(value);

    return Number.isFinite(factor) && factor > 0 ? factor : null;
}

/**
 * Snap a currency amount to 2 decimal places. Dividing DAL sums by
 * `currencyFactor` produces IEEE-754 leftovers such as `99.000999`.
 */
export function roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Convert a raw order amount into the system currency and round to cents. */
export function normaliseAmount(sum: number, factor: number): number {
    return roundMoney(sum / factor);
}
