// Where the driver is. With ask = false it stays quiet unless the driver already allowed it.
export async function whereAmI({ ask = true } = {}) {
  if (!navigator.geolocation) throw new Error('This phone cannot share its location. Please type the place.');
  if (!ask) {
    const state = await navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state, () => 'prompt');
    if (state !== 'granted') return null;
  }
  const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, () => no(new Error('Your location could not be read. Please type the place.')), { timeout: 10_000, maximumAge: 60_000 }));
  return [Math.round(pos.coords.latitude * 1e5) / 1e5, Math.round(pos.coords.longitude * 1e5) / 1e5];
}

export async function placeName([lat, lon]) {
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&lat=${lat}&lon=${lon}`, { signal: AbortSignal.timeout(8_000) });
  const a = (await res.json()).address || {};
  return [a.suburb || a.village || a.town || a.county, a.city || a.state_district, a.state].filter(Boolean).join(', ');
}
