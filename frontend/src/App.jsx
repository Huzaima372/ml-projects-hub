import { useEffect, useRef, useState } from 'react'
import { API_URL, GITHUB_URL, pct, readStore, request, writeStore } from './api.js'
import { ArrowIcon, BookIcon, CapIcon, DropIcon, FolderIcon, GitHubIcon, HeartIcon, HomeIcon, InfoIcon, Logo } from './icons.jsx'

// --------------------------------------------------------------------------- //
// Projects
// --------------------------------------------------------------------------- //
const PROJECTS = {
  house: {
    title: 'California House Prices', short: 'House prices', icon: HomeIcon, color: '#2563eb',
    folder: 'House_price_prediction', type: 'Regression · 20,640 districts',
    blurb: 'Estimate the median home value of a California district from income, house age, rooms and location.',
    before: 'Linear regression, R² 0.60', after: 'Gradient boosting, R² 0.85',
  },
  marks: {
    title: 'Marks from Study Hours', short: 'Study hours', icon: BookIcon, color: '#7c3aed',
    folder: 'Marks Prediction using Linear Regression', type: 'Regression · 50 students',
    blurb: 'Predict an exam mark from hours studied, with a curve that levels off instead of passing 100.',
    before: 'Straight line, 107.6 marks at 10 h', after: 'Rising curve capped at 100',
  },
  pakistan: {
    title: 'Pakistan Student Grades', short: 'Student grades', icon: CapIcon, color: '#d97706',
    folder: 'Pakistan Students Marks Prediction using Linear Regression', type: 'Calculator · 1,000 students',
    blurb: 'Work out the total and letter grade from six assessment scores, and see what the final exam would need to be.',
    before: 'Final-score predictor, R² −0.01', after: 'Exact grade calculator',
  },
  diabetes: {
    title: 'Diabetes Risk', short: 'Diabetes', icon: DropIcon, color: '#0891b2',
    folder: 'Diabetes Prediction using Support Vector Machine (SVM)', type: 'Classification · 768 patients',
    blurb: 'Estimate diabetes risk from eight clinical measurements with a calibrated support vector machine.',
    before: 'SVM, yes/no only', after: 'Calibrated SVM with risk %',
  },
  heart: {
    title: 'Heart Disease Risk', short: 'Heart', icon: HeartIcon, color: '#e11d48',
    folder: 'Heart Disease Prediction using Logistic Regression', type: 'Classification · 303 patients',
    blurb: 'Estimate the chance of heart disease from 13 clinical features with an improved logistic regression.',
    before: 'Accuracy 81.5% (10-fold)', after: 'Accuracy 85.8% (10-fold)',
  },
}
const ROUTES = { home: 'Projects', ...Object.fromEntries(Object.entries(PROJECTS).map(([k, p]) => [k, p.short])), about: 'About' }
const folderUrl = (key) => `${GITHUB_URL.replace(/\/+$/, '')}/tree/main/${encodeURIComponent(PROJECTS[key].folder)}`
const fmt$ = (x) => `$${Math.round(x).toLocaleString('en-US')}`
const n1 = (x, d = 1) => Number(x).toFixed(d)

function useRoute() {
  const read = () => { const r = window.location.hash.replace(/^#\/?/, ''); return ROUTES[r] ? r : 'home' }
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

function useApi() {
  const [status, setStatus] = useState({ state: 'connecting' })
  const [info, setInfo] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true, tries = 0
    setStatus({ state: 'connecting' })
    async function check() {
      try {
        const h = await request('/health')
        if (!alive) return
        if (!h.model_loaded) { setStatus({ state: 'offline', detail: h.error }); return }
        const i = await request('/api/info')
        if (!alive) return
        setInfo(i); setStatus({ state: 'online' })
      } catch (e) {
        if (!alive) return
        tries += 1
        setStatus({ state: tries < 6 ? 'connecting' : 'offline', detail: e.message })
        if (tries < 6) setTimeout(check, 5000)
      }
    }
    check()
    return () => { alive = false }
  }, [attempt])
  return { status, info, retry: () => setAttempt((a) => a + 1) }
}

// Saved form values per project (localStorage)
function useSaved(key, initial) {
  const [v, setV] = useState(() => ({ ...initial, ...readStore(`mlhub.${key}`, {}) }))
  useEffect(() => { writeStore(`mlhub.${key}`, v) }, [key, v])
  return [v, setV]
}

// Calls the API shortly after the inputs stop changing
function useLivePredict(path, body, enabled) {
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const json = JSON.stringify(body)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const t = setTimeout(async () => {
      setBusy(true)
      try { const r = await request(path, { method: 'POST', json: JSON.parse(json) }); if (alive) { setRes(r); setErr('') } }
      catch (e) { if (alive) setErr(e.message) }
      finally { if (alive) setBusy(false) }
    }, 280)
    return () => { alive = false; clearTimeout(t) }
  }, [path, json, enabled])
  return { res, err, busy }
}

