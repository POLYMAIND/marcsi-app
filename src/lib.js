import { createClient } from '@supabase/supabase-js';

// A „Marcsi" Supabase-projekt: belépés és Garmin-adatok. Ez a kulcs nyilvános (publishable),
// az adatokat a sorszintű szabályok (RLS) védik: csak a tulajdonos fiókja olvashat.
const MARCSI_URL = 'https://ieqsroicadtsiadbwyai.supabase.co';
const MARCSI_KEY = 'sb_publishable_V3Ondr0d6ueEBi9JZNt3RA_-SB1rEPO';

// PolyOS: csak olvasó függvény, amely a fenti belépést ellenőrzi.
const POLYOS_FN = 'https://ckgzeacerxfdrfvdeooo.supabase.co/functions/v1/marcsi-app-adat';

// andormarcsi.hu: csak olvasó függvény a havi oktatási bevételhez, ugyanezzel a belépéssel.
const AM_FN = 'https://ybwlaymgycawfjystdbc.supabase.co/functions/v1/marcsi-app-bevetel';

export const supabase = createClient(MARCSI_URL, MARCSI_KEY);

export async function loadAm(token) {
  const res = await fetch(AM_FN, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Az andormarcsi.hu bevétele most nem érhető el.');
  return body;
}

export async function loadPolyos(token) {
  const res = await fetch(POLYOS_FN, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'A PolyOS-adatok most nem érhetők el.');
  return body;
}

export async function loadGarmin() {
  const from = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('garmin_napi')
    .select('datum, lepes, aktiv_kcal, nyugalmi_kcal, atlag_stressz, atlag_spo2, alvas_ora, hrv_ejszakai, hrv_heti_atlag, hrv_allapot, hrv_sav_also, hrv_sav_felso, ciklus_nap, edzesek_szama')
    .gte('datum', from)
    .order('datum');
  if (error) throw new Error('A Garmin-adatok most nem érhetők el.');
  return data || [];
}

const HU = new Intl.NumberFormat('hu-HU');
const HU1 = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 });
const empty = (v) => v === null || v === undefined || v === '' || Number.isNaN(Number(v));
export const ft = (v) => (empty(v) ? '–' : `${HU.format(Math.round(Number(v)))} Ft`);
export const int = (v) => (empty(v) ? '–' : HU.format(Math.round(Number(v))));
export const dec = (v) => (empty(v) ? '–' : HU1.format(Number(v)));
export const has = (v) => !empty(v);

const NAPOK = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const HONAPOK = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const parse = (iso) => new Date(`${iso}T12:00:00`);
export const longDate = (iso) => {
  if (!iso) return '';
  const d = parse(iso);
  return `${NAPOK[d.getDay()]}, ${HONAPOK[d.getMonth()]} ${d.getDate()}.`;
};
export const shortDate = (iso) => {
  if (!iso) return '';
  const d = parse(iso);
  return `${HONAPOK[d.getMonth()].slice(0, 3)}. ${d.getDate()}.`;
};
export const dayLetter = (iso) => ['V', 'H', 'K', 'Sze', 'Cs', 'P', 'Szo'][parse(iso).getDay()];
export const monthName = (ym) => {
  const m = HONAPOK[Number(String(ym).slice(5, 7)) - 1] || '';
  return m.charAt(0).toUpperCase() + m.slice(1);
};
export const HRV_ALLAPOT = { BALANCED: 'kiegyensúlyozott', UNBALANCED: 'kiegyensúlyozatlan', LOW: 'alacsony', POOR: 'gyenge' };
