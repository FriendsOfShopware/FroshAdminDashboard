import './frosh-analytics-custom-range.scss';
import template from './frosh-analytics-custom-range.html.twig';
import {
    normalizeCustomBounds,
    parseDateOnly,
} from '../../_common/ranges';

/**
 * From / to date fields for the analytics "Custom range" option. Emits a
 * normalised inclusive pair; empty or impossible dates are ignored.
 */
export default Shopware.Component.wrapComponentConfig({
    template,

    emits: ['update'],

    props: {
        from: {
            type: String,
            required: true,
        },
        to: {
            type: String,
            required: true,
        },
    },

    methods: {
        onBoundInput(which: 'from' | 'to', event: Event): void {
            const input = event.target as HTMLInputElement;
            const value = input.value;
            if (!parseDateOnly(value)) {
                input.value = which === 'from' ? this.from : this.to;
                return;
            }

            const from = which === 'from' ? value : this.from;
            const to = which === 'to' ? value : this.to;
            this.$emit('update', normalizeCustomBounds(from, to));
        },
    },
});