// --------------------------------------------------------------------------- //
// Shared UI
// --------------------------------------------------------------------------- //
function GitHubButton({ className = '', label = 'GitHub', href = GITHUB_URL }) {
  return <a className={`github-btn ${className}`} href={href} target="_blank" rel="noreferrer" aria-label={`${label} (opens GitHub)`}><GitHubIcon size={17} /><span>{label}</span></a>
}
function StatusBadge({ status }) {
  const text = { online: 'Models online', connecting: 'Connecting…', offline: 'API offline' }[status.state]
  return <span className={`badge ${status.state}`} title={status.detail || API_URL}><i />{text}</span>
}

function Slider({ label, value, onChange, min, max, step = 1, show, hint }) {
  const v = Number(value)
  return (
    <label className="field">
      <span className="field-top"><span>{label}</span><b>{show ? show(v) : v}</b></span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--p': `${((v - min) / (max - min)) * 100}%` }} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}
function NumberField({ label, value, onChange, min, max, step = 1, unit, hint }) {
  return (
    <label className="field">
      <span className="field-top"><span>{label}</span>{unit && <em>{unit}</em>}</span>
      <input className="num" type="number" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}
function Choice({ label, value, onChange, options, hint }) {
  return (
    <label className="field">
      <span className="field-top"><span>{label}</span></span>
      <select className="num" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

function PageHead({ id, children }) {
  const p = PROJECTS[id], Icon = p.icon
  return (
    <section className="hero">
      <div>
        <span className="kicker" style={{ color: p.color, background: `${p.color}14` }}><Icon size={13} /> {p.type}</span>
        <h1>{p.title}</h1>
        <p>{children}</p>
      </div>
      <GitHubButton className="lg" label="Project code" href={folderUrl(id)} />
    </section>
  )
}

function Waiting({ status, retry }) {
  return (
    <div className="card empty">
      <div className="empty-icon"><InfoIcon size={26} /></div>
      <h2>{status.state === 'offline' ? 'The API is not reachable' : 'Waking up the API…'}</h2>
      <p>{status.state === 'offline'
        ? (status.detail || `Could not reach ${API_URL}.`)
        : 'On Render’s free plan the server sleeps when idle; the first request can take up to a minute.'}</p>
      {status.state === 'offline' && <button className="btn ghost" style={{ marginTop: 16 }} onClick={retry}>Try again</button>}
    </div>
  )
}

function RiskResult({ res, err, busy, label }) {
  if (err) return <div className="card"><div className="alert" style={{ margin: 0 }}>{err}</div></div>
  if (!res) return <div className="card empty"><h2>Calculating…</h2></div>
  const cls = res.risk === 'high' ? 'malignant' : res.risk === 'moderate' ? 'moderate' : ''
  const p = Math.min(Math.max(res.probability, 0.005), 0.995)
  return (
    <div className={`card result ${cls} ${busy ? 'busy' : ''}`}>
      <div className="eyebrow">Estimated chance of {label}</div>
      <div className="big-num">{(p * 100).toFixed(0)}<small>%</small></div>
      <div className="verdict"><span className="tag">{res.risk} risk</span>
        <span className="conf">model says {res.positive ? 'positive' : 'negative'} at the 50% cut-off</span></div>
      <div className="scale"><div className="scale-bar"><div className="marker" style={{ left: `${p * 100}%` }} /></div>
        <div className="scale-labels"><span>0%</span><span>30%</span><span>60%</span><span>100%</span></div></div>
      <p className="disclaimer"><InfoIcon size={14} />A student project trained on a small public dataset. It is not a medical test and must not be used for diagnosis.</p>
    </div>
  )
}

function Compare({ rows, before = 'Original notebook', after = 'This app' }) {
  return (
    <div className="table-wrap">
      <table className="compare">
        <thead><tr><th /><th>{before}</th><th>{after}</th></tr></thead>
        <tbody>{rows.map(([k, a, b]) => <tr key={k}><td>{k}</td><td>{a}</td><td><b>{b}</b></td></tr>)}</tbody>
      </table>
    </div>
  )
}

function Findings({ items }) {
  return <ul className="findings">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
}

function Confusion({ c, neg = 'No', pos = 'Yes' }) {
  return (
    <div className="cm">
      <span /><span className="h">Predicted {neg.toLowerCase()}</span><span className="h">Predicted {pos.toLowerCase()}</span>
      <span className="h left">Actually {neg.toLowerCase()}</span><span className="cell ok">{c.tn}</span><span className="cell bad">{c.fp}</span>
      <span className="h left">Actually {pos.toLowerCase()}</span><span className="cell bad">{c.fn}</span><span className="cell ok">{c.tp}</span>
    </div>
  )
}

function Stats({ items }) {
  return <div className="stats">{items.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>
}

// --------------------------------------------------------------------------- //
// Home
// --------------------------------------------------------------------------- //
function HomePage({ status }) {
  return (
    <>
      <section className="hero home-hero">
        <div>
          <span className="kicker">Python · scikit-learn · FastAPI · React</span>
          <h1>Five machine-learning projects, rebuilt so you can try them</h1>
          <p>Each notebook from the repository is retrained, checked honestly and served behind a small API. Pick a project, change the inputs and see the prediction update.</p>
        </div>
        <GitHubButton className="lg" label="View repository" />
      </section>
      <div className="projects">
        {Object.entries(PROJECTS).map(([key, p]) => {
          const Icon = p.icon
          return (
            <a key={key} href={`#/${key}`} className="card project" style={{ '--pc': p.color }}>
              <div className="project-top"><span className="project-icon"><Icon size={22} /></span><span className="project-type">{p.type}</span></div>
              <h2>{p.title}</h2>
              <p>{p.blurb}</p>
              <div className="project-delta"><span><s>{p.before}</s></span><ArrowIcon size={14} /><b>{p.after}</b></div>
              <span className="project-open">Open project <ArrowIcon size={14} /></span>
            </a>
          )
        })}
        <div className="card project about-tile">
          <h2>How these were checked</h2>
          <p>Every model is compared with what the original notebook did, using the same test split plus cross-validation. Where a notebook or README claimed more than the data supports, the page says so.</p>
          <a className="btn ghost" href="#/about">Read the notes</a>
        </div>
      </div>
      {status.state === 'offline' && <div className="notice inline"><InfoIcon size={18} /><div><b>The API is offline.</b><p>{status.detail || `Could not reach ${API_URL}.`}</p></div></div>}
    </>
  )
}

// --------------------------------------------------------------------------- //
// House prices
// --------------------------------------------------------------------------- //
const CITIES = [
  ['Los Angeles', 34.05, -118.25], ['San Francisco', 37.77, -122.42], ['San Diego', 32.72, -117.16],
  ['San Jose', 37.34, -121.89], ['Sacramento', 38.58, -121.49], ['Fresno', 36.74, -119.79],
]
function HousePage({ info }) {
  const h = info.house, r = h.ranges
  const [v, setV] = useSaved('house', h.median)
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }))
  const { res, err, busy } = useLivePredict('/api/house/predict', v, true)
  const res0 = h.results
  const lo = 15000, hi = 500000
  const at = (x) => `${Math.min(Math.max((x - lo) / (hi - lo), 0), 1) * 100}%`
  return (
    <>
      <PageHead id="house">The 1990 California census, one row per district. Values are the district’s <i>median</i> home value in 1990 dollars, and the dataset stops at $500,000.</PageHead>
      <div className="analyze">
        <div className="card">
          <h3 className="card-h">Location</h3>
          <div className="chips">
            {CITIES.map(([name, lat, lon]) => (
              <button key={name} className={`chip ${Math.abs(v.Latitude - lat) < 0.02 && Math.abs(v.Longitude - lon) < 0.02 ? 'on' : ''}`}
                onClick={() => setV((o) => ({ ...o, Latitude: lat, Longitude: lon }))}>{name}</button>
            ))}
          </div>
          <div className="form-grid">
            <Slider label="Latitude" value={v.Latitude} onChange={set('Latitude')} min={32.5} max={42} step={0.01} show={(x) => `${x.toFixed(2)}° N`} />
            <Slider label="Longitude" value={v.Longitude} onChange={set('Longitude')} min={-124.4} max={-114.3} step={0.01} show={(x) => `${Math.abs(x).toFixed(2)}° W`} />
          </div>
          <h3 className="card-h">District</h3>
          <div className="form-grid">
            <Slider label="Median household income" value={v.MedInc} onChange={set('MedInc')} min={0.5} max={15} step={0.05} show={(x) => `${fmt$(x * 10000)}/yr`} hint="In 1990 dollars" />
            <Slider label="Median house age" value={v.HouseAge} onChange={set('HouseAge')} min={1} max={52} show={(x) => `${x} years`} hint="52 means 52 or older" />
            <Slider label="Rooms per home" value={v.AveRooms} onChange={set('AveRooms')} min={2} max={12} step={0.1} show={(x) => x.toFixed(1)} />
            <Slider label="Bedrooms per home" value={v.AveBedrms} onChange={set('AveBedrms')} min={0.6} max={3} step={0.05} show={(x) => x.toFixed(2)} />
            <Slider label="Population" value={v.Population} onChange={set('Population')} min={50} max={8000} step={10} show={(x) => x.toLocaleString('en-US')} />
            <Slider label="People per home" value={v.AveOccup} onChange={set('AveOccup')} min={1} max={6} step={0.05} show={(x) => x.toFixed(2)} />
          </div>
          <button className="link" style={{ marginTop: 14 }} onClick={() => setV(h.median)}>Reset to a typical district</button>
          <p className="tiny">Typical ranges (1st–99th percentile): income {fmt$(r.MedInc[0] * 1e4)}–{fmt$(r.MedInc[1] * 1e4)}, rooms {r.AveRooms[0].toFixed(1)}–{r.AveRooms[1].toFixed(1)}. Values far outside are guesses.</p>
        </div>
        <aside className="side">
          {err ? <div className="card"><div className="alert" style={{ margin: 0 }}>{err}</div></div> : !res ? <div className="card empty"><h2>Calculating…</h2></div> : (
            <div className={`card result ${busy ? 'busy' : ''}`}>
              <div className="eyebrow">Estimated median home value</div>
              <div className="big-num">{fmt$(res.price)}</div>
              <div className="conf">Likely between {fmt$(res.low)} and {fmt$(res.high)}</div>
              <div className="range">
                <div className="range-bar"><span style={{ left: at(res.low), width: `calc(${at(res.high)} - ${at(res.low)})` }} /><i style={{ left: at(res.price) }} /></div>
                <div className="scale-labels"><span>$15k</span><span>$250k</span><span>$500k+</span></div>
              </div>
              {res.at_cap && <div className="notice inline"><InfoIcon size={16} /><div>At the $500,000 ceiling. About {pct(h.share_capped, 0)} of districts were recorded as “$500,001”, so the real value may be higher.</div></div>}
              <p className="tiny">The range covers 80% of errors on held-out districts.</p>
            </div>
          )}
          <div className="card">
            <h3 className="card-h">Original vs now</h3>
            <Compare rows={[
              ['Model', 'Linear regression', 'Gradient boosting'],
              ['R² (test set)', n1(res0.original.r2, 3), n1(res0.new.r2, 3)],
              ['Typical error', fmt$(res0.original.mae * 1e5), fmt$(res0.new.mae * 1e5)],
            ]} />
          </div>
        </aside>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <h3 className="card-h">What changed</h3>
        <Findings items={[
          'A straight line cannot follow how prices jump near the coast and in the Bay Area. Gradient boosting learns those location effects, cutting the typical error from about $54,000 to $30,000.',
          'The notebook’s final example fed unscaled numbers into a model trained on scaled ones, so its printed prediction was wrong. Here the scaling lives inside the saved model.',
          'Predictions are kept between $15,000 and $500,000, because the training data was capped there.',
          `Same 80/20 split as the notebook, ${h.rows.toLocaleString('en-US')} districts in total.`,
        ]} />
      </div>
    </>
  )
}

// --------------------------------------------------------------------------- //
// Marks
// --------------------------------------------------------------------------- //
function MarksChart({ m, hours, res }) {
  const W = 640, H = 340, P = { l: 44, r: 16, t: 14, b: 38 }
  const x = (h) => P.l + (h / 12) * (W - P.l - P.r)
  const y = (v) => P.t + (1 - v / 120) * (H - P.t - P.b)
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(m.line.grid[i]).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  // extend the straight line to 12 h to show the overshoot
  const slope = (m.line.linear.at(-1) - m.line.linear[0]) / 10
  const line12 = m.line.linear[0] + slope * 12
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Marks against study hours">
        {[0, 20, 40, 60, 80, 100, 120].map((t) => <g key={t}><line className="grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} /><text className="axis" x={P.l - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
        {[0, 2, 4, 6, 8, 10, 12].map((t) => <text key={t} className="axis" x={x(t)} y={H - P.b + 18} textAnchor="middle">{t} h</text>)}
        <rect x={x(10)} y={P.t} width={x(12) - x(10)} height={H - P.t - P.b} fill="#f6f5fa" />
        <text className="axis" x={(x(10) + x(12)) / 2} y={H - P.b - 10} textAnchor="middle">no data</text>
        <line x1={P.l} x2={W - P.r} y1={y(100)} y2={y(100)} stroke="#e11d48" strokeDasharray="5 4" strokeWidth="1.2" />
        <text x={W - P.r - 4} y={y(100) - 6} textAnchor="end" fontSize="11" fill="#e11d48">maximum mark</text>
        {m.points.map(([h, s], i) => <circle key={i} cx={x(h) + ((i % 5) - 2) * 2.2} cy={y(s)} r="3.4" fill="#c4b5fd" opacity=".85" />)}
        <line x1={x(0)} y1={y(m.line.linear[0])} x2={x(12)} y2={y(line12)} stroke="#f59e0b" strokeWidth="2.5" strokeDasharray="7 5" />
        <path d={`${path(m.line.curve)} L${x(12)} ${y(m.line.curve.at(-1))}`} fill="none" stroke="#7c3aed" strokeWidth="3" strokeLinejoin="round" />
        <line className="marker-line" x1={x(hours)} x2={x(hours)} y1={P.t} y2={H - P.b} />
        {res && <>
          <circle cx={x(hours)} cy={y(res.straight_line)} r="6" fill="#fff" stroke="#f59e0b" strokeWidth="3" />
          <circle cx={x(hours)} cy={y(res.marks)} r="7" fill="#7c3aed" stroke="#fff" strokeWidth="2.5" />
        </>}
      </svg>
      <figcaption><span><i style={{ background: '#7c3aed' }} />Curve (this app)</span><span><i style={{ background: '#f59e0b' }} />Straight line (original)</span><span><i style={{ background: '#c4b5fd', height: 8, width: 8, borderRadius: 8 }} />Students</span></figcaption>
    </figure>
  )
}
function MarksPage({ info }) {
  const m = info.marks
  const [v, setV] = useSaved('marks', { hours: 5 })
  const { res, err, busy } = useLivePredict('/api/marks/predict', v, true)
  return (
    <>
      <PageHead id="marks">Fifty students, their study hours (0–10) and their mark out of 100. Marks rise quickly at first and then level off, so a straight line ends up promising more than 100.</PageHead>
      <div className="analyze">
        <div className="card">
          <MarksChart m={m} hours={v.hours} res={res} />
        </div>
        <aside className="side">
          <div className="card">
            <Slider label="Hours studied" value={v.hours} onChange={(x) => setV({ hours: x })} min={0} max={12} step={0.25} show={(x) => `${x} h`} />
            {err && <div className="alert">{err}</div>}
            {res && (
              <div className={`marks-out ${busy ? 'busy' : ''}`}>
                <div><span className="eyebrow">Predicted mark</span><div className="big-num" style={{ color: '#7c3aed' }}>{res.marks}<small>/100</small></div></div>
                <div><span className="eyebrow">Straight line said</span><div className={`mid-num ${res.straight_line > 100 ? 'bad' : ''}`}>{res.straight_line}</div></div>
              </div>
            )}
            {res?.outside_data && <div className="notice inline"><InfoIcon size={16} /><div>No student studied more than 10 hours, so anything past 10 h is a guess. The curve stays flat there.</div></div>}
          </div>
          <div className="card">
            <h3 className="card-h">Original vs now</h3>
            <Compare rows={[
              ['Model', 'Straight line', 'Rising curve'],
              ['R² (5-fold CV)', n1(m.results.original.r2, 3), n1(m.results.new.r2, 3)],
              ['Average error', `${m.results.original.mae} marks`, `${m.results.new.mae} marks`],
              ['Mark at 10 h', <span className="bad" key="a">{m.linear_at_10h}</span>, '≤ 100'],
            ]} />
          </div>
        </aside>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <h3 className="card-h">What changed</h3>
        <Findings items={[
          `The notebook ${m.original_eval}, which always looks better than it is. Both models are scored here with 5-fold cross-validation.`,
          `A straight line predicts ${m.linear_at_10h} marks for 10 hours, which is impossible. An isotonic curve only ever rises, follows the data and is capped at 100.`,
          'Each hour adds about 10 marks early on but barely 1 mark after 8 hours, which the curve shows and the line hides.',
        ]} />
      </div>
    </>
  )
}

// --------------------------------------------------------------------------- //
// Pakistan grades
// --------------------------------------------------------------------------- //
const COMP_LABEL = { Midterm_Score: 'Midterm', Final_Score: 'Final exam', Assignments_Avg: 'Assignments', Quizzes_Avg: 'Quizzes', Participation_Score: 'Participation', Projects_Score: 'Projects' }
function PakistanPage({ info }) {
  const k = info.pakistan
  const init = { Midterm_Score: 68, Final_Score: 60, Assignments_Avg: 72, Quizzes_Avg: 65, Participation_Score: 70, Projects_Score: 58 }
  const [v, setV] = useSaved('pakistan', init)
  const { res, err, busy } = useLivePredict('/api/pakistan/grade', v, true)
  const corr = Object.entries(k.final_correlations).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  const counts = k.grade_cutoffs.map(([g]) => [g, k.grade_counts[g] || 0])
  const maxCount = Math.max(...counts.map((c) => c[1]))
  return (
    <>
      <PageHead id="pakistan">One thousand students with six assessment scores, a total and a letter grade. The total turns out to be the plain average of the six scores, so the grade can be calculated exactly.</PageHead>
      <div className="analyze">
        <div className="card">
          <h3 className="card-h">Scores out of 100</h3>
          <div className="form-grid">
            {k.components.map((c) => <Slider key={c} label={COMP_LABEL[c]} value={v[c]} onChange={(x) => setV((o) => ({ ...o, [c]: x }))} min={0} max={100} show={(x) => `${x}`} />)}
          </div>
          <p className="tiny">Each score counts for one sixth of the total (checked on all {k.rows.toLocaleString('en-US')} rows: R² = {k.total_r2.toFixed(3)}).</p>
        </div>
        <aside className="side">
          {err ? <div className="card"><div className="alert" style={{ margin: 0 }}>{err}</div></div> : !res ? <div className="card empty"><h2>Calculating…</h2></div> : (
            <div className={`card result ${busy ? 'busy' : ''}`}>
              <div className="eyebrow">Total score</div>
              <div className="grade-row"><div className="big-num">{res.total.toFixed(1)}</div><span className={`grade g-${res.grade}`}>{res.grade}</span></div>
              {res.next ? (
                res.next.final_needed <= 100
                  ? <p className="conf">To reach grade <b>{res.next.grade}</b>, the final exam would need to be <b>{res.next.final_needed}</b> (other scores unchanged).</p>
                  : <p className="conf">Grade <b>{res.next.grade}</b> is out of reach through the final exam alone; it would need {res.next.final_needed}.</p>
              ) : <p className="conf">Top grade reached.</p>}
              <div className="cutoffs">{k.grade_cutoffs.map(([g, c]) => <span key={g} className={g === res.grade ? 'on' : ''}><b>{g}</b> {c > 0 ? `≥ ${c}` : `< 40`}</span>)}</div>
            </div>
          )}
          <div className="card">
            <h3 className="card-h">Grades in the dataset</h3>
            <div className="hbars">{counts.map(([g, c]) => (
              <div key={g}><span>{g}</span><div><i style={{ width: `${(c / maxCount) * 100}%` }} /></div><b>{c}</b></div>
            ))}</div>
          </div>
        </aside>
      </div>
      <div className="card" style={{ marginTop: 20 }}>
        <h3 className="card-h">Why the final score can’t be predicted</h3>
        <p className="lead" style={{ marginTop: 0 }}>The notebook tried to predict the final exam from study hours and the midterm. Its own R² was {k.results.original.r2.toFixed(2)}, worse than just guessing the average ({k.final_mean}). Using all 14 columns doesn’t help either (R² {k.results.all_features.r2.toFixed(2)}). Below is how strongly each column moves with the final score; anything under ±0.1 is essentially no link.</p>
        <div className="corr">
          {corr.map(([name, c]) => (
            <div key={name}><span>{(name.charAt(0).toUpperCase() + name.slice(1)).replace(/_/g, ' ').replace('hour per', 'hours per')}</span>
              <div className="corr-track"><i className="zero" /><i className={c < 0 ? 'neg' : 'pos'} style={{ width: `${Math.abs(c) * 50 * 5}%`, [c < 0 ? 'right' : 'left']: '50%' }} /></div>
              <b>{c > 0 ? '+' : ''}{c.toFixed(3)}</b></div>
          ))}
        </div>
        <p className="tiny" style={{ marginBottom: 16 }}>Bars are drawn five times larger than scale so they are visible at all: a bar reaching the end would still only be a correlation of ±0.2.</p>
        <Findings items={[
          'The numbers look randomly generated: final scores are spread evenly with no relation to study time, attendance or stress. The README’s claim that these factors affect the final score isn’t supported by the data.',
          'The notebook’s last cell passed one number to a model that expects two, so it crashed. That part is replaced by this exact calculator.',
        ]} />
      </div>
    </>
  )
}

// --------------------------------------------------------------------------- //
// Diabetes
// --------------------------------------------------------------------------- //
const DIA_FIELDS = [
  ['Glucose', 'Glucose', 'mg/dL', 0, 250, 1, '2-hour oral glucose test'],
  ['BMI', 'BMI', 'kg/m²', 0, 70, 0.1],
  ['Age', 'Age', 'years', 18, 100, 1],
  ['Pregnancies', 'Pregnancies', 'count', 0, 20, 1],
  ['BloodPressure', 'Diastolic blood pressure', 'mm Hg', 0, 140, 1],
  ['DiabetesPedigreeFunction', 'Family history score', '0–2.5', 0, 2.5, 0.01, 'Diabetes pedigree function'],
  ['Insulin', 'Insulin', 'µU/mL', 0, 900, 1, '0 if unknown'],
  ['SkinThickness', 'Skin-fold thickness', 'mm', 0, 100, 1, '0 if unknown'],
]
function valid(v, fields) { return fields.every(([k, , , min, max]) => v[k] !== '' && v[k] >= min && v[k] <= max) }

function ClassifierCard({ title, rows, confusion, neg, pos }) {
  return (
    <div className="card">
      <h3 className="card-h">{title}</h3>
      <div className="model-grid two">
        <Compare rows={rows} />
        <div><div className="sub-h">10-fold results, this app</div><Confusion c={confusion} neg={neg} pos={pos} /></div>
      </div>
    </div>
  )
}

function DiabetesPage({ info }) {
  const d = info.diabetes
  const [v, setV] = useSaved('diabetes', d.median)
  const ok = valid(v, DIA_FIELDS)
  const { res, err, busy } = useLivePredict('/api/diabetes/predict', v, ok)
  const o = d.results.original_split, c = d.results.cv10
  return (
    <>
      <PageHead id="diabetes">The Pima Indians Diabetes dataset: 768 women aged 21 and over. The model is the notebook’s linear SVM, now calibrated so it gives a percentage instead of a bare yes or no.</PageHead>
      <div className="analyze">
        <div className="card">
          <h3 className="card-h">Measurements</h3>
          <div className="form-grid three">
            {DIA_FIELDS.map(([k, label, unit, min, max, step, hint]) => (
              <NumberField key={k} label={label} unit={unit} value={v[k]} min={min} max={max} step={step} hint={hint} onChange={(x) => setV((o2) => ({ ...o2, [k]: x }))} />
            ))}
          </div>
          {!ok && <div className="alert">Some values are empty or outside the allowed range.</div>}
          <button className="link" style={{ marginTop: 14 }} onClick={() => setV(d.median)}>Reset to the dataset’s median patient</button>
        </div>
        <aside className="side">
          <RiskResult res={res} err={ok ? err : ''} busy={busy} label="diabetes" />
          <div className="card">
            <h3 className="card-h">What drives the score</h3>
            <div className="hbars weights">{Object.entries(d.weights).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, w]) => (
              <div key={k}><span>{DIA_FIELDS.find((f) => f[0] === k)?.[1] ?? k}</span><div><i className={w < 0 ? 'neg' : ''} style={{ width: `${(Math.abs(w) / 0.952) * 100}%` }} /></div><b>{w > 0 ? '+' : ''}{w.toFixed(2)}</b></div>
            ))}</div>
            <p className="tiny">SVM weights on standardised inputs. Glucose and BMI dominate.</p>
          </div>
        </aside>
      </div>
      <div style={{ marginTop: 20 }} className="stack">
        <ClassifierCard title="Original vs now" neg="No diabetes" pos="Diabetes" confusion={c.confusion} rows={[
          ['Evaluation', 'One 20% split (154 rows)', '10-fold cross-validation'],
          ['Accuracy', pct(o.accuracy), pct(c.accuracy)],
          ['Catches diabetes (sensitivity)', pct(o.sensitivity), pct(c.sensitivity)],
          ['Clears healthy (specificity)', pct(o.specificity), pct(c.specificity)],
          ['AUC', o.auc.toFixed(3), c.auc.toFixed(3)],
        ]} />
        <div className="card">
          <h3 className="card-h">What changed</h3>
          <Findings items={[
            `Accuracy stays around 77%, and nothing else tried here did much better (logistic regression AUC ${d.results.logreg_cv_auc.toFixed(3)}). The data, not the model, is the limit.`,
            `The model only catches about ${pct(c.sensitivity, 0)} of people who have diabetes. That is the number that matters for screening and the notebook never showed it.`,
            `Zeros in this dataset mean “not measured”: ${d.zeros.Insulin} rows have insulin 0 and ${d.zeros.SkinThickness} have skin thickness 0. They were treated as real values in the notebook.`,
            'The notebook printed the test accuracy under the label “training accuracy”, and fitted its scaler on all rows before splitting. Here scaling sits inside the pipeline.',
          ]} />
        </div>
      </div>
    </>
  )
}

// --------------------------------------------------------------------------- //
// Heart
// --------------------------------------------------------------------------- //
const HEART_NUM = [
  ['age', 'Age', 'years', 18, 100, 1],
  ['trestbps', 'Resting blood pressure', 'mm Hg', 80, 220, 1],
  ['chol', 'Cholesterol', 'mg/dL', 100, 600, 1],
  ['thalach', 'Max heart rate', 'bpm', 60, 220, 1, 'During exercise test'],
  ['oldpeak', 'ST depression', 'mm', 0, 7, 0.1, 'Exercise vs rest'],
]
const HEART_CAT = [
  ['sex', 'Sex', [[1, 'Male'], [0, 'Female']]],
  ['cp', 'Chest pain type', [[0, '0 · typical angina'], [1, '1 · atypical angina'], [2, '2 · non-anginal pain'], [3, '3 · no symptoms']], 'In this file, type 0 patients mostly had no disease'],
  ['fbs', 'Fasting blood sugar > 120', [[0, 'No'], [1, 'Yes']]],
  ['restecg', 'Resting ECG', [[0, 'Normal'], [1, 'ST-T abnormality'], [2, 'LV hypertrophy']]],
  ['exang', 'Exercise-induced angina', [[0, 'No'], [1, 'Yes']]],
  ['slope', 'ST slope', [[0, 'Upsloping'], [1, 'Flat'], [2, 'Downsloping']]],
  ['ca', 'Major vessels coloured', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, 'Unknown']]],
  ['thal', 'Thalassemia test', [[2, 'Normal'], [1, 'Fixed defect'], [3, 'Reversible defect'], [0, 'Unknown']]],
]
const acc = (c) => (c.tn + c.tp) / (c.tn + c.tp + c.fn + c.fp)
function HeartPage({ info }) {
  const h = info.heart
  const [v, setV] = useSaved('heart', h.median)
  const ok = valid(v, HEART_NUM)
  const { res, err, busy } = useLivePredict('/api/heart/predict', v, ok)
  const o = h.results.original, n = h.results.new
  return (
    <>
      <PageHead id="heart">The UCI / Kaggle heart dataset: 303 patients and 13 measurements. The model is still logistic regression, but chest-pain type and the other coded columns are now treated as categories instead of numbers.</PageHead>
      <div className="analyze">
        <div className="card">
          <h3 className="card-h">Patient</h3>
          <div className="form-grid three">
            {HEART_NUM.map(([k, label, unit, min, max, step, hint]) => (
              <NumberField key={k} label={label} unit={unit} value={v[k]} min={min} max={max} step={step} hint={hint} onChange={(x) => setV((p) => ({ ...p, [k]: x }))} />
            ))}
            {HEART_CAT.map(([k, label, opts, hint]) => <Choice key={k} label={label} value={v[k]} options={opts} hint={hint} onChange={(x) => setV((p) => ({ ...p, [k]: x }))} />)}
          </div>
          {!ok && <div className="alert">Some values are empty or outside the allowed range.</div>}
          <button className="link" style={{ marginTop: 14 }} onClick={() => setV(h.median)}>Reset to the dataset’s median patient</button>
          <p className="tiny">Category labels follow the Kaggle description of this file, whose coding differs from the original UCI one.</p>
        </div>
        <aside className="side"><RiskResult res={res} err={ok ? err : ''} busy={busy} label="heart disease" /></aside>
      </div>
      <div style={{ marginTop: 20 }} className="stack">
        <ClassifierCard title="Original vs now" neg="Healthy" pos="Disease" confusion={n.cv10.confusion} rows={[
          ['Accuracy, notebook’s 31-patient test', pct(acc(o.split31.confusion)), pct(acc(n.split31.confusion))],
          ['Accuracy, 10-fold CV', pct(o.cv10.accuracy), pct(n.cv10.accuracy)],
          ['Catches disease (sensitivity)', pct(o.cv10.sensitivity), pct(n.cv10.sensitivity)],
          ['Clears healthy (specificity)', pct(o.cv10.specificity), pct(n.cv10.specificity)],
          ['AUC, 10-fold CV', o.cv10.auc.toFixed(3), n.cv10.auc.toFixed(3)],
        ]} />
        <div className="card">
          <h3 className="card-h">What changed</h3>
          <Findings items={[
            'Columns like chest-pain type (0–3) and thalassemia are labels, not amounts. One-hot encoding them, plus scaling and mild regularisation, lifts 10-fold accuracy from 81.5% to 85.8%.',
            'The notebook tested on only 31 patients, where one patient moves accuracy by 3 points. Cross-validation over all 303 gives a steadier number.',
            'The README’s MAE and R² are regression metrics and say nothing useful about a yes/no prediction. Sensitivity, specificity and AUC are shown instead.',
          ]} />
        </div>
      </div>
    </>
  )
}

