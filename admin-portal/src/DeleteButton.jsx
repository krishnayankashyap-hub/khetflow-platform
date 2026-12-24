import { useState } from 'react';
import { Dialog, Field, useAction } from '../../shared/ui/kit.jsx';

// Deletes one item for good, after asking for a reason.
export default function DeleteButton({ act, kind, id, role, name, note, onDone }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await act('delete_item', { kind, id, role, name, reason }); setOpen(false); onDone?.(); }, 'Deleted.');
  };
  if (act.readOnly) return null;
  return (
    <>
      <button type="button" className="btn small line bad" onClick={(e) => { e.stopPropagation(); setReason(''); setOpen(true); }}>Delete</button>
      {open && <span onClick={(e) => e.stopPropagation()}><Dialog title={`Delete ${name}?`} onClose={() => setOpen(false)}>
        <form className="stack" onSubmit={submit}>
          <p>This cannot be undone. {note}</p>
          <Field label="Reason (saved in the log)"><input className="input" required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="row"><button type="button" className="btn line" onClick={() => setOpen(false)}>Keep it</button><button className="btn bad" disabled={busy}>{busy ? 'Deleting…' : 'Delete forever'}</button></div>
        </form>
      </Dialog></span>}
    </>
  );
}
