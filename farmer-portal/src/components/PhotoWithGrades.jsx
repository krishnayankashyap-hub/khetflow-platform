import { GRADE_STYLE } from '../lib/gradeStyle';

// Above this many pieces, small dots are shown so the photo stays easy to see.
const MANY = 16;

export default function PhotoWithGrades({ photo }) {
  const many = photo.items.length > MANY;
  return (
    <div className="relative inline-block rounded-2xl overflow-hidden border border-white/15 shrink-0">
      <img src={photo.image} alt="Scanned produce" className="block max-h-[38vh] max-w-[calc(100vw-2rem)] w-auto h-auto" />
      {photo.items.map((item, idx) => {
        const [x1, y1, x2, y2] = item.box;
        const style = GRADE_STYLE[item.grade];
        return (
          <div
            key={idx}
            title={item.checked ? `${item.crop_name}, ${style.label}: ${item.defect_tag}` : item.crop_name}
            className={`absolute rounded-lg flex items-center justify-center ${many ? 'border' : 'border-2'} ${item.checked ? style.box : 'border-white/60'}`}
            style={{ left: `${x1 / 10}%`, top: `${y1 / 10}%`, width: `${(x2 - x1) / 10}%`, height: `${(y2 - y1) / 10}%`, zIndex: 100 - Math.round(((x2 - x1) * (y2 - y1)) / 10000) }}
          >
            {item.checked && (many ? <span className={`w-2 h-2 rounded-full border border-white shadow ${style.dot}`} /> : <span className={`w-5 h-5 rounded-full border-2 border-white text-[9px] font-black text-white flex items-center justify-center shadow-lg ${style.dot}`}>{item.grade}</span>)}
          </div>
        );
      })}
    </div>
  );
}