// --------------------------------------------------------------------------- //
// About
// --------------------------------------------------------------------------- //
function AboutPage({ info }) {
  return (
    <div className="card">
      <h1>About this hub</h1>
      <p className="lead">The repository holds five beginner machine-learning notebooks. This app retrains each one, tests it more carefully and lets you use it from the browser.</p>
      <Stats items={[['5', 'projects'], ['4', 'trained models'], [info ? info.sklearn_version : '1.9.1', 'scikit-learn'], [info ? info.trained_at.slice(0, 10) : '–', 'trained on']]} />
      <div className="prose">
        <h2>How each project was checked</h2>
        <ol>
          <li>Re-ran the notebook’s own model on the notebook’s own split, so the “before” numbers are fair.</li>
          <li>Added cross-validation, because test sets of 31 or 154 rows swing a lot from one random split to the next.</li>
          <li>Tried a better model only where the data allowed it, and kept the original where it was already as good as anything else.</li>
          <li>Compared the README’s claims with the data and said so where they don’t hold.</li>
        </ol>
        <h2>Stack</h2>
        <p>React + Vite on Vercel for the site, FastAPI on Render for the models. All four models train in about five seconds with <code>python -m app.train</code>; the trained files ship in <code>backend/models</code>.</p>
        <h2>Limits</h2>
        <p>These are learning projects on small public datasets. The diabetes and heart pages are not medical tools, and the house prices are 1990 census values.</p>
      </div>
      <div className="about-actions">
        <GitHubButton className="lg" label="View repository on GitHub" />
        {Object.keys(PROJECTS).map((k) => <a key={k} className="btn ghost" href={folderUrl(k)} target="_blank" rel="noreferrer"><FolderIcon size={15} />{PROJECTS[k].short}</a>)}
      </div>
    </div>
  )
}

