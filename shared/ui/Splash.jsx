// The first moment of every app: the leaf breathes until the page is ready.
import Mark from './Mark.jsx';
import './splash.css';

export default function Splash() {
  return <div className="splash" role="status" aria-label="Loading"><Mark size={64} /></div>;
}
