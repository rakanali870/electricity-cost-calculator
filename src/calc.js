// Pure math + CSV helpers (no React), so they are easy to check on their own.

export const DAYS_PER_MONTH = 30
export const DAYS_PER_YEAR = 365

// Any input value -> a finite number that is never negative
const nonNegative = (v) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

const round = (n, places) => Number(n.toFixed(places))

// Watts to 2 decimals: hides float noise (120 × 1.1 = 132.00000000000003)
// while keeping small loads such as 120 V × 0.04 A = 4.8 W.
export const cleanWatts = (watts) => round(nonNegative(watts), 2)

// Watts = Volts × Amps
export const wattsFromVoltsAmps = (volts, amps) => cleanWatts(nonNegative(volts) * nonNegative(amps))

// The core formula: (Watts × Hours / 1000) × Rate
export function costs(item, rate) {
  const watts = item.watts[item.mode] ?? 0
  const kwhPerDay = (watts * item.hours) / 1000
  const daily = kwhPerDay * rate
  return {
    currentWatts: watts,
    kwhPerDay,
    daily,
    monthly: daily * DAYS_PER_MONTH,
    yearly: daily * DAYS_PER_YEAR,
  }
}

// Money saved by cutting `hours` per day at `watts`, and how long the plug takes to pay off.
// `months` is null when nothing is saved (it never pays off).
export function plugPayback({ watts, hours, cost, rate }) {
  const hoursCut = Math.min(24, nonNegative(hours))
  const kwhPerMonth = (nonNegative(watts) * hoursCut * DAYS_PER_MONTH) / 1000
  const monthly = kwhPerMonth * nonNegative(rate)
  return { kwhPerMonth, monthly, months: monthly > 0 ? nonNegative(cost) / monthly : null }
}

function csvCell(value) {
  if (typeof value === 'number') return String(value)
  let s = String(value ?? '')
  // Stop spreadsheets from running a name like "=1+1" as a formula
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows, totals, rate, modeLabels) {
  const kwhTotal = rows.reduce((sum, r) => sum + r.kwhPerDay, 0)
  const lines = [
    ['Appliance', 'Mode', 'Watts', 'Hours per day', 'Rate ($/kWh)', 'kWh per day', 'Daily cost ($)', 'Monthly cost ($)', 'Yearly cost ($)'],
    ...rows.map((r) => [
      r.name, modeLabels[r.mode], r.currentWatts, r.hours, rate,
      round(r.kwhPerDay, 3), round(r.daily, 2), round(r.monthly, 2), round(r.yearly, 2),
    ]),
    ['Total', '', '', '', rate, round(kwhTotal, 3), round(totals.daily, 2), round(totals.monthly, 2), round(totals.yearly, 2)],
  ]
  return lines.map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
