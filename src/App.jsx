import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer, LabelList,
} from 'recharts'
import { PRESETS, MODES, MODE_LABELS } from './presets'
import { cleanWatts, costs, plugPayback, toCsv, wattsFromVoltsAmps } from './calc'
import { scanLabel } from './scanLabel'

const STORAGE_KEY = 'appliance-calculator-v1'
const DEFAULT_RATE = 0.16
// watts: null means "use the appliance's own idle wattage"
const DEFAULT_PLUG = { itemId: null, hours: 8, cost: 15, watts: null }

// ---------- helpers ----------
function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // storage blocked or corrupted — just start fresh
  }
  return null
}

const money = (n) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

const newId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()))

function downloadCsv(csv) {
  // The leading BOM makes Excel read accents and symbols correctly
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'appliance-costs.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------- main app ----------
export default function App() {
  const saved = useMemo(loadSaved, [])
  const [rate, setRate] = useState(saved?.rate ?? DEFAULT_RATE)
  const [items, setItems] = useState(saved?.items ?? [])
  const [plug, setPlug] = useState({ ...DEFAULT_PLUG, ...saved?.plug })
  const [formKey, setFormKey] = useState(0) // changing it clears the custom form

  // Auto-save to localStorage whenever something changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ rate, items, plug }))
    } catch {
      // ignore (private mode etc.)
    }
  }, [rate, items, plug])

  const safeRate = Number.isFinite(Number(rate)) && Number(rate) >= 0 ? Number(rate) : 0

  const rows = useMemo(
    () => items.map((it) => ({ ...it, ...costs(it, safeRate) })),
    [items, safeRate]
  )

  const totals = rows.reduce(
    (t, r) => ({ daily: t.daily + r.daily, monthly: t.monthly + r.monthly, yearly: t.yearly + r.yearly }),
    { daily: 0, monthly: 0, yearly: 0 }
  )

  const ranked = [...rows].sort((a, b) => b.monthly - a.monthly)
  const hog = ranked.length && ranked[0].monthly > 0 ? ranked[0] : null

  const addItem = (data) => setItems((prev) => [...prev, { id: newId(), ...data }])
  const updateItem = (id, patch) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  const removeItem = (id) => setItems((prev) => prev.filter((it) => it.id !== id))

  const resetAll = () => {
    if (!confirm('Reset to defaults? This removes all your appliances and restores the default rate and plug settings.')) return
    setRate(DEFAULT_RATE)
    setItems([])
    setPlug(DEFAULT_PLUG)
    setFormKey((k) => k + 1)
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          ⚡ Home Appliance Electricity Cost Calculator
        </h1>
        <p className="mt-2 text-stone-600 dark:text-stone-400">
          Add your appliances and see what they really cost you per day, month, and year.
        </p>
        <div className="mt-4 flex flex-col gap-2 min-[400px]:flex-row">
          <button
            type="button"
            disabled={rows.length === 0}
            title={rows.length === 0 ? 'Add an appliance first' : undefined}
            onClick={() => downloadCsv(toCsv(rows, totals, safeRate, MODE_LABELS))}
            className={secondaryBtnCls}
          >
            Export CSV
          </button>
          <button type="button" onClick={resetAll} className={secondaryBtnCls}>
            Reset to Defaults
          </button>
        </div>
      </header>

      <RateInput rate={rate} setRate={setRate} />

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <PresetGrid onAdd={addItem} />
          <CustomForm key={formKey} onAdd={addItem} />
        </div>
        <div className="lg:col-span-2">
          <Summary totals={totals} hog={hog} count={rows.length} />
        </div>
      </div>

      <ApplianceList
        rows={rows}
        hogId={hog?.id}
        onUpdate={updateItem}
        onRemove={removeItem}
        onClear={() => setItems([])}
      />

      <SmartPlug rows={rows} rate={safeRate} plug={plug} setPlug={setPlug} />

      <HogChart ranked={ranked} hogId={hog?.id} />

      <footer className="mt-10 text-center text-xs text-stone-500 dark:text-stone-400">
        Monthly = 30 days · Yearly = 365 days · Cost = (Watts × Hours ÷ 1000) × Rate. Wattages are estimates.
      </footer>
    </div>
  )
}

