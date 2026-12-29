// Three short pieces written for this map, as chords and a melody. They are played by the soft piano in sound.ts.
/** when it starts and how long it lasts in beats, its pitch in hertz, its loudness, and 1 for the strings */
export type Note = [beat: number, hz: number, long: number, loud: number, pad: number];
export interface Tune { name: string; bpm: number; length: number; notes: Note[] }
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = (n: string) => { const m = /^([A-G])([#b]?)(\d)$/.exec(n)!; return 440 * 2 ** ((STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9) / 12); };
/** chords: one for each bar, low notes first. sway: which note of the chord falls on each half beat. air: one string for each bar, "note:beats", r for a rest. */
function write(name: string, bpm: number, per: number, sway: number[], form: string, parts: Record<string, { chords: string[]; air: string[] }>): Tune {
  const notes: Note[] = []; let bar = 0; for (const f of form) { const P = parts[f.toUpperCase()], still = f !== f.toUpperCase(); P.chords.forEach((c, i) => { const N = c.split(' ').map(hz), at = (bar + i) * per; notes.push([at, N[0], per, .16, 0]); sway.forEach((k, j) => { if (k > 0) notes.push([at + j / 2, N[Math.min(k, N.length - 1)], 1, .070 + (j % 4 ? 0 : .018), 0]); }); notes.push([at, N[1], per, .010, 1], [at, N[N.length - 1], per, .008, 1]); if (still) return; let b = at; for (const w of P.air[i].split(' ')) { const [n, d] = w.split(':'); if (n !== 'r') notes.push([b, hz(n), Number(d), .20 - (b - at) * .008, 0]); b += Number(d); } }); bar += P.chords.length; }
  notes.push([bar * per, hz(parts.A.chords[0].split(' ')[0]), 6, .15, 0], [bar * per + .5, hz(parts.A.chords[0].split(' ')[1]), 6, .10, 0], [bar * per + 1, hz(parts.A.chords[0].split(' ').pop()!), 6, .10, 0]); return { name, bpm, length: bar * per + 6, notes: notes.sort((a, b) => a[0] - b[0]) };
}
export const TUNES: Tune[] = [
  write('Centre Street, Morning', 74, 4, [0, 1, 2, 3, 4, 3, 2, 1], 'IABAbA', {
    I: { chords: ['D2 A2 F#3 A3 D4', 'D2 A2 G3 B3 D4'], air: ['r:4', 'r:4'] },
    A: { chords: ['D2 A2 F#3 A3 E4', 'C#2 A2 E3 A3 C#4', 'B1 F#2 D3 A3 D4', 'G1 D2 B2 F#3 B3', 'F#2 D3 F#3 A3 D4', 'E2 B2 G3 B3 D4', 'G2 D3 G3 B3 F#4', 'A1 E2 G3 C#4 E4'], air: ['r:1 A4:1 B4:.5 D5:1.5', 'E5:2 C#5:1 A4:1', 'D5:1.5 B4:.5 F#4:2', 'r:1 B4:1 D5:1 F#5:1', 'F#5:2.5 E5:.5 D5:1', 'E5:1.5 D5:.5 B4:2', 'r:1 B4:1 D5:1 E5:1', 'D5:2 C#5:2'] },
    B: { chords: ['B1 F#2 D3 F#3 A3', 'G1 D2 B2 D3 G3', 'D2 A2 F#3 A3 D4', 'A1 E2 C#3 E3 A3', 'B1 F#2 D3 F#3 B3', 'G1 D2 B2 F#3 A3', 'E2 B2 G3 B3 E4', 'A1 E2 D3 E3 A3'], air: ['D5:1 F#5:2 E5:1', 'D5:1.5 B4:.5 G4:2', 'A4:1 D5:1 F#5:1.5 A5:.5', 'G5:1 E5:3', 'F#5:2 D5:1 E5:1', 'B4:3 A4:1', 'G4:1 B4:1 D5:1 G5:1', 'E5:2 r:2'] } }),
  write('Pond Light', 88, 3, [0, 2, 3, 4, 3, 2], 'IAABaA', {
    I: { chords: ['F2 C3 A3 C4 E4', 'F2 C3 G3 A3 E4', 'F2 C3 A3 C4 E4', 'F2 C3 G3 A3 C4'], air: ['r:3', 'r:3', 'r:3', 'r:3'] },
    A: { chords: ['F2 C3 A3 C4 E4', 'A2 E3 G3 C4 E4', 'Bb2 F3 A3 D4 F4', 'C3 G3 A3 D4 E4', 'F2 C3 A3 C4 E4', 'D2 A2 F3 A3 E4', 'G2 D3 F3 Bb3 D4', 'C2 G2 F3 Bb3 D4'], air: ['C5:2 A4:1', 'C5:1 E5:2', 'D5:2 F5:1', 'E5:3', 'A5:2 G5:1', 'F5:1 E5:1 C5:1', 'D5:2 Bb4:1', 'C5:3'] },
    B: { chords: ['Bb2 F3 A3 D4 F4', 'A2 E3 G3 C4 E4', 'G2 D3 F3 Bb3 D4', 'F2 C3 E3 A3 C4', 'Bb2 F3 A3 D4 F4', 'C3 G3 C4 E4 G4', 'D2 A2 F3 A3 D4', 'C2 G2 E3 G3 C4'], air: ['F5:2 D5:1', 'E5:2 C5:1', 'D5:1 Bb4:1 D5:1', 'C5:3', 'D5:1 F5:1 A5:1', 'G5:2 E5:1', 'F5:2 D5:1', 'E5:3'] } }),
  write('Last Train to Forest Hills', 60, 4, [0, 0, 2, 0, 3, 0, 4, 3], 'IABaA', {
    I: { chords: ['A1 E2 C3 G3 B3', 'F1 C2 A2 E3 G3'], air: ['r:4', 'r:4'] },
    A: { chords: ['A1 E2 C3 G3 B3', 'F1 C2 A2 E3 G3', 'C2 G2 E3 G3 C4', 'G1 D2 B2 E3 G3', 'A1 E2 C3 G3 B3', 'F1 C2 A2 E3 A3', 'D2 A2 F3 C4 E4', 'E2 B2 E3 G#3 B3'], air: ['E5:3 D5:1', 'C5:4', 'r:1 E5:1 G5:2', 'D5:4', 'r:2 C5:1 B4:1', 'A4:3 C5:1', 'F5:2 E5:2', 'B4:2 G#4:2'] },
    B: { chords: ['F1 C2 A2 E3 G3', 'G1 D2 B2 D3 G3', 'E2 B2 G3 B3 D4', 'A1 E2 C3 E3 A3', 'F1 C2 A2 C3 F3', 'G1 D2 B2 D3 G3', 'C2 G2 E3 G3 C4', 'E2 B2 D3 G#3 B3'], air: ['A5:2 G5:2', 'B4:1 D5:1 G5:2', 'G5:1.5 F#5:.5 E5:2', 'C5:4', 'A4:1 C5:1 F5:2', 'D5:3 E5:1', 'E5:4', 'r:4'] } }),
];
