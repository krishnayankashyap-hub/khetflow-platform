import { useCallback, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { rupees } from '../../shared/api.js';
import { Empty } from '../../shared/ui/kit.jsx';
import { BusyTimes, CountUp, Flow, Race, TradeMap, Trend } from './charts.jsx';
import { COLOR, inFocus, MEASURES, overTime, PERIODS, periodRange, toRows, totals } from './insights.js';
import { sampleOrders } from './sample.js';

const kgText = (n) => `${Math.round(n).toLocaleString('en-IN')} kg`;
const money = (n) => rupees(Math.round(n));
const count = (n) => Math.round(n).toLocaleString('en-IN');
const FORMAT = { money, kg: kgText, orders: count };
const compact = (n) => (n >= 100_000 ? `${+(n / 100_000).toFixed(1)}L` : n >= 10_000 ? `${+(n / 1000).toFixed(1)}K` : n.toLocaleString('en-IN'));
const day = (t, opts = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('en-IN', opts);
const KINDS = [
  ['farmer', 'Farmers', { money: 'Earned after the KhetFlow fee', kg: 'Weight sold', orders: 'Completed orders' }],
  ['business', 'Businesses', { money: 'Spent, with delivery', kg: 'Weight bought', orders: 'Completed orders' }],
  ['rider', 'Riders', { money: 'Earned from delivery', kg: 'Weight carried', orders: 'Deliveries' }],
  ['crop', 'Crops', { money: 'Value of produce sold', kg: 'Weight sold', orders: 'Completed orders' }]
];

function Change({ now, before }) {
  if (before === null) return null;
  if (!before) return <span className="small muted">{now ? 'None in the period before' : 'Nothing yet'}</span>;
  const pct = Math.round(((now - before) / before) * 100);
  return <span className="small muted">{pct === 0 ? 'Same as' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% from`} the period before</span>;
}

export default function Insights({ counted: orders }) {
  const [period, setPeriod] = useState('30');
  const [measure, setMeasure] = useState('money');
  const [focus, setFocus] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [table, setTable] = useState(false);
  const [kind, setKind] = useState('farmer');
  const [sample, setSample] = useState(false);

  const source = useMemo(() => (sample ? sampleOrders() : orders), [sample, orders]);
  const rows = useMemo(() => toRows(source), [source]);
  const range = useMemo(() => periodRange(period), [period]);
  const inPeriod = useMemo(() => rows.filter((r) => r.at >= range.from), [rows, range]);
  const forTrend = useMemo(() => inFocus(inPeriod, focus), [inPeriod, focus]);
  const series = useMemo(() => overTime(forTrend, period, measure), [forTrend, period, measure]);
  // Dragging across the line narrows everything below it to those days.
  const chosenDays = useMemo(() => (zoom ? inPeriod.filter((r) => r.at >= zoom.from && r.at <= zoom.to) : inPeriod), [inPeriod, zoom]);
  const shown = useMemo(() => inFocus(chosenDays, focus), [chosenDays, focus]);
  const raceRows = focus?.kind === kind ? chosenDays : shown;
  const raceSeries = useMemo(() => overTime(raceRows, period, measure).filter((b) => !zoom || (b.end >= zoom.from && b.start <= zoom.to)), [raceRows, period, measure, zoom]);
  const before = useMemo(() => (range.before === null || zoom ? null : totals(inFocus(rows.filter((r) => r.at >= range.before && r.at < range.from), focus))), [rows, range, focus, zoom]);
  const now = totals(shown);
  const format = FORMAT[measure];
  const located = useMemo(() => shown.some((r) => r.from && r.to), [shown]);

  const pick = useCallback((k, id, name) => setFocus((f) => (f?.kind === k && f.id === id ? null : { kind: k, id, name })), []);
  const reset = (fn) => { setZoom(null); fn(); };
  const bucket = (b) => (period === 'all' ? day(b.start, { month: 'long', year: 'numeric' }) : period === '90' ? `${day(b.start)} to ${day(b.end)}` : day(b.start, { weekday: 'short', day: 'numeric', month: 'short' }));
  const about = KINDS.find(([id]) => id === kind)[2][measure];
  const few = !sample && new Set(rows.map((r) => r.orderId)).size < 10;

  return (
    <>
      <div className="page-head"><div><h1>Insights</h1><p>From completed orders{!sample && orders.length >= 300 ? ', among the newest 300' : ''}. Click a name, a circle or a flow to follow it.</p></div>
        <button className={`btn ${sample ? '' : 'line'}`} aria-pressed={sample} onClick={() => { setSample(!sample); setFocus(null); reset(() => setPeriod(sample ? '30' : '90')); }}><Sparkles size={17} />{sample ? 'Back to the orders' : 'Show sample data'}</button></div>
      {sample ? <div className="note warn"><b>Sample data.</b> These names and numbers are made up to show how the page works. They are not KhetFlow sales.</div>
        : few && <div className="note">There are only a few completed orders, so the graphs look quiet. Press <b>Show sample data</b> to see them in action.</div>}
      <div className="row wrap" style={{ gap: 18 }}>
        <div className="chips" role="group" aria-label="Period">{PERIODS.map(([id, label]) => <button key={id} className="chip" aria-pressed={period === id} onClick={() => reset(() => setPeriod(id))}>{label}</button>)}</div>
        <div className="chips" role="group" aria-label="Count by">{MEASURES.map(([id, label]) => <button key={id} className="chip" aria-pressed={measure === id} onClick={() => setMeasure(id)}>{label}</button>)}</div>
        {focus && <button className="btn small" style={{ background: COLOR[focus.kind] }} onClick={() => setFocus(null)}>Only {focus.name} ✕</button>}
        {zoom && <button className="btn small line" onClick={() => setZoom(null)}>{day(zoom.from)} to {day(zoom.to)} ✕</button>}
      </div>

      <dl className="stats big">{[['Sales, with delivery', money, 'sales'], ['Produce sold', kgText, 'kg'], ['Completed orders', count, 'orders'], ['KhetFlow share', money, 'share']].map(([label, f, key]) => <div key={key}><dt>{label}</dt><dd><CountUp value={now[key]} format={f} /></dd><Change now={now[key]} before={before && before[key]} /></div>)}</dl>

      <section className="card pad">
        <div className="row between wrap" style={{ marginBottom: 10 }}><div><h2>{measure === 'money' ? 'Sales' : measure === 'kg' ? 'Produce sold' : 'Completed orders'} over time</h2><p className="small muted">Per {period === 'all' ? 'month' : period === '90' ? 'week' : 'day'}{focus ? `, only ${focus.name}` : ''}. Drag across the line to zoom into those days.</p></div><button className="btn line small" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Show graph' : 'Show table'}</button></div>
        {!forTrend.length ? <Empty title="No completed orders in this period"><p>Choose a longer period to see more.</p></Empty> : table ? <div className="table-wrap" style={{ maxHeight: 300 }}><table><thead><tr><th>{period === 'all' ? 'Month' : period === '90' ? 'Week' : 'Day'}</th><th className="r">Sales</th><th className="r">Weight</th><th className="r">Orders</th></tr></thead><tbody>{series.filter((b) => b.orders).map((b) => <tr key={b.start}><td>{bucket(b)}</td><td className="r">{money(b.money)}</td><td className="r">{kgText(b.kg)}</td><td className="r">{b.orders}</td></tr>)}</tbody></table></div>
          : <Trend data={series} format={format} short={(n) => `${measure === 'money' ? '₹' : ''}${compact(n)}`} label={bucket} tick={(b) => (period === 'all' ? day(b.start, { month: 'short', year: '2-digit' }) : day(b.start))} onZoom={(from, to) => setZoom({ from, to })} />}
      </section>

      {shown.length > 0 && <>
        <section className="card pad">
          <div className="row between wrap" style={{ marginBottom: 14 }}><div><h2>Who is on top</h2><p className="small muted">{about}, adding up over time</p></div><div className="chips" role="group" aria-label="Show">{KINDS.filter(([id]) => id !== 'rider' || rows.some((r) => r.rider)).map(([id, label]) => <button key={id} className="chip" aria-pressed={kind === id} style={kind === id ? { background: COLOR[id], borderColor: COLOR[id], color: id === 'rider' ? '#14211b' : '#fff' } : undefined} onClick={() => setKind(id)}>{label}</button>)}</div></div>
          {raceSeries.length > 0 && raceRows.some((r) => r[kind]) ? <Race key={`${sample}${period}${kind}${measure}${zoom?.from}${focus?.kind === kind ? '' : focus?.id}`} rows={raceRows} kind={kind} measure={measure} series={raceSeries} format={format} label={bucket} focus={focus} onPick={pick} /> : <Empty title="Nothing in this period" />}
        </section>
        <div className="split">
          <section className="card pad"><h2>Where food travels</h2><p className="small muted" style={{ marginBottom: 12 }}><i className="dot" style={{ background: COLOR.farmer }} />Farms <i className="dot" style={{ background: COLOR.business }} />Kitchens. Thicker lines carry more.</p>{located ? <TradeMap rows={shown} measure={measure} format={format} onPick={pick} /> : <Empty title="These orders have no map location" />}</section>
          <section className="card pad"><h2>When kitchens order</h2><p className="small muted" style={{ marginBottom: 12 }}>Number of orders by day and time. Darker means busier.</p><BusyTimes rows={shown} /></section>
        </div>
        <section className="card pad"><h2>Who sells what to whom</h2><p className="small muted" style={{ marginBottom: 12 }}>From farm, through crop, to kitchen. Move over a name to follow its path.</p><Flow rows={shown} measure={measure} format={measure === 'orders' ? (n) => `${count(n)} sold` : format} onPick={pick} /></section>
      </>}
    </>
  );
}
