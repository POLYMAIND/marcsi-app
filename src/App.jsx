import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, loadPolyos, loadGarmin, loadAm, sendInstruction, loadInstructions, ALLAPOT, ft, int, dec, has, longDate, shortDate, dayLetter, monthName, HRV_ALLAPOT } from './lib.js';

const ICONS = {
  ma: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>,
  cel: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  naptar: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  feladatok: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" /></>,
  en: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
};
const TABS = [
  { id: 'ma', label: 'Ma' },
  { id: 'naptar', label: 'Naptár' },
  { id: 'cel', label: 'Cél' },
  { id: 'feladatok', label: 'Feladatok' },
  { id: 'en', label: 'Én' },
];

const SLEEP_GOAL = 8;

function Icon({ name }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function Ring({ plan, done, label, color = '#E86F5A', soft = '#FCD9C9' }) {
  const c = 2 * Math.PI * 19;
  const clamp = (v) => Math.max(0, Math.min(1, v || 0));
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" role="img" aria-label={label}>
      <circle cx="24" cy="24" r="19" fill="none" stroke="#F3E8E6" strokeWidth="6" />
      {plan > 0 && <circle cx="24" cy="24" r="19" fill="none" stroke={soft} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${clamp(plan) * c} ${c}`} transform="rotate(-90 24 24)" />}
      {done > 0 && <circle cx="24" cy="24" r="19" fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${clamp(done) * c} ${c}`} transform="rotate(-90 24 24)" />}
    </svg>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');
  const [msg, setMsg] = useState('');
  const send = async (e) => {
    e.preventDefault();
    setState('sending');
    setMsg('');
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
    if (error) {
      setState('idle');
      setMsg('Nem sikerült elküldeni a belépő levelet. Próbáld újra egy perc múlva.');
    } else {
      setState('sent');
    }
  };
  return (
    <main className="login">
      <h1 className="title">Marcsi</h1>
      {state === 'sent' ? (
        <p className="muted" role="status">Elküldtem a belépő linket. Nyisd meg a levelet ezen a készüléken, és koppints a linkre.</p>
      ) : (
        <form onSubmit={send} className="card form">
          <label htmlFor="email" className="label">E-mail-cím</label>
          <input id="email" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
          <button type="submit" className="primary" disabled={state === 'sending'}>{state === 'sending' ? 'Küldöm…' : 'Belépő link kérése'}</button>
          {msg && <p className="error" role="alert">{msg}</p>}
        </form>
      )}
    </main>
  );
}

function Header({ over, title }) {
  return (
    <header className="head">
      <div className="over">{over}</div>
      <h1 className="title">{title}</h1>
    </header>
  );
}

function Notice({ children }) {
  return <p className="notice" role="status">{children}</p>;
}

function topThree(tasks) {
  const today = tasks.filter((t) => t.mikor === 'ma').sort((a, b) => b.netto - a.netto);
  const waiting = tasks.filter((t) => t.allapot === 'ügyfélre vár' && t.netto > 0 && t.mikor !== 'ma').sort((a, b) => b.netto - a.netto);
  const overdue = tasks.filter((t) => t.mikor === 'lejárt' && t.allapot !== 'ügyfélre vár').sort((a, b) => b.netto - a.netto || String(b.hatarido).localeCompare(String(a.hatarido)));
  const seen = new Set();
  return [...today, ...waiting, ...overdue].filter((t) => (seen.has(t.id) ? false : seen.add(t.id))).slice(0, 3);
}

function taskMeta(t) {
  const when = t.mikor === 'ma' ? 'ma' : t.hatarido ? shortDate(t.hatarido) : '';
  return [t.projekt, t.allapot === 'ügyfélre vár' ? 'ügyfélre vár' : when].filter(Boolean).join(' · ');
}

function TaskRow({ t, onDo }) {
  return (
    <li className="row">
      <div className="row-main">
        <div className="row-title">{t.cim}</div>
        <div className={`row-meta${t.mikor === 'lejárt' ? ' bad' : ''}`}>{taskMeta(t)}</div>
        {onDo && <button className="chip-btn" onClick={() => onDo(t)}>Csináld meg</button>}
      </div>
      {t.netto > 0 && <div className="row-sum">{ft(t.netto)}</div>}
    </li>
  );
}

