# Sustainable Mobility Model

## Captured measurements

The sustainability workspace records motorcycle powertrain type and optional
battery capacity, health, and charging notes. A measured energy-use entry
contains the source, unit, quantity used since the previous verified odometer,
and the new odometer reading. The database locks the motorcycle, rejects
non-increasing readings, derives interval distance, inserts odometer history,
and advances the motorcycle's current reading atomically.

Consumption is calculated as:

`sum(energy quantity used) / sum(verified interval distance) * 100`

Rows are grouped by motorcycle, calendar month, energy source, and unit. This
avoids combining litres and kWh or attributing a hybrid motorcycle's different
energy sources to one measure.

## Emissions

No emission factor is seeded or silently assumed. A fleet manager may add a
factor only with a source description, effective date, and optional HTTP(S)
citation. The reporting view selects the latest factor effective on each
energy-use date. If any record in a grouped report has no effective factor,
the group's estimated emissions remain unavailable rather than showing an
understated partial sum.

`estimated kg CO2e = measured energy quantity * configured kg CO2e per unit`

Values are estimates, not verified lifecycle assessments. Factors need
independent review for geography, source, grid mix, and scope before external
reporting. The product does not claim that any motorcycle or the fleet is
carbon-neutral.

## Downtime and initiatives

Downtime periods are explicitly opened and closed by fleet managers. Only one
open downtime period is permitted per motorcycle; elapsed days are calculated
from the recorded start/end timestamps. Sustainable initiatives are tracked
separately from financial transactions and do not imply verified savings.

## Limits

- Route and trip efficiency are not calculated; there is no verified route or
  mapping integration.
- Energy quantity is an operator-entered measurement, not an automatic sensor
  reading. Consumption is only as accurate as the entered quantities and
  odometer intervals.
- Environmental data does not post to the financial ledger. A separately
  verified expense remains in the financial workflow.
- Battery and electric charging fields are optional; no battery telemetry or
  charger integration is represented.

Migration `202612260001_sustainable_mobility.sql` adds the schema and reports.
`supabase/tests/sustainable_mobility.test.sql` covers interval distance,
consumption, factor provenance behavior, odometer advancement, and outsider
access. Apply the migration and run database tests before operational use.