// --------------------------------------------------------------------------- //
export default function App() {
  const route = useRoute()
  const { status, info, retry } = useApi()
  const navRef = useRef(null)
  useEffect(() => { document.title = route === 'home' ? 'ML Projects Hub · Python Machine Learning Projects' : `${ROUTES[route]} · ML Projects Hub` }, [route])
  useEffect(() => { navRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [route])
  const Page = { house: HousePage, marks: MarksPage, pakistan: PakistanPage, diabetes: DiabetesPage, heart: HeartPage }[route]
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/"><Logo size={30} /><span>ML Projects <b>Hub</b></span></a>
          <nav ref={navRef}>
            {Object.entries(ROUTES).map(([k, label]) => <a key={k} href={`#/${k === 'home' ? '' : k}`} className={route === k ? 'active' : ''}>{label}</a>)}
          </nav>
          <div className="top-actions"><StatusBadge status={status} /><GitHubButton /></div>
        </div>
      </header>
      <main className="container">
        {route === 'home' && <HomePage status={status} />}
        {route === 'about' && <AboutPage info={info} />}
        {Page && (info ? <Page info={info} /> : <><PageHead id={route}>{PROJECTS[route].blurb}</PageHead><Waiting status={status} retry={retry} /></>)}
      </main>
      <footer className="footer">
        <span>ML Projects Hub · Huzaima Aneeq</span>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer"><GitHubIcon size={14} />Source on GitHub</a>
        <span>For learning only, not medical or financial advice</span>
      </footer>
    </div>
  )
}
