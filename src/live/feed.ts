// The live feeds. Everything is asked for from the browser without a key, and never more often than the MBTA allows: 20 requests a minute.
import { Busy, Pace } from './pace';
const MBTA = 'https://api-v3.mbta.com/', BIKES = 'https://gbfs.lyft.com/gbfs/2.3/bos/en/', KBOS = 'https://api.weather.gov/stations/KBOS/observations/latest', METEO = 'https://api.open-meteo.com/v1/forecast?latitude=42.31&longitude=-71.11&current=temperature_2m,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&hourly=snow_depth,visibility&forecast_hours=1&timezone=America/New_York';
/** A site owner with an MBTA key puts the address of the small proxy in proxy/ here at build time. The key itself never reaches the page. */
const SITE: string = import.meta.env.VITE_MBTA_PROXY ?? '', PROXY = SITE && !SITE.endsWith('/') ? SITE + '/' : SITE;

export type State = 'off' | 'wait' | 'ok' | 'down';
/** One source that is asked again and again while the page is in view. */
export class Source<T> {
  state: State = 'off'; data: T | null = null; /** When the last good answer came. */ at = 0; why = ''; private timer = 0; private run = 0; private busy = false; private miss = 0;
  constructor(readonly name: string, private pause: number | (() => number), private ask: (stop: AbortSignal) => Promise<T>, private got: (s: Source<T>) => void) { document.addEventListener('visibilitychange', () => { if (this.state === 'off') return; clearTimeout(this.timer); if (!document.hidden) void this.next(); }); }
  private get every() { return typeof this.pause === 'number' ? this.pause : this.pause(); }
  start() { if (this.state !== 'off') return; this.state = 'wait'; this.run++; void this.next(); }
  stop() { this.state = 'off'; this.run++; clearTimeout(this.timer); this.data = null; this.at = 0; this.miss = 0; }
  private async next() {
    if (this.busy || document.hidden || this.state === 'off') return; const age = Date.now() - this.at; if (this.at && age < this.every * .9) { this.timer = window.setTimeout(() => this.next(), this.every - age); return; }
    this.busy = true; let held = 0; const me = this.run, c = new AbortController(), t0 = performance.now(), kill = setTimeout(() => c.abort(), 15000);
    try { const d = await this.ask(c.signal); if (me === this.run) { this.data = d; this.at = Date.now(); this.state = 'ok'; this.why = ''; this.miss = 0; } }
    catch (e) { if (e instanceof Busy) { held = e.wait; this.why = 'busy'; } else if (me === this.run) { this.miss++; this.why = String((e as Error).message ?? e); if (this.miss > 1 || !this.at) this.state = 'down'; } }
    finally { clearTimeout(kill); this.busy = false; }
    if (me !== this.run) { if (this.state as State !== 'off') void this.next(); return; } this.got(this); if (this.state as State === 'off') return; clearTimeout(this.timer); this.timer = window.setTimeout(() => this.next(), held ? held + 50 : Math.max(500, this.every * Math.min(6, 2 ** Math.max(0, this.miss - 1)) - (performance.now() - t0)));   // a feed in trouble is asked less and less often
  }
}
async function json(u: string, stop?: AbortSignal) { const r = await fetch(u, { signal: stop, headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }

// Everyone on one wifi shares the MBTA's 20 questions a minute: see pace.ts. When they run out and this site has a proxy with a key, the proxy is asked for ten minutes instead. Otherwise it is left alone, so that a small one is enough.
export const pace = new Pace(); let relief = 0, away = 0;
/** The questions of this network are used up, and there is no proxy to help. */
export const crowded = () => pace.crowd && Date.now() > relief;
/** Time between two questions about vehicles, in milliseconds. */
export const every = () => crowded() ? pace.every : 10000;
async function mbta(q: string, keep: number, stop?: AbortSignal): Promise<any> {
  const o = { signal: stop, headers: { accept: 'application/vnd.api+json' } };
  if (Date.now() < relief) { try { const r = await fetch(PROXY + q, o); if (r.ok) return await r.json(); } catch (e) { if (stop?.aborted) throw e; } relief = 0; away = Date.now() + 3e5; }   // the proxy is in trouble: back to the MBTA itself
  const w = pace.wait(keep); if (w) throw new Busy(w); pace.ask(); const r = await fetch(MBTA + q, o); if (r.ok) { pace.yes(); return r.json(); } if (r.status !== 429) throw new Error(`HTTP ${r.status}`);
  pace.no(); if (PROXY && Date.now() > away) { relief = Date.now() + 6e5; return mbta(q, keep, stop); } throw new Busy(pace.wait());
}

export interface Report { id: string; route: string; dir: number; lat: number; lon: number; head: number | null; at: number; label: string; cars: string[]; status: string; stop: string | null; trip: string | null; shape: string | null; to: string; name: string; full: string | null }
const rel = (o: any, k: string): string | null => o.relationships?.[k]?.data?.id ?? null;
export async function vehicles(routes: string[], stop?: AbortSignal): Promise<Report[]> {
  const j = await mbta(`vehicles?filter[route]=${routes.join(',')}&include=trip&fields[vehicle]=bearing,latitude,longitude,label,current_status,updated_at,direction_id,occupancy_status,carriages&fields[trip]=headsign,name`, 0, stop), trips = new Map<string, any>((j.included ?? []).map((t: any) => [t.id, t]));
  return j.data.filter((v: any) => v.attributes.latitude && rel(v, 'route')).map((v: any): Report => { const a = v.attributes, t = rel(v, 'trip'), T = t ? trips.get(t) : null; return { id: v.id, route: rel(v, 'route')!, dir: a.direction_id ?? 0, lat: a.latitude, lon: a.longitude, head: a.bearing, at: Date.parse(a.updated_at), label: a.label ?? '', cars: (a.carriages ?? []).map((c: any) => String(c.label)), status: a.current_status, stop: rel(v, 'stop'), trip: t, shape: T ? rel(T, 'shape') : null, to: T?.attributes.headsign ?? '', name: T?.attributes.name ?? '', full: a.occupancy_status }; });
}
export interface Alert { text: string; effect: string; severity: number; url: string | null; routes: Set<string>; stops: Set<string> }
export async function alerts(routes: string[], stop?: AbortSignal): Promise<Alert[]> {
  const j = await mbta(`alerts?filter[route]=${routes.join(',')}&filter[activity]=BOARD,EXIT,RIDE&filter[datetime]=NOW&fields[alert]=header,effect,severity,informed_entity,url`, 0, stop);
  return j.data.map((d: any): Alert => { const a = d.attributes, e = a.informed_entity ?? []; return { text: a.header, effect: a.effect, severity: a.severity, url: a.url, routes: new Set(e.map((x: any) => x.route).filter(Boolean)), stops: new Set(e.map((x: any) => x.stop).filter(Boolean)) }; }).sort((a: Alert, b: Alert) => b.severity - a.severity);
}
export interface Arrival { route: string; to: string; at: number | null; leaves: boolean; status: string | null; gone: boolean; vehicle: string | null; platform: string | null; dir: number; seq: number; trip: string | null }
const read = (j: any): Arrival[] => { const T = new Map<string, any>((j.included ?? []).filter((x: any) => x.type === 'trip').map((t: any) => [t.id, t])); return j.data.map((p: any): Arrival => { const a = p.attributes, t = a.arrival_time ?? a.departure_time; return { route: rel(p, 'route')!, to: T.get(rel(p, 'trip') ?? '')?.attributes.headsign ?? '', at: t ? Date.parse(t) : null, leaves: !a.arrival_time && !!a.departure_time, status: a.status ?? null, gone: a.schedule_relationship === 'CANCELLED' || a.schedule_relationship === 'SKIPPED', vehicle: rel(p, 'vehicle'), platform: rel(p, 'stop'), dir: a.direction_id, seq: a.stop_sequence ?? 0, trip: rel(p, 'trip') }; }); };
/** Live arrivals at a stop or station. */
export const arrivals = async (id: string, stop?: AbortSignal) => read(await mbta(`predictions?filter[stop]=${id}&include=trip&fields[trip]=headsign&sort=time&page[limit]=60`, 7, stop));
/** The stops a vehicle still has ahead of it. */
export const ahead = async (trip: string, stop?: AbortSignal) => read(await mbta(`predictions?filter[trip]=${trip}&sort=stop_sequence&page[limit]=60`, 7, stop));
/** The next trips on the timetable, for when nothing live is on its way. */
export async function timetable(id: string, stop?: AbortSignal) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }), hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), now = new Date(), h = Number(hm.format(now).slice(0, 2)), late = h < 3, d = late ? new Date(+now - 864e5) : now, min = late ? `${h + 24}:${hm.format(now).slice(3)}` : hm.format(now);   // the T's day runs past midnight
  const ask = async (date: string, from: string) => read(await mbta(`schedules?filter[stop]=${id}&filter[date]=${date}&filter[min_time]=${from}&include=trip&fields[trip]=headsign&sort=departure_time&page[limit]=12`, 6, stop)); const a = (await ask(day.format(d), min)).filter(x => x.at && x.at > +now); return a.length ? a : ask(day.format(new Date(+d + 864e5)), '03:00');
}