function Uzenet({ draft, setDraft }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const refresh = useCallback(() => loadInstructions().then(setRows).catch(() => {}), []);
  useEffect(() => { refresh(); }, [refresh]);
  const waiting = rows.some((r) => r.allapot === 'uj' || r.allapot === 'folyamatban');
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(refresh, 20000);
    return () => clearInterval(t);
  }, [waiting, refresh]);
  const send = async (e) => {
    e.preventDefault();
    const szoveg = draft.szoveg.trim();
    if (!szoveg || busy) return;
    setBusy(true);
    setNote('');
    try {
      const r = await sendInstruction({ szoveg, tipus: draft.tipus, feladat_id: draft.feladat_id });
      setNote(r.elinditva ? 'Elküldve, már dolgozom rajta. Pár perc, és itt lesz az eredmény.' : 'Sorba tettem. Az azonnali indítás még nincs bekötve, ezért csak a következő futáskor veszem fel.');
      setDraft({ szoveg: '', tipus: draft.tipus, feladat_id: null });
      refresh();
    } catch (err) {
      setNote(err.message);
    }
    setBusy(false);
  };
  return (
    <section className="card" id="uzenet">
      <h2 className="h2">Üzenet Claude-nak</h2>
      <form onSubmit={send} className="msg-form">
        <div className="seg" role="group" aria-label="Mit kérsz">
          <button type="button" aria-pressed={draft.tipus === 'feladat'} onClick={() => setDraft({ ...draft, tipus: 'feladat' })}>Feladat</button>
          <button type="button" aria-pressed={draft.tipus === 'tanacs'} onClick={() => setDraft({ ...draft, tipus: 'tanacs', feladat_id: null })}>Üzleti tanács</button>
        </div>
        <label htmlFor="msg" className="label">{draft.tipus === 'tanacs' ? 'Mit kérdezel?' : 'Mit csináljak meg?'}</label>
        <textarea id="msg" className="input area" rows={3} value={draft.szoveg} onChange={(e) => setDraft({ ...draft, szoveg: e.target.value })} maxLength={4000} />
        <button type="submit" className="primary" disabled={busy || !draft.szoveg.trim()}>{busy ? 'Küldöm…' : 'Küldés'}</button>
        {note && <p className="muted" role="status">{note}</p>}
      </form>
      {rows.length > 0 && (
        <ul className="list">
          {rows.map((r) => (
            <li key={r.id} className="msg">
              <div className="between top"><div className="row-title">{r.szoveg.length > 110 ? `${r.szoveg.slice(0, 110)}…` : r.szoveg}</div><span className={`state s-${r.allapot}`}>{ALLAPOT[r.allapot] || r.allapot}</span></div>
              {r.eredmeny && <p className="result">{r.eredmeny}</p>}
              {r.link && /^https:\/\//.test(r.link) && <a className="link-a" href={r.link} target="_blank" rel="noopener noreferrer">Megnyitás</a>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function latestHealth(days) {
  if (!days.length) return null;
  const rev = [...days].reverse();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest' }).format(new Date());
  const night = rev.find((d) => has(d.alvas_ora)) || rev[0];
  const hrv = rev.find((d) => has(d.hrv_heti_atlag)) || night;
  const full = rev.find((d) => d.datum < today && has(d.lepes)) || rev[0];
  return { night, hrv, full, workouts: days.reduce((n, d) => n + (Number(d.edzesek_szama) || 0), 0) };
}

function Ma({ polyos, garmin, am, errors, go, draft, setDraft, doTask }) {
  const [open, setOpen] = useState(false);
  const cel = polyos?.cel;
  const top = useMemo(() => topThree(polyos?.feladatok || []), [polyos]);
  const h = useMemo(() => latestHealth(garmin || []), [garmin]);
  const hour = new Date().getHours();
  const hello = hour < 10 ? 'Jó reggelt' : hour < 18 ? 'Szia' : 'Jó estét';
  const lines = String(polyos?.napikep?.szoveg || '').split('\n').map((l) => l.replace(/\*\*/g, '').replace(/^#+\s*/, '').trim()).filter(Boolean);
  return (
    <>
      <Header over={longDate(polyos?.ma) || ' '} title={`${hello}, Marcsi`} />
      {errors.polyos && <Notice>{errors.polyos}</Notice>}
      <div className="grid2">
        <button className="card goal" onClick={() => go('cel')}>
          <div className="goal-top">
            <Ring plan={cel ? cel.betervezett / cel.cel : 0} done={cel ? cel.kesz / cel.cel : 0} label="A Polymaind-cél állása" />
            <div>
              <div className="label">Polymaind</div>
              <div className="pct">{cel ? `${Math.round((cel.betervezett / cel.cel) * 100)}%` : '–'}</div>
            </div>
          </div>
          <div className="big">{cel ? ft(cel.betervezett) : '–'}</div>
          <div className="muted">{cel ? `a ${int(cel.cel)} Ft-ból` : ' '}</div>
        </button>
        <button className="card goal" onClick={() => go('cel')}>
          <div className="goal-top">
            <Ring plan={0} done={am ? am.osszeg / am.cel_also : 0} label="Az Andor Marcsi-cél állása" color="#D9588A" />
            <div>
              <div className="label">Andor Marcsi</div>
              <div className="pct">{am ? `${Math.round((am.osszeg / am.cel_also) * 100)}%` : '–'}</div>
            </div>
          </div>
          <div className="big">{am ? ft(am.osszeg) : '–'}</div>
          <div className="muted">cél: 1–1,5 millió Ft</div>
        </button>
      </div>

      <section className="card">
        <h2 className="h2">A 3 legfontosabb</h2>
        {top.length ? <ul className="list">{top.map((t) => <TaskRow key={t.id} t={t} onDo={doTask} />)}</ul> : <p className="muted pad">{polyos ? 'Mára nincs sürgős tétel.' : 'Betöltés…'}</p>}
      </section>

      <Uzenet draft={draft} setDraft={setDraft} />

      {lines.length > 0 && (
        <section className="card">
          <button className="disclose" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="h2">Reggeli kép</span>
            <span className="muted">{open ? 'Bezárás' : 'Megnyitás'}</span>
          </button>
          {open && <div className="brief">{lines.map((l, i) => <p key={i} className={/^\d+\.\s/.test(l) && l.length < 70 ? 'brief-h' : ''}>{l}</p>)}</div>}
        </section>
      )}

      {errors.garmin && <Notice>{errors.garmin}</Notice>}
      <button className="card strip" onClick={() => go('en')}>
        <div><div className="label c-sleep">Alvás</div><div className={`big${h && Number(h.night.alvas_ora) >= SLEEP_GOAL ? ' good' : ''}`}>{h ? `${dec(h.night.alvas_ora)} ó` : '–'}</div></div>
        <div className="mid"><div className="label c-hrv">HRV</div><div className="big">{h ? `${int(h.hrv.hrv_heti_atlag)} ms` : '–'}</div></div>
        <div><div className="label c-steps">Lépés</div><div className="big">{h ? int(h.full.lepes) : '–'}</div></div>
      </button>
    </>
  );
}

function Cel({ polyos, am, errors }) {
  const [tab, setTab] = useState('poly');
  const cel = polyos?.cel;
  const max = Math.max(1, ...(cel?.projektek || []).map((p) => p.netto));
  return (
    <>
      <Header over={cel ? `${monthName(cel.honap)} · nettó` : ' '} title="Cél" />
      <div className="seg" role="group" aria-label="Melyik cél">
        <button aria-pressed={tab === 'poly'} onClick={() => setTab('poly')}>Polymaind</button>
        <button aria-pressed={tab === 'am'} onClick={() => setTab('am')}>Andor Marcsi</button>
      </div>
      {errors.polyos && <Notice>{errors.polyos}</Notice>}
      {tab === 'poly' ? (
        <>
          <section className="card">
            <div className="label">Polymaind Kft. · betervezve</div>
            <div className="hero"><span className="huge">{cel ? int(cel.betervezett) : '–'}</span><span className="hero-of">/ {cel ? int(cel.cel) : '–'} Ft</span></div>
            <div className="bar" role="img" aria-label="A cél betervezett és kész része">
              <div className="bar-a" style={{ width: `${cel ? Math.min(100, (cel.betervezett / cel.cel) * 100) : 0}%` }} />
              <div className="bar-b" style={{ width: `${cel ? Math.min(100, (cel.kesz / cel.cel) * 100) : 0}%` }} />
            </div>
            <div className="grid3">
              <div><div className="label">Kész</div><div className="mid-num">{cel ? int(cel.kesz) : '–'}</div></div>
              <div><div className="label">Nyitott</div><div className="mid-num">{cel ? int(cel.betervezett - cel.kesz) : '–'}</div></div>
              <div><div className="label bad">Hiányzik</div><div className="mid-num bad">{cel ? int(cel.hianyzik) : '–'}</div></div>
            </div>
          </section>
          <section className="card">
            <h2 className="h2">Ügyfelek</h2>
            <ul className="list">
              {(cel?.projektek || []).map((p) => (
                <li key={p.projekt} className="proj">
                  <div className="proj-top"><span className="row-title">{p.projekt}</span><span className="row-sum">{ft(p.netto)}</span></div>
                  <div className="proj-bar"><div style={{ width: `${Math.round((p.netto / max) * 100)}%`, background: p.kesz >= p.netto ? '#E86F5A' : '#FCD9C9' }} /></div>
                  <div className="row-meta">{p.kesz >= p.netto ? 'kész' : p.kesz > 0 ? `ebből kész: ${ft(p.kesz)}` : 'nyitott'}</div>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <>
          {errors.am && <Notice>{errors.am}</Notice>}
          <section className="card">
            <div className="label">Andor Marcsi EV · az andormarcsi.hu oktatási bevétele</div>
            <div className="hero"><span className="huge">{am ? int(am.osszeg) : '–'}</span><span className="hero-of">/ {am ? int(am.cel_also) : '–'} Ft</span></div>
            <div className="bar" role="img" aria-label="Az alsó cél teljesült része">
              <div className="bar-b" style={{ width: `${am ? Math.min(100, (am.osszeg / am.cel_also) * 100) : 0}%`, background: '#D9588A' }} />
            </div>
            <div className="grid3">
              <div><div className="label">Vásárlás</div><div className="mid-num">{am ? int(am.db) : '–'}</div></div>
              <div><div className="label">Alsó cél</div><div className="mid-num">{am ? int(am.cel_also) : '–'}</div></div>
              <div><div className="label">Felső cél</div><div className="mid-num">{am ? int(am.cel_felso) : '–'}</div></div>
            </div>
          </section>
          <section className="card">
            <h2 className="h2">Hónapok</h2>
            <ul className="list">
              {(am?.honapok || []).slice().reverse().map((m) => (
                <li key={m.honap} className="row">
                  <div className="row-main"><div className="row-title">{monthName(m.honap)}</div><div className="row-meta">{m.db} kiállított számla</div></div>
                  <div className="row-sum">{ft(m.osszeg)}</div>
                </li>
              ))}
            </ul>
            {am && !am.honapok.length && <p className="muted pad">Az elmúlt 100 napban nem volt kiállított számla.</p>}
          </section>
          <p className="foot">A weboldalon kiállított számlák összege, a számlán szereplő végösszeggel.</p>
        </>
      )}
    </>
  );
}

function Feladatok({ polyos, errors, onDo }) {
  const [tab, setTab] = useState('ma');
  const all = polyos?.feladatok || [];
  const groups = {
    ma: all.filter((t) => t.mikor === 'ma'),
    lejart: all.filter((t) => t.mikor === 'lejárt').sort((a, b) => String(b.hatarido).localeCompare(String(a.hatarido))),
    het: all.filter((t) => t.mikor === 'a héten'),
  };
  const defs = [['ma', 'Ma'], ['lejart', 'Lejárt'], ['het', 'A héten']];
  const rows = groups[tab];
  return (
    <>
      <Header over="PolyOS · a te feladataid" title="Feladatok" />
      <div className="seg" role="group" aria-label="Szűrő">
        {defs.map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label} <span className="count">{groups[id].length}</span></button>
        ))}
      </div>
      {errors.polyos && <Notice>{errors.polyos}</Notice>}
      <section className="card">
        {rows.length ? <ul className="list first">{rows.map((t) => <TaskRow key={t.id} t={t} onDo={onDo} />)}</ul> : <p className="muted pad">{polyos ? 'Itt most nincs tétel.' : 'Betöltés…'}</p>}
      </section>
      {tab === 'lejart' && polyos?.regi_lejart > 0 && <p className="foot">Ezen felül {polyos.regi_lejart} feladat 14 napnál régebben járt le.</p>}
    </>
  );
}

function En({ garmin, errors }) {
  const days = garmin || [];
  const h = latestHealth(days);
  const sleep = days.filter((d) => has(d.alvas_ora));
  const maxSleep = Math.max(SLEEP_GOAL, ...sleep.map((d) => Number(d.alvas_ora)));
  const sleepOk = h ? Number(h.night.alvas_ora) >= SLEEP_GOAL : false;
  const hrv = h?.hrv;
  const band = hrv && has(hrv.hrv_sav_also) && has(hrv.hrv_sav_felso);
  const lo = band ? Number(hrv.hrv_sav_also) : 0;
  const hi = band ? Number(hrv.hrv_sav_felso) : 0;
  const scaleMin = lo - (hi - lo);
  const scaleMax = hi + (hi - lo);
  const pos = (v) => `${Math.max(2, Math.min(98, ((Number(v) - scaleMin) / (scaleMax - scaleMin)) * 100))}%`;
  const state = hrv ? HRV_ALLAPOT[hrv.hrv_allapot] || '' : '';
  return (
    <>
      <Header over="Garmin" title="Én" />
      {errors.garmin && <Notice>{errors.garmin}</Notice>}
      {!h && !errors.garmin && <p className="muted pad">Betöltés…</p>}
      {h && (
        <>
          <section className="card">
            <div className="between">
              <div><div className="label c-sleep">Alvás · {shortDate(h.night.datum)}</div><div className={`huge${sleepOk ? ' good' : ''}`}>{dec(h.night.alvas_ora)} óra</div></div>
              <div className={`goal-note${sleepOk ? ' good' : ''}`}>{sleepOk ? 'megvan a 8 óra' : <>a 8 órához<br />{dec(SLEEP_GOAL - Number(h.night.alvas_ora))} óra hiányzik</>}</div>
            </div>
            <div className="bars-wrap">
              <div className="target" style={{ bottom: `${17 + Math.round((SLEEP_GOAL / maxSleep) * 56)}px` }} aria-hidden="true"><span>8 óra</span></div>
              <div className="bars" role="img" aria-label={`Alvás naponta a 8 órás célhoz képest: ${sleep.map((d) => `${dayLetter(d.datum)} ${dec(d.alvas_ora)} óra`).join(', ')}`}>
                {sleep.map((d) => (
                  <div key={d.datum} className="bar-col">
                    <div className="bar-val">{dec(d.alvas_ora)}</div>
                    <div className="bar-fill" style={{ height: `${Math.round((Number(d.alvas_ora) / maxSleep) * 56)}px`, background: Number(d.alvas_ora) >= SLEEP_GOAL ? '#1B7A3D' : d.datum === h.night.datum ? '#D9588A' : '#F6CADB' }} />
                    <div className="bar-day">{dayLetter(d.datum)}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <div className="between">
              <div><div className="label c-hrv">HRV · heti átlag</div><div className="huge sm">{int(hrv.hrv_heti_atlag)} ms</div></div>
              {state && <div className={`pill${hrv.hrv_allapot === 'BALANCED' ? ' ok' : ' warn'}`}>{state}</div>}
            </div>
            {band && (
              <>
                <div className="band" role="img" aria-label={`A heti átlag ${int(hrv.hrv_heti_atlag)} ezredmásodperc, a saját sávod ${int(lo)} és ${int(hi)} között van`}>
                  <div className="band-track" />
                  <div className="band-zone" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
                  {has(hrv.hrv_ejszakai) && <div className="band-dot" style={{ left: pos(hrv.hrv_ejszakai) }} />}
                  <div className="band-mark" style={{ left: pos(hrv.hrv_heti_atlag) }} />
                </div>
                <div className="between small"><span>a sávod {int(lo)}–{int(hi)} ms</span><span>{has(hrv.hrv_ejszakai) ? `ma éjjel ${int(hrv.hrv_ejszakai)} ms` : ''}</span></div>
              </>
            )}
          </section>

          <div className="grid3 tiles">
            <div className="card tile"><div className="label c-steps">Lépés</div><div className="big">{int(h.full.lepes)}</div><div className="tiny">{shortDate(h.full.datum)}</div></div>
            <div className="card tile"><div className="label c-stress">Stressz</div><div className="big">{int(h.full.atlag_stressz)}</div><div className="tiny">napi átlag</div></div>
            <div className="card tile"><div className="label c-spo2">Véroxigén</div><div className="big">{has(h.full.atlag_spo2) ? `${int(h.full.atlag_spo2)}%` : '–'}</div><div className="tiny">átlag</div></div>
          </div>
          <div className="grid3 tiles">
            <div className="card tile"><div className="label">Aktív</div><div className="big">{int(h.full.aktiv_kcal)}</div><div className="tiny">kcal</div></div>
            <div className="card tile"><div className="label">Nyugalmi</div><div className="big">{int(h.full.nyugalmi_kcal)}</div><div className="tiny">kcal</div></div>
            <div className="card tile"><div className="label">Edzés</div><div className="big">{int(h.workouts)}</div><div className="tiny">8 nap alatt</div></div>
          </div>
          {has(h.night.ciklus_nap) && <p className="foot">Ciklus: {int(h.night.ciklus_nap)}. nap.</p>}
        </>
      )}
    </>
  );
}

const WD = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function Naptar({ polyos, errors, onDo }) {
  const today = polyos?.ma || isoOf(new Date());
  const [view, setView] = useState('het');
  const [sel, setSel] = useState(null);
  const picked = sel || today;
  const byDay = useMemo(() => {
    const m = new Map();
    for (const t of polyos?.naptar || []) m.set(t.nap, [...(m.get(t.nap) || []), t]);
    return m;
  }, [polyos]);
  const cells = useMemo(() => {
    const first = new Date(`${today.slice(0, 7)}-01T12:00:00`);
    const start = new Date(first);
    start.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const weeks = Math.ceil((((first.getDay() + 6) % 7) + last.getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = isoOf(d);
      const rows = byDay.get(iso) || [];
      return { iso, num: d.getDate(), wd: WD[i % 7], inMonth: iso.slice(0, 7) === today.slice(0, 7), open: rows.filter((r) => !r.kesz).length, done: rows.filter((r) => r.kesz).length };
    });
  }, [today, byDay]);
  const idx = Math.max(0, cells.findIndex((c) => c.iso === picked));
  const week = cells.slice(Math.floor(idx / 7) * 7, Math.floor(idx / 7) * 7 + 7);
  const rows = byDay.get(picked) || [];
  const Day = ({ c, big }) => (
    <button className={`day${big ? ' big-day' : ''}${c.inMonth ? '' : ' out'}${c.iso === today ? ' today' : ''}`} aria-pressed={c.iso === picked} aria-label={`${longDate(c.iso)} ${c.open + c.done} tétel`} onClick={() => setSel(c.iso)}>
      {big && <span className="day-wd">{c.wd}</span>}
      <span className="day-num">{c.num}</span>
      <span className="dots"><i className={c.open ? 'dot open' : 'dot'} /><i className={c.done ? 'dot done' : 'dot'} /></span>
    </button>
  );
  return (
    <>
      <Header over={`${today.slice(0, 4)}. ${monthName(today).toLowerCase()}`} title="Naptár" />
      <div className="seg" role="group" aria-label="Nézet">
        <button aria-pressed={view === 'het'} onClick={() => setView('het')}>Hét</button>
        <button aria-pressed={view === 'honap'} onClick={() => setView('honap')}>Hónap</button>
      </div>
      {errors.polyos && <Notice>{errors.polyos}</Notice>}
      {view === 'het' ? (
        <div className="card cal" role="group" aria-label="A hét napjai"><div className="cal-grid">{week.map((c) => <Day key={c.iso} c={c} big />)}</div></div>
      ) : (
        <div className="card cal">
          <div className="cal-grid cal-head" aria-hidden="true">{WD.map((w) => <span key={w}>{w}</span>)}</div>
          <div className="cal-grid" role="group" aria-label="A hónap napjai">{cells.map((c) => <Day key={c.iso} c={c} />)}</div>
        </div>
      )}
      <div className="legend"><span><i className="dot open" />nyitott PolyOS-feladat</span><span><i className="dot done" />kész</span></div>
      <section className="card">
        <div className="between"><h2 className="h2 cap">{longDate(picked)}</h2><span className="muted">{rows.length ? `${rows.length} tétel` : ''}</span></div>
        {rows.length ? (
          <ul className="list">
            {rows.map((t) => (
              <li key={t.id} className={`row${t.kesz ? ' is-done' : ''}`}>
                <span className={`stripe${t.kesz ? ' done' : ''}`} aria-hidden="true" />
                <div className="row-main"><div className="row-title">{t.cim}</div><div className="row-meta">{[t.projekt, t.allapot].filter(Boolean).join(' · ')}</div>{onDo && !t.kesz && <button className="chip-btn" onClick={() => onDo(t)}>Csináld meg</button>}</div>
                {t.netto > 0 && <div className="row-sum">{ft(t.netto)}</div>}
              </li>
            ))}
          </ul>
        ) : <p className="muted pad">{polyos ? 'Erre a napra nincs PolyOS-határidő.' : 'Betöltés…'}</p>}
      </section>
      <p className="foot">Egyelőre a PolyOS-határidők látszanak. A Google Naptár és a Sikermaker tételei később kerülnek ide.</p>
    </>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [tab, setTab] = useState('ma');
  const [polyos, setPolyos] = useState(null);
  const [garmin, setGarmin] = useState(null);
  const [am, setAm] = useState(null);
  const [errors, setErrors] = useState({});
  const [draft, setDraft] = useState({ szoveg: '', tipus: 'feladat', feladat_id: null });
  const [jump, setJump] = useState(0);
  const doTask = useCallback((t) => {
    setDraft({ szoveg: `Végezd el ezt a feladatot: ${t.cim}${t.projekt ? ` (${t.projekt})` : ''}.`, tipus: 'feladat', feladat_id: t.id });
    setTab('ma');
    setJump((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!jump) return;
    document.getElementById('uzenet')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [jump]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const token = session?.access_token;
  const load = useCallback(async () => {
    if (!token) return;
    const [p, g, a] = await Promise.allSettled([loadPolyos(token), loadGarmin(), loadAm(token)]);
    if (p.status === 'fulfilled') setPolyos(p.value);
    if (g.status === 'fulfilled') setGarmin(g.value);
    if (a.status === 'fulfilled') setAm(a.value);
    setErrors({ polyos: p.status === 'rejected' ? p.reason.message : '', garmin: g.status === 'rejected' ? g.reason.message : '', am: a.status === 'rejected' ? a.reason.message : '' });
  }, [token]);

  useEffect(() => {
    load();
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [load]);

  if (session === undefined) return <main className="login"><p className="muted">Betöltés…</p></main>;
  if (!session) return <Login />;

  return (
    <div className="app">
      <main className="screen">
        {tab === 'ma' && <Ma polyos={polyos} garmin={garmin} am={am} errors={errors} go={setTab} draft={draft} setDraft={setDraft} doTask={doTask} />}
        {tab === 'naptar' && <Naptar polyos={polyos} errors={errors} onDo={doTask} />}
        {tab === 'cel' && <Cel polyos={polyos} am={am} errors={errors} />}
        {tab === 'feladatok' && <Feladatok polyos={polyos} errors={errors} onDo={doTask} />}
        {tab === 'en' && <En garmin={garmin} errors={errors} />}
        <button className="link" onClick={() => supabase.auth.signOut()}>Kilépés</button>
      </main>
      <nav className="tabs" aria-label="Fő menü">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }}>
            <Icon name={t.id} />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
