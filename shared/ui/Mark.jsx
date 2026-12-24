// The KhetFlow logo: one leaf. "light" is for dark or green backgrounds.
export default function Mark({ size = 34, light = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="KhetFlow" fill="none" stroke={light ? '#fff' : '#00a870'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  );
}
