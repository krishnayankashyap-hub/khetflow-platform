import { useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Dialog, Field, toast, useAction } from '../../shared/ui/kit.jsx';
import { db } from './firebase/config';

const GROUPS = [
  ['orders', 'Orders and Milk Runs', 'Also payouts, codes and photos. Earnings, KhetScores and cash to hand over go back to the start.'],
  ['listings', 'Listings', 'All produce on sale, sold out or removed.'],
  ['complaints', 'Complaints', 'All messages and photos in them.'],
  ['people', 'Farmers, businesses and riders', 'Their profiles and logins. They must sign up again.']
];
// What each choice needs, so nothing is left pointing to something deleted.
const NEEDS = { listings: ['orders'], people: ['orders', 'listings', 'complaints'] };
const BACKUP = ['orders', 'payouts', 'checkouts', 'runs', 'listings', 'complaints', 'farmers', 'businesses', 'riders', 'transport_pools', 'transfers', 'verifications', 'issues', 'audit_log'];

export default function CleanData({ act, open: goTo }) {
  const [pick, setPick] = useState({});
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [busy, run] = useAction();
  const chosen = GROUPS.filter(([id]) => pick[id]);

  const toggle = (id, on) => setPick((p) => {
    const next = { ...p, [id]: on };
    if (on) (NEEDS[id] || []).forEach((n) => { next[n] = true; });
    else Object.entries(NEEDS).forEach(([other, needs]) => { if (needs.includes(id)) next[other] = false; });
    return next;
  });

  const backup = () => run(async () => {
    const data = {};
    for (const name of BACKUP) data[name] = (await getDocs(collection(db, name))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ savedAt: new Date().toISOString(), data })], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `khetflow-backup-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'Backup downloaded. It holds phone numbers and addresses, so keep it private.');

  const clean = (e) => {
    e.preventDefault();
    run(async () => {
      const { counts } = await act('clean_data', { choices: pick, confirm: word });
      const total = Object.values(counts).reduce((s, n) => s + n, 0);
      setOpen(false);
      setPick({});
      toast(total ? `Done. ${total} records were deleted.` : 'There was nothing to delete.');
    });
  };

  return (
    <>
    <div className="page-head"><div><h1>Clean data</h1><p>Delete one thing, or everything of one kind.</p></div></div>
    <section className="card pad stack"><div><h2>Delete one item</h2><p className="muted">Open a page and press the red <b>Delete</b> button next to the item. For orders, it is on every finished order.</p></div><div className="row wrap">{[['orders', 'Orders'], ['listings', 'Listings'], ['people', 'People'], ['complaints', 'Complaints'], ['runs', 'Milk Runs']].map(([id, label]) => <button key={id} type="button" className="btn line" onClick={() => goTo(id)}>{label}</button>)}</div></section>
    <section className="card pad stack" style={{ borderColor: '#e6bdb9' }}>
      <div><h2>Delete everything of one kind</h2><p className="muted">Deletes everything of the kinds you choose. This cannot be undone. Admin accounts, the activity log and mandi prices are kept.</p></div>
      <div className="stack tight">{GROUPS.map(([id, label, hint]) => <label key={id} className="choice"><input type="checkbox" checked={Boolean(pick[id])} onChange={(e) => toggle(id, e.target.checked)} /><span><b>{label}</b><br /><span className="small muted">{hint}</span></span></label>)}</div>
      <div className="row wrap">
        <button type="button" className="btn line" disabled={busy} onClick={backup}>Download a backup</button>
        <button type="button" className="btn line" onClick={() => setPick(Object.fromEntries(GROUPS.map(([id]) => [id, true])))}>Select all</button>
        <button type="button" className="btn bad" disabled={!chosen.length || busy} onClick={() => { setWord(''); setOpen(true); }}>Delete selected data</button>
      </div>
      {open && <Dialog title="Delete this data forever?" onClose={() => setOpen(false)}>
        <form className="stack" onSubmit={clean}>
          <ul style={{ paddingLeft: 20 }}>{chosen.map(([id, label]) => <li key={id}><b>{label}</b></li>)}</ul>
          <p>This is the live KhetFlow data. Nobody can bring it back afterwards.</p>
          <Field label="Type DELETE to confirm"><input className="input" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} /></Field>
          <div className="row"><button type="button" className="btn line" onClick={() => setOpen(false)}>Go back</button><button className="btn bad" disabled={busy || word !== 'DELETE'}>{busy ? 'Deleting…' : 'Delete forever'}</button></div>
        </form>
      </Dialog>}
    </section>
    </>
  );
}
