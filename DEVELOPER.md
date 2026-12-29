# Developer guide

How the Frosh Admin Dashboard works internally, and how to extend it from your
own plugin.

## Architecture

| Concern | Location |
| --- | --- |
| Replaces the dashboard page | `module/frosh-admin-dashboard/index.ts` — a `routeMiddleware` swaps the component of the core `sw.dashboard.index` route for `frosh-dashboard-index`. Route name, navigation entry and ACL stay untouched. |
| The board / drag & drop | `component/frosh-dashboard-grid` — native HTML5 drag-and-drop, edit mode, add/remove/resize. |
| Widget chrome | `component/frosh-dashboard-widget` — header, drag handle and controls around each widget body. |
| Widget catalogue | `core/widget-registry.ts` — a singleton registry of available widgets and groups. |
| Persistence | `core/dashboard-layout.service.ts` — reads/writes the layout via `userConfigService` (`user_config` row, key `frosh-admin-dashboard.layout`). On plugin uninstall (without “keep user data”), these rows are deleted. |
| Built-in widgets | `widget/` — recent orders, recent registrations, B2B group requests and pending reviews (last N records, filterable by sales channel; group requests has inline accept/decline, pending reviews has inline approve/decline-with-confirmation), quick links, notes, tasks, and 13 analytics widgets under `widget/analytics/` (GMV is a yearly/rolling table; the others sit on the `frosh-analytics-timeseries` / `frosh-analytics-breakdown` base — they fetch via native DAL criteria, no core component extension). Order aggregations skip orders in the order state `cancelled`. GMV is the exception and still counts them, matching Shopware turnover. |
| Analytics base components | `widget/analytics/_base/` — `frosh-analytics-timeseries` (line/area chart + range picker) and `frosh-analytics-breakdown` (ranked top-N list). The picker includes the preset windows plus **Custom range**, an inclusive local from/to date stored as `range: "custom"`, `rangeFrom` and `rangeTo` (`YYYY-MM-DD`). Each concrete chart supplies only a `fetcher` with its DAL criteria; helpers live in `widget/analytics/_common/`. |

The stored layout (per user) looks like:

```json
{
    "frosh-admin-dashboard.layout": [
        { "uid": "frosh-widget-orders-ab12", "widgetId": "frosh-widget-orders", "size": "medium", "settings": {} },
        { "uid": "frosh-widget-notes-cd34",      "widgetId": "frosh-widget-notes",      "size": "medium", "settings": { "text": "..." } }
    ]
}
```

## Adding your own widget (from any plugin)

The registry is exposed under `Shopware.FroshDashboard`, so any other plugin can
contribute widgets:

```js
// 1. Register the component that renders the widget body.
//    It receives `settings` and `editing` props and may emit `update-settings`.
Shopware.Component.register('acme-sales-widget', () => import('./acme-sales-widget'));

// 2. Add it to the dashboard registry.
Shopware.FroshDashboard.registerWidget({
    id: 'acme-sales-widget',
    label: 'acme.dashboard.salesWidget.label', // snippet key
    icon: 'regular-chart-bar',
    component: 'acme-sales-widget',
    defaultSize: 'medium',                      // small | medium | large | full
    supportedSizes: ['medium', 'large'],        // sizes offered in the resize picker
    group: 'analytics',                         // picker section (see "Groups")
    acl: ['order.viewer'],                      // required privileges (see "Permissions")
    // unique: true,                            // allow only one placement
    settings: [                                 // generic, schema-driven config UI
        { name: 'currency', type: 'select', label: 'acme.dashboard.salesWidget.currency',
          default: 'EUR', options: [{ value: 'EUR', label: 'EUR' }, { value: 'USD', label: 'USD' }] },
        { name: 'compact', type: 'switch', label: 'acme.dashboard.salesWidget.compact', default: false },
    ],
});
```

The widget then appears in the "Add widget" picker.

## Groups

The picker lists widgets under group headings. Built-in groups are `analytics`
and `productivity` (uncategorised widgets fall back to `other`). Assign a widget
to a group with the `group` field. Register your own group — groups sort by
`position`, and empty groups are hidden:

```js
Shopware.FroshDashboard.registerGroup({
    id: 'acme',
    label: 'acme.dashboard.group.label', // snippet key
    position: 30,                         // lower sorts first (default 100)
});
```