// ---------- shared UI bits ----------
function Card({ title, subtitle, children, right }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900">
      {(title || right) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

const inputCls =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-stone-700 dark:bg-stone-950'

const secondaryBtnCls =
  'rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800'

function ModeToggle({ value, onChange, size = 'md' }) {
  const pad = size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm'
  return (
    <div className="inline-flex rounded-lg border border-stone-300 p-0.5 dark:border-stone-700" role="group">
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          aria-pressed={value === m}
          className={`${pad} rounded-md font-medium transition ${
            value === m
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
              : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'
          }`}
        >
          {MODE_LABELS[m]}
        </button>
      ))}
    </div>
  )
}

// ---------- 1. electricity rate ----------
function RateInput({ rate, setRate }) {
  return (
    <Card>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <label htmlFor="rate" className="text-lg font-semibold">Your electricity rate</label>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Find it on your power bill (US average is about $0.16/kWh).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xl font-semibold text-stone-500 dark:text-stone-400">$</span>
          <input
            id="rate"
            type="number"
            min="0"
            step="0.01"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className={`${inputCls} w-32 text-lg font-semibold`}
          />
          <span className="whitespace-nowrap text-sm text-stone-500 dark:text-stone-400">/ kWh</span>
        </div>
      </div>
    </Card>
  )
}

// ---------- 2. quick-add presets ----------
function PresetGrid({ onAdd }) {
  return (
    <Card title="Quick add" subtitle="Tap an appliance to add it with typical settings.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() =>
              onAdd({ name: p.name, icon: p.icon, watts: { ...p.watts }, hours: p.hours, mode: 'typical' })
            }
            className="group flex flex-col items-start rounded-xl border border-stone-200 p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md dark:border-stone-800 dark:hover:border-blue-500"
          >
            <span className="text-2xl" aria-hidden>{p.icon}</span>
            <span className="mt-1 text-sm font-medium">{p.name}</span>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {p.watts.idle}–{p.watts.max} W
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}