export interface Dock { id: string; name: string; x: number; y: number; bikes: number; electric: number; docks: number; broken: number; open: boolean; at: number }
let info: Map<string, any> | null = null;
export async function docks(ll: (lon: number, lat: number) => [number, number], stop?: AbortSignal): Promise<Dock[]> {
  info ??= new Map((await json(BIKES + 'station_information.json', stop)).data.stations.map((s: any) => [s.station_id, s])); const out: Dock[] = [];
  for (const s of (await json(BIKES + 'station_status.json', stop)).data.stations) { const i = info.get(s.station_id); if (!i || !s.is_installed) continue; const [x, y] = ll(i.lon, i.lat); if (x < -2300 || x > 2600 || y < -3300 || y > 3300) continue; const e = s.num_ebikes_available ?? 0; out.push({ id: s.station_id, name: i.name, x, y, bikes: Math.max(0, s.num_bikes_available - e), electric: e, docks: s.num_docks_available, broken: s.num_bikes_disabled ?? 0, open: !!s.is_renting, at: s.last_reported * 1000 }); } return out;
}

/** The weather as the picture needs it. Amounts run from 0 to 1. wind is where the air moves to, in metres a second. */
export interface Weather { text: string; from: string; at: number; temp: number | null; cloud: number; rain: number; snow: number; wet: number; depth: number; sight: number; wind: [number, number]; gust: number }
const COVER: Record<string, number> = { CLR: 0, SKC: 0, FEW: .18, SCT: .4, BKN: .75, OVC: 1, VV: 1 }, WMO: Record<number, string> = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
const blow = (kmh: number, deg: number | null): [number, number] => { const a = (deg ?? 0) * Math.PI / 180, v = kmh / 3.6; return deg === null ? [v, 0] : [-Math.sin(a) * v, -Math.cos(a) * v]; };
/** How strongly it rains and snows, from the words in a report. */
export function falling(t: string) { const s = t.toLowerCase(), k = /light|drizzle|mist/.test(s) ? .35 : /heavy/.test(s) ? 1 : .65, snow = /snow|flurr|ice pellet|sleet|grains/.test(s), rain = /rain|drizzle|shower|thunder|sleet/.test(s) && !/snow shower/.test(s); return { rain: rain ? (snow ? k * .6 : k) : 0, snow: snow ? (rain ? k * .6 : k) : 0 }; }
export function fromKbos(j: any, depth: number, now = Date.now()): Weather {
  const p = j.properties, at = Date.parse(p.timestamp); if (now - at > 2.5 * 36e5) throw new Error('old report'); const v = (k: string): number | null => p[k]?.value ?? null, L = (p.cloudLayers ?? []) as { amount: string }[], text = p.textDescription || 'No description'; if (!p.textDescription && v('temperature') === null) throw new Error('empty report');
  const f = falling([text, ...(p.presentWeather ?? []).map((w: any) => `${w.intensity ?? ''} ${w.weather ?? ''}`.replace(/_/g, ' '))].join(' ')), last = v('precipitationLastHour') ?? 0; return { text, from: 'Logan Airport', at, temp: v('temperature'), cloud: L.length ? Math.max(...L.map(l => COVER[l.amount] ?? .5)) : /cloudy|overcast/i.test(text) ? .8 : 0, ...f, wet: f.rain ? .5 + .5 * f.rain : last > .2 && (v('temperature') ?? 5) > 0 ? .4 : f.snow && (v('temperature') ?? 0) > .5 ? .35 : 0, depth, sight: v('visibility') ?? 16000, wind: blow(v('windSpeed') ?? 0, v('windDirection')), gust: (v('windGust') ?? 0) / 3.6 };
}
export function fromMeteo(j: any): Weather { const c = j.current, text = WMO[c.weather_code] ?? 'Unknown', f = falling(text), [d, t] = [j.hourly?.snow_depth?.[0] ?? 0, j.hourly?.visibility?.[0] ?? 16000]; return { text, from: 'the Open-Meteo forecast model', at: Date.parse(c.time + new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'longOffset' }).format(new Date()).match(/GMT(.*)/)![1]), temp: c.temperature_2m, cloud: c.cloud_cover / 100, ...f, wet: f.rain ? .5 + .5 * f.rain : 0, depth: d, sight: [45, 48].includes(c.weather_code) ? Math.min(t, 900) : t, wind: blow(c.wind_speed_10m, c.wind_direction_10m), gust: 0 }; }
/** The report from Logan Airport, or the forecast model when that fails. Only the model knows how deep the snow lies, so it is asked for that as well. */
export async function weather(stop?: AbortSignal): Promise<Weather> { const [k, m] = await Promise.allSettled([json(KBOS, stop), json(METEO, stop)]), model = m.status === 'fulfilled' ? fromMeteo(m.value) : null; try { if (k.status === 'fulfilled') return fromKbos(k.value, model?.depth ?? 0); } catch { /* the model answers instead */ } if (model) return model; throw new Error('no weather source answered'); }
