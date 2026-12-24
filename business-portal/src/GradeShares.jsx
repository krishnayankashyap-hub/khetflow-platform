// How much of an unsorted sack is Grade B, Grade C and reject. With kg, also what that means for this amount.
const GRADES = [['B', 'Grade B', 'var(--good)'], ['C', 'Grade C', 'var(--amber)'], ['R', 'Reject', 'var(--red)']];

export default function GradeShares({ mix, kg, brief }) {
  const shown = GRADES.filter(([g]) => mix[g] > 0);
  return (
    <div className="shares">
      <div className="shares-bar" aria-hidden="true">{shown.map(([g, , c]) => <span key={g} style={{ width: `${mix[g]}%`, background: c }} />)}</div>
      <p className="num">{shown.map(([g, label, c]) => <span key={g}><i style={{ background: c }} /><b>{mix[g]}%</b> {brief ? (g === 'R' ? 'reject' : g) : label}{kg > 0 && ` (${Math.round((kg * mix[g]) / 10) / 10} kg)`}</span>)}</p>
    </div>
  );
}