// ---------- 3. custom appliance form ----------
function CustomForm({ onAdd }) {
  const [name, setName] = useState('')
  const [inputType, setInputType] = useState('watts') // 'watts' | 'va'
  const [watts, setWatts] = useState('')
  const [volts, setVolts] = useState('120')
  const [amps, setAmps] = useState('')
  const [hours, setHours] = useState('1')
  const [mode, setMode] = useState('typical')
  const [error, setError] = useState('')

  // Uses what the label shows; anything it doesn't show goes back to its starting value
  const fillFromLabel = (label) => {
    if (label.name) setName(label.name)
    if (label.volts || label.amps || label.watts) {
      setVolts(String(label.volts ?? 120))
      setAmps(String(label.amps ?? ''))
      setWatts(String(label.watts ?? ''))
      setInputType(label.watts || !label.amps ? 'watts' : 'va')
    }
    setError('')
  }

  const computedWatts = inputType === 'watts' ? cleanWatts(watts) : wattsFromVoltsAmps(volts, amps)

  const submit = (e) => {
    e.preventDefault()
    const h = Number(hours)
    if (!name.trim()) return setError('Please give your appliance a name.')
    if (!(computedWatts > 0)) return setError('Please enter a wattage (or volts and amps) above 0.')
    if (!(h >= 0 && h <= 24)) return setError('Hours per day must be between 0 and 24.')

    // A custom appliance starts with the same wattage for every mode;
    // you can fine-tune each mode's wattage later in the list.
    const w = computedWatts
    onAdd({ name: name.trim(), icon: '🔌', watts: { idle: w, typical: w, max: w }, hours: h, mode })
    setName('')
    setWatts('')
    setAmps('')
    setError('')
  }

  return (
    <Card title="Add a custom appliance" subtitle="Check the label on the back or bottom of the device.">
      <form onSubmit={submit} className="space-y-4">
        <LabelScanner onResult={fillFromLabel} />

        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="c-name">Name</label>
          <input id="c-name" className={inputCls} placeholder="e.g. Aquarium heater" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-sm">
            <span className="font-medium">Power:</span>
            <button
              type="button"
              onClick={() => setInputType('watts')}
              className={`rounded-md px-2 py-0.5 ${inputType === 'watts' ? 'bg-blue-600 text-white' : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'}`}
            >
              I know the Watts
            </button>
            <button
              type="button"
              onClick={() => setInputType('va')}
              className={`rounded-md px-2 py-0.5 ${inputType === 'va' ? 'bg-blue-600 text-white' : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'}`}
            >
              Volts × Amps
            </button>
          </div>

          {inputType === 'watts' ? (
            <input type="number" min="0" step="any" className={inputCls} placeholder="Watts" value={watts} onChange={(e) => setWatts(e.target.value)} aria-label="Watts" />
          ) : (
            <div className="flex items-center gap-2">
              <input type="number" min="0" step="any" className={inputCls} placeholder="Volts" value={volts} onChange={(e) => setVolts(e.target.value)} aria-label="Volts" />
              <span className="text-stone-500 dark:text-stone-400">×</span>
              <input type="number" min="0" step="any" className={inputCls} placeholder="Amps" value={amps} onChange={(e) => setAmps(e.target.value)} aria-label="Amps" />
              <span className="whitespace-nowrap text-sm font-semibold text-stone-600 dark:text-stone-300">
                = {computedWatts} W
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="c-hours">Hours used per day</label>
            <input id="c-hours" type="number" min="0" max="24" step="0.25" className={inputCls} value={hours} onChange={(e) => setHours(e.target.value)} />
          </div>
          <div>
            <span className="mb-1 block text-sm font-medium">Usage mode</span>
            <ModeToggle value={mode} onChange={setMode} />
          </div>
        </div>

        {error && <p className="text-sm text-red-600 dark:text-red-400">⚠️ {error}</p>}

        <button type="submit" className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white transition hover:bg-blue-700">
          + Add appliance
        </button>
      </form>
    </Card>
  )
}

// Optional shortcut: read the numbers off a photo of the power label
function LabelScanner({ onResult }) {
  const fileRef = useRef(null)
  const requestRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null) // { ok, text }

  // Drop an unfinished scan if the form goes away (e.g. Reset to Defaults)
  useEffect(() => () => requestRef.current?.abort(), [])

  const onFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = '' // so the same photo can be picked again
    if (!file) return
    const request = new AbortController()
    requestRef.current = request
    setBusy(true)
    setStatus(null)
    try {
      const label = await scanLabel(file, request.signal)
      if (request.signal.aborted) return
      onResult(label)
      const { volts, amps, watts, note } = label
      const found = [volts && `${volts} V`, amps && `${amps} A`, watts && `${watts} W`].filter(Boolean).join(', ')
      setStatus(
        found
          ? { ok: true, text: `Found ${found}. Please check it against the label. ${note}` }
          : { ok: false, text: `No power numbers found. Try a closer, sharper photo. ${note}` }
      )
    } catch (err) {
      if (!request.signal.aborted) setStatus({ ok: false, text: err.message })
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return (
    <div>
      <input ref={fileRef} type="file" accept="image/*" onChange={onFile} className="hidden" aria-label="Power label photo" />
      <button type="button" disabled={busy} onClick={() => fileRef.current.click()} className={`${secondaryBtnCls} w-full`}>
        {busy ? 'Reading label…' : '📷 Scan Power Label Photo'}
      </button>
      <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
        Optional. Your photo is sent to Google Gemini to read the numbers.
      </p>
      <div aria-live="polite">
        {status && (
          <p className={`mt-2 text-sm ${status.ok ? 'text-green-800 dark:text-green-300' : 'text-red-600 dark:text-red-400'}`}>
            {status.ok ? '✅' : '⚠️'} {status.text}
          </p>
        )}
      </div>
    </div>
  )
}

// ---------- 5a. totals + biggest hog ----------
function Summary({ totals, hog, count }) {
  return (
    <div className="space-y-6 lg:sticky lg:top-6">
      <Card title="Your estimated bill" subtitle={`${count} appliance${count === 1 ? '' : 's'} tracked`}>
        <div className="grid grid-cols-3 gap-3 text-center">
          <Stat label="Daily" value={money(totals.daily)} />
          <Stat label="Monthly" value={money(totals.monthly)} big />
          <Stat label="Yearly" value={money(totals.yearly)} big />
        </div>
      </Card>

      <div className="rounded-2xl border border-orange-300 bg-orange-50 p-5 dark:border-orange-900 dark:bg-orange-950/40">
        <p className="text-xs font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-300">
          🐷 Biggest energy hog
        </p>
        {hog ? (
          <>
            <p className="mt-1 text-2xl font-bold">{hog.icon} {hog.name}</p>
            <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">
              {money(hog.monthly)}/month · {money(hog.yearly)}/year
            </p>
            <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
              {hog.currentWatts} W × {hog.hours} h/day · {Math.round((hog.monthly / totals.monthly) * 100)}% of your total
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Add an appliance to find out.</p>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value, big }) {
  return (
    <div className="rounded-xl bg-stone-100 p-3 dark:bg-stone-800">
      <p className="text-xs text-stone-500 dark:text-stone-400">{label}</p>
      <p className={`font-bold tabular-nums ${big ? 'text-lg sm:text-xl' : 'text-base'}`}>{value}</p>
    </div>
  )
}

// ---------- 4. list with live math ----------
function ApplianceList({ rows, hogId, onUpdate, onRemove, onClear }) {
  return (
    <div className="mt-6">
      <Card
        title="Your appliances"
        subtitle="Change hours, mode, or watts — costs update instantly."
        right={
          rows.length > 0 && (
            <button
              type="button"
              onClick={() => confirm('Remove all appliances?') && onClear()}
              className="whitespace-nowrap text-sm text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400"
            >
              Clear all
            </button>
          )
        }
      >
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500 dark:text-stone-400 dark:border-stone-700">
            Nothing here yet. Use <b>Quick add</b> or the custom form above.
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li
                key={r.id}
                className={`rounded-xl border p-4 ${
                  r.id === hogId
                    ? 'border-orange-300 bg-orange-50/60 dark:border-orange-900 dark:bg-orange-950/30'
                    : 'border-stone-200 dark:border-stone-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-2xl" aria-hidden>{r.icon}</span>
                    <span className="truncate font-semibold">{r.name}</span>
                    {r.id === hogId && (
                      <span className="rounded-full bg-orange-200 px-2 py-0.5 text-xs font-semibold text-orange-900 dark:bg-orange-900 dark:text-orange-100">
                        Biggest hog
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(r.id)}
                    className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-red-50 hover:text-red-600 dark:text-stone-400 dark:hover:bg-red-950 dark:hover:text-red-400"
                    aria-label={`Remove ${r.name}`}
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-end gap-4">
                  <div>
                    <span className="mb-1 block text-xs text-stone-500 dark:text-stone-400">Mode</span>
                    <ModeToggle size="sm" value={r.mode} onChange={(m) => onUpdate(r.id, { mode: m })} />
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-xs text-stone-500 dark:text-stone-400">Watts ({MODE_LABELS[r.mode]})</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={r.currentWatts}
                      onChange={(e) =>
                        onUpdate(r.id, { watts: { ...r.watts, [r.mode]: Math.max(0, Number(e.target.value)) } })
                      }
                      className={`${inputCls} w-24 py-1`}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-stone-500 dark:text-stone-400">Hours/day</span>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="0.25"
                      value={r.hours}
                      onChange={(e) =>
                        onUpdate(r.id, { hours: Math.min(24, Math.max(0, Number(e.target.value))) })
                      }
                      className={`${inputCls} w-24 py-1`}
                    />
                  </label>

                  <div className="ml-auto grid grid-cols-3 gap-4 text-right tabular-nums">
                    <Cost label="Daily" value={r.daily} />
                    <Cost label="Monthly" value={r.monthly} />
                    <Cost label="Yearly" value={r.yearly} strong />
                  </div>
                </div>
                <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">{r.kwhPerDay.toFixed(2)} kWh per day</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Cost({ label, value, strong }) {
  return (
    <div>
      <p className="text-xs text-stone-500 dark:text-stone-400">{label}</p>
      <p className={strong ? 'font-bold' : 'font-medium'}>{money(value)}</p>
    </div>
  )
}

// ---------- 5. smart plug / timer payback ----------
function formatPayback(months) {
  const n = Math.max(0.1, Math.round(months * 10) / 10)
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'month' : 'months'}`
}

function SmartPlug({ rows, rate, plug, setPlug }) {
  const item = rows.find((r) => r.id === plug.itemId) ?? rows[0]
  const patch = (p) => setPlug((prev) => ({ ...prev, ...p }))

  // A watts override only belongs to the appliance it was typed for
  const watts = item && plug.itemId === item.id && plug.watts !== null ? plug.watts : item?.watts.idle
  const { kwhPerMonth, monthly, months } = plugPayback({ watts, hours: plug.hours, cost: plug.cost, rate })

  const unusedHours = item && item.mode !== 'idle' ? 24 - item.hours : 24
  const idleLooksWrong = item && Number(watts) > 0 && Number(watts) >= item.watts.typical
  const noteCls = 'mt-3 text-sm text-amber-800 dark:text-amber-300'
  const labelCls = 'mb-1 block text-sm font-medium'

  return (
    <div className="mt-6">
      <Card title="Smart Plug / Timer Payback" subtitle="See what you'd save by cutting power while an appliance sits idle.">
        {!item ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500 dark:border-stone-700 dark:text-stone-400">
            Add an appliance above to see its payback.
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block min-w-0">
                <span className={labelCls}>Appliance</span>
                <select
                  className={inputCls}
                  value={item.id}
                  onChange={(e) => patch({ itemId: e.target.value, watts: null })}
                >
                  {rows.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelCls}>Idle hours cut per day</span>
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.25"
                  className={inputCls}
                  value={plug.hours}
                  onChange={(e) => patch({ hours: Number(e.target.value) > 24 ? 24 : e.target.value })}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Watts while idle</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={inputCls}
                  value={watts}
                  onChange={(e) => patch({ itemId: item.id, watts: e.target.value })}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Smart plug cost ($)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputCls}
                  value={plug.cost}
                  onChange={(e) => patch({ cost: e.target.value })}
                />
              </label>
            </div>

            {idleLooksWrong && (
              <p className={noteCls}>
                This idle wattage is as high as normal use, so savings may be overstated. Enter the watts it draws while idle.
              </p>
            )}
            {Number(plug.hours) > unusedHours && (
              <p className={noteCls}>
                Your list has this running {item.hours} h/day, so some of the hours you're cutting are hours you use it.
              </p>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-live="polite">
              <div className="rounded-xl bg-stone-100 p-4 dark:bg-stone-800">
                <p className="text-sm text-stone-600 dark:text-stone-300">Monthly savings</p>
                <p className="text-2xl font-bold tabular-nums">
                  {monthly > 0 && monthly < 0.005 ? 'Under $0.01' : money(monthly)}
                </p>
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">
                  {kwhPerMonth.toFixed(2)} kWh/month × ${rate}/kWh
                </p>
              </div>
              <div className="rounded-xl border border-green-300 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950/40">
                {months === null ? (
                  <p className="font-semibold">No savings yet, so the plug won't pay for itself.</p>
                ) : months === 0 ? (
                  <p className="text-xl font-bold text-green-800 dark:text-green-300">Pays for itself right away</p>
                ) : (
                  <>
                    <p className="text-xl font-bold text-green-800 dark:text-green-300">
                      Pays for itself in {formatPayback(months)}
                    </p>
                    {months >= 24 && (
                      <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">
                        That's about {(months / 12).toLocaleString('en-US', { maximumFractionDigits: 1 })} years.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
            <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
              Doesn't count the plug's own power use, often around 1 W, which matters most for low-watt devices.
            </p>
          </>
        )}
      </Card>
    </div>
  )
}

// ---------- 5b. ranked horizontal bar chart ----------
function HogChart({ ranked, hogId }) {
  if (ranked.length === 0) return null
  const data = ranked.map((r) => ({
    id: r.id,
    name: r.name,
    monthly: Math.round(r.monthly * 100) / 100,
    yearly: r.yearly,
    watts: r.currentWatts,
    hours: r.hours,
  }))
  const height = Math.max(160, data.length * 40 + 40)

  return (
    <div className="mt-6">
      <Card title="Who's eating your bill?" subtitle="Monthly cost per appliance, ranked. The biggest energy hog is in orange.">
        <div style={{ height }} className="text-stone-600 dark:text-stone-300">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 64, bottom: 4, left: 8 }} barCategoryGap={8}>
              <CartesianGrid horizontal={false} stroke="var(--grid)" />
              <XAxis
                type="number"
                tickFormatter={(v) => `$${v}`}
                tick={{ fill: 'var(--axis)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={110}
                tick={{ fill: 'var(--axis)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip cursor={{ fill: 'var(--grid)', opacity: 0.5 }} content={<ChartTooltip />} />
              <Bar dataKey="monthly" radius={[0, 4, 4, 0]} maxBarSize={24}>
                {data.map((d) => (
                  <Cell key={d.id} fill={d.id === hogId ? 'var(--hog)' : 'var(--bar)'} />
                ))}
                <LabelList
                  dataKey="monthly"
                  position="right"
                  formatter={(v) => money(v)}
                  style={{ fill: 'var(--axis)', fontSize: 12 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  )
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm shadow-lg dark:border-stone-700 dark:bg-stone-900">
      <p className="font-semibold">{d.name}</p>
      <p>{money(d.monthly)} / month</p>
      <p>{money(d.yearly)} / year</p>
      <p className="text-xs text-stone-500 dark:text-stone-400">{d.watts} W × {d.hours} h/day</p>
    </div>
  )
}
