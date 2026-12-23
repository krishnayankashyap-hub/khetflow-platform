import { useMemo, useRef, useState } from 'react';
import { rupees } from '../../shared/api.js';
import { Empty } from '../../shared/ui/kit.jsx';
import { inFocus, MEASURES, niceMax, overTime, PERIODS, periodRange, rank, toRows, totals } from './insights.js';

const kgText = (n) => `${Math.round(n).toLocaleString('en-IN')} kg`;
const show = (measure, n) => (measure === 'money' ? rupees(Math.round(n)) : measure === 'kg' ? kgText(n) : Math.round(n).toLocaleString('en-IN'));
const short = (n) => (n >= 100_000 ? `${+(n / 100_000).toFixed(1)}L` : n >= 10_000 ? `${+(n / 1000).toFixed(1)}K` : n.toLocaleString('en-IN'));
const day = (t, opts = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('en-IN', opts);
const BOARDS = [
  ['farmer', 'Top farmers', { money: 'What they earned after the KhetFlow fee', kg: 'Weight sold', orders: 'Completed orders' }],
  ['business', 'Top businesses', { money: 'What they spent, with delivery', kg: 'Weight bought', orders: 'Completed orders' }],
  ['rider', 'Top riders', { money: 'What they earned from delivery', kg: 'Weight carried', orders: 'Deliveries' }],
  ['crop', 'Top crops', { money: 'Value of produce sold', kg: 'Weight sold', orders: 'Completed orders' }]
];

function Change({ now, before }) {
  if (before === null) return null;
  if (!before) return <span className="small muted">{now ? 'None in the period before' : ''}</span>;
  const pct = Math.round(((now - before) / before) * 100);
  return <span className="small muted">{pct === 0 ? 'Same as' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% from`} the period before</span>;
}

function Columns({ data, measure, period }) {
  const [at, setAt] = useState(null);
  const box = useRef(null);
  const top = niceMax(Math.max(...data.map((d) => d.value)));
  const label = (d) => (period === 'all' ? day(d.start, { month: 'long', year: 'numeric' }) : period === '90' ? `${day(d.start)} to ${day(d.end)}` : day(d.start, { weekday: 'long', day: 'numeric', month: 'short' }));
  const every = Math.ceil(data.length / 8);
  const move = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(data.length - 1, (i ?? -1) + (e.key === 'ArrowRight' ? 1 : -1))));
  };
  const d = at === null ? null : data[at];
  return (
    <div className="cols" ref={box} tabIndex={0} role="img" aria-label="Sales over time. Use the left and right arrow keys to read each bar, or open the table." onKeyDown={move} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}>
      {[4, 3, 2, 1, 0].map((n) => <div key={n} className="grid-line" style={{ top: 8 + 234 * (1 - n / 4) }}><span>{measure === 'money' ? '₹' : ''}{short((top / 4) * n)}</span></div>)}
      <div className="cols-plot">{data.map((b, i) => <div key={b.start} className={`col ${at === i ? 'on' : ''}`} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><i style={{ height: `${(b.value / top) * 100}%` }} />{i % every === 0 && <span>{period === 'all' ? day(b.start, { month: 'short', year: '2-digit' }) : day(b.start)}</span>}</div>)}</div>
      {d && <div className="tip" style={{ left: `clamp(80px, calc(52px + (100% - 52px) * ${(at + 0.5) / data.length}), calc(100% - 80px))` }}><b>{show(measure, d.value)}</b><span>{label(d)}</span>{measure !== 'orders' && <span>{d.orders} order{d.orders === 1 ? '' : 's'}</span>}</div>}
    </div>
  );
}

function Board({ kind, title, about, rows, measure, focus, setFocus }) {
  const { top, count } = useMemo(() => rank(rows, kind, measure), [rows, kind, measure]);
  const max = top[0]?.[measure] || 1;
  const chosen = focus?.kind === kind ? focus.id : null;
  return (
    <section className="card pad">
      <h2>{title}</h2><p className="small muted" style={{ marginBottom: 12 }}>{about[measure]}{count > top.length && `. Top ${top.length} of ${count}`}</p>
      {!top.length ? <Empty title="Nothing in this period" /> : <ol className="bars">{top.map((p, i) => (
        <li key={p.id}><button type="button" aria-pressed={chosen === p.id} className={chosen && chosen !== p.id ? 'dim' : ''} onClick={() => setFocus(chosen === p.id ? null : { kind, id: p.id, name: p.name })}
          title={`${p.name}: ${rupees(Math.round(p.money))}, ${kgText(p.kg)}, ${p.orders} order${p.orders === 1 ? '' : 's'}`}>
          <span className="rank num">{i + 1}</span><span className="who cut">{p.name}</span><span className="track"><i style={{ width: `${Math.max(1, (p[measure] / max) * 100)}%` }} /></span><b className="num">{show(measure, p[measure])}</b>
          <span className="more">{rupees(Math.round(p.money))}, {kgText(p.kg)}, {p.orders} order{p.orders === 1 ? '' : 's'}</span>
        </button></li>))}</ol>}
    </section>
  );
}

export default function Insights({ orders }) {
  const [period, setPeriod] = useState('30');
  const [measure, setMeasure] = useState('money');
  const [focus, setFocus] = useState(null);
  const [table, setTable] = useState(false);
  const rows = useMemo(() => toRows(orders), [orders]);
  const range = useMemo(() => periodRange(period), [period]);
  const current = useMemo(() => rows.filter((r) => r.at >= range.from), [rows, range]);
  const shown = useMemo(() => inFocus(current, focus), [current, focus]);
  const before = useMemo(() => (range.before === null ? null : totals(inFocus(rows.filter((r) => r.at >= range.before && r.at < range.from), focus))), [rows, range, focus]);
  const now = totals(shown);
  const series = useMemo(() => overTime(shown, period, measure), [shown, period, measure]);
  const name = MEASURES.find(([id]) => id === measure)[1].toLowerCase();

  return (
    <>
      <div className="page-head"><div><h1>Insights</h1><p>From completed orders{orders.length >= 300 ? ', among the newest 300' : ''}. Click any name to see only that person or crop.</p></div></div>
      <div className="row wrap" style={{ gap: 18 }}>
        <div className="chips" role="group" aria-label="Period">{PERIODS.map(([id, label]) => <button key={id} className="chip" aria-pressed={period === id} onClick={() => setPeriod(id)}>{label}</button>)}</div>
        <div className="chips" role="group" aria-label="Rank by">{MEASURES.map(([id, label]) => <button key={id} className="chip" aria-pressed={measure === id} onClick={() => setMeasure(id)}>{label}</button>)}</div>
        {focus && <button className="btn small" onClick={() => setFocus(null)}>Only {focus.name} ✕</button>}
      </div>
      <dl className="stats">{[['Sales, with delivery', rupees(Math.round(now.sales)), 'sales'], ['Produce sold', kgText(now.kg), 'kg'], ['Completed orders', now.orders, 'orders'], ['KhetFlow share', rupees(Math.round(now.share)), 'share']].map(([label, value, key]) => <div key={key}><dt>{label}</dt><dd>{value}</dd><Change now={now[key]} before={before && before[key]} /></div>)}</dl>
      <section className="card pad">
        <div className="row between wrap" style={{ marginBottom: 16 }}><div><h2>{measure === 'money' ? 'Sales' : measure === 'kg' ? 'Produce sold' : 'Completed orders'} over time</h2><p className="small muted">By order date, per {period === 'all' ? 'month' : period === '90' ? 'week' : 'day'}{focus ? `, only ${focus.name}` : ''}</p></div><button className="btn line small" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Show graph' : 'Show table'}</button></div>
        {!shown.length ? <Empty title="No completed orders in this period"><p>Choose a longer period to see more.</p></Empty> : table ? <div className="table-wrap" style={{ maxHeight: 300 }}><table><thead><tr><th>{period === 'all' ? 'Month' : period === '90' ? 'Week from' : 'Day'}</th><th className="r">Sales</th><th className="r">Weight</th><th className="r">Orders</th></tr></thead><tbody>{series.filter((b) => b.orders).map((b) => <tr key={b.start}><td>{day(b.start, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td className="r">{rupees(Math.round(b.money))}</td><td className="r">{kgText(b.kg)}</td><td className="r">{b.orders}</td></tr>)}</tbody></table></div> : <Columns key={`${period}${measure}${focus?.id}`} data={series} measure={measure} period={period} />}
      </section>
      <div className="split" aria-label={`Ranked by ${name}`}>{BOARDS.map(([kind, title, about]) => <Board key={kind} {...{ kind, title, about, measure, focus, setFocus }} rows={focus?.kind === kind ? current : shown} />)}</div>
    </>
  );
}