## Permissions

Declare the ACL privileges a widget needs with `acl: ['order.viewer', …]`. The
check uses the admin `acl` service (admins always pass). Widgets the user lacks
access to are **not hidden** — they appear greyed-out and disabled in the picker
with a tooltip listing the missing privileges, and a placed widget whose access
was later revoked renders a "missing permissions" notice instead of its body.
Inaccessible widgets are also skipped when seeding the first-run default layout.

## Per-widget configuration

There are two ways a widget owns persisted state, both stored in the
placement's `settings` object in `user_config`:

- **Declarative (recommended)** — list `settings` fields in the registry entry.
  The grid then shows a **gear icon** that opens a generic settings modal built
  from your schema. Supported field types: `text`, `textarea`, `number`,
  `switch`, `select`, `colorpicker`, and `entity` (an `sw-entity-single-select`
  bound to any DAL entity via the field's `entity` property, e.g.
  `sales_channel` — see `widget/frosh-widget-recent-orders`). Defaults are
  applied on placement. The widget reads the values from its `settings` prop
  (see `widget/frosh-widget-notes`).
- **Inline** — the widget edits itself and emits `update-settings` with a
  partial settings object that is merged and persisted (see `widget/frosh-widget-notes`,
  which combines an inline notepad with a declarative accent-colour setting).

## Sizes / resizing

`supportedSizes` is the opt-in list of column spans a widget allows. In edit
mode the resize control shows a **size picker** limited to those sizes (hidden
entirely when only one size is supported, e.g. the full-width statistics widget).
Omitting `supportedSizes` defaults to all four (`small`, `medium`, `large`,
`full`). `defaultSize` must be one of the supported sizes — otherwise it falls
back to the first supported size.

## Tests

Administration unit tests are colocated under
`src/Resources/app/administration/test/`. They use
`@friendsofshopware/vitest-shopware-admin-bridge`, which discovers and boots
the real Shopware 6 Administration and configures Vitest, Twig and Vue Test
Utils. The plugin must be located in a Shopware checkout with the
Administration npm dependencies installed. The bridge is installed from npm and
locked through the Administration package lock. From the Administration
extension directory, run:

```bash
npm ci
npm run test:unit
```

Use the bridge's `mountShopwareComponent()` helper for component tests so the
runtime configuration is built through Shopware's component and Twig factories
before Vue Test Utils mounts it.

End-to-end Playwright tests live in `tests/` and use the official
[`@shopware-ag/acceptance-test-suite`](https://www.npmjs.com/package/@shopware-ag/acceptance-test-suite)
(logged-in `AdminPage` fixture). The runner attaches `playwright-core` to
Lightpanda over CDP, so CI does not install Chrome. They cover smoke + widget placement: the grid
replaces the core dashboard and renders without console errors, edit mode and the
add-widget picker work, and adding/removing a widget persists. A separate
`e2e/accessibility.spec.ts` runs axe-core (WCAG 2 A/AA) over the grid and fails
on any serious/critical violation. See `tests/README.md` for setup and `npm test`.

The page object (`tests/pages/dashboard.page.ts`) prefers role/name locators
(`getByRole`) over CSS, which keeps the tests aligned with the accessibility tree.

## Accessibility

The widget markup is built to be screen-reader friendly:

- Each placed widget is a labelled region (`<section role="group" aria-labelledby>`),
  and its title is an `<h2>` — so users can navigate widget-to-widget by heading.
- Icon-only controls (approve/decline, configure/resize/remove, add task, the
  breakdown range picker) carry an `aria-label`; their decorative icons are
  `aria-hidden`.
- The core `sw-chart-card` range `<select>` is labelled at runtime by the
  time-series base component (it has no label prop of its own).
- The custom-range date fields have visible "From" / "To" labels.

Verified with axe-core: zero violations in view mode. (One borderline
`color-contrast` warning remains on the core `mt-button--primary` — 4.4:1 vs the
4.5:1 target — which comes from the Meteor component library, not this plugin.)

## Store screenshots

The store assets in `src/Resources/store/` are generated by the scripts in
`screenshots/` — see `screenshots/README.md`. They drive a local Chrome over CDP
(no Playwright browser download needed): `capture.mjs` takes the raw admin
captures, `marketing.mjs` wraps them with the branded headline overlays.
