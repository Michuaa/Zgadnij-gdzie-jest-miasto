"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, Clock3, MapPin, RotateCcw, Trophy } from "lucide-react";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="map-loading"><span className="map-pin"><MapPin size={20} /></span><strong>ŁADOWANIE MAPY</strong></div> });
type Point = { lat: number; lng: number };
type RoundResult = { city_name: string; lat: number; lng: number; distance_km: number; points: number; total_score: number; finished: boolean; next_round: number | null; next_city_name: string | null };
type Game = { game_id: string; round_number: number; city_name: string };
type RankingEntry = { nickname: string; score: number };
const ROUND_DURATION = 60;
const CENTER_GUESS: Point = { lat: 52.1, lng: 19.4 };

async function postJson<T>(url: string, body: object): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Wystąpił błąd.");
  return data as T;
}

export default function Home() {
  const [nickname, setNickname] = useState("");
  const [game, setGame] = useState<Game | null>(null);
  const [selected, setSelected] = useState<Point | null>(null);
    const [result, setResult] = useState<RoundResult | null>(null);
    const [history, setHistory] = useState<RoundResult[]>([]);
  const [ranking, setRanking] = useState<RankingEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [roundStartedAt, setRoundStartedAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(ROUND_DURATION);
  const timeoutHandled = useRef(false);
  const submitGuessRef = useRef<(expired?: boolean) => Promise<void>>(async () => {});

  async function loadRanking() {
    const response = await fetch("/api/ranking");
    if (response.ok) setRanking(await response.json());
  }
  useEffect(() => { void loadRanking().catch(() => setRanking([])); }, []);

  useEffect(() => {
    if (!game || result || roundStartedAt === null) return;
    const updateTimer = () => setSecondsLeft(Math.max(0, Math.ceil((ROUND_DURATION * 1000 - (Date.now() - roundStartedAt)) / 1000)));
    updateTimer();
    const interval = window.setInterval(updateTimer, 250);
    return () => window.clearInterval(interval);
  }, [game, result, roundStartedAt]);

  useEffect(() => {
    if (secondsLeft !== 0 || !game || result || busy || timeoutHandled.current) return;
    timeoutHandled.current = true;
    void submitGuessRef.current(true);
  }, [secondsLeft, game, result, busy]);

  async function startGame(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      setGame(await postJson<Game>("/api/game/start", { nickname }));
      setResult(null); setHistory([]); setSelected(null);
      timeoutHandled.current = false; setSecondsLeft(ROUND_DURATION); setRoundStartedAt(Date.now());
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Nie udało się rozpocząć gry."); }
    finally { setBusy(false); }
  }

  async function submitGuess(expired = false) {
    if (!game || (!selected && !expired)) return;
    const guess = selected ?? CENTER_GUESS;
    setBusy(true); setError("");
    try {
      const elapsedSeconds = Math.min(ROUND_DURATION, Math.floor((Date.now() - (roundStartedAt ?? Date.now())) / 1000));
      const answer = await postJson<RoundResult>("/api/game/guess", { gameId: game.game_id, roundNumber: game.round_number, lat: guess.lat, lng: guess.lng, elapsedSeconds });
      setResult(answer);
      setHistory((current) => [...current, answer]);
      if (answer.finished) await loadRanking();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Nie udało się zatwierdzić strzału."); }
    finally { setBusy(false); }
  }
  submitGuessRef.current = submitGuess;

  function nextRound() {
    if (!result?.next_round || !result.next_city_name) return;
    setGame((current) => current && { ...current, round_number: result.next_round!, city_name: result.next_city_name! });
    setSelected(null); setResult(null);
    timeoutHandled.current = false; setSecondsLeft(ROUND_DURATION); setRoundStartedAt(Date.now());
  }
  function resetGame() { setGame(null); setSelected(null); setResult(null); setHistory([]); setError(""); setRoundStartedAt(null); }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#start"><span className="brand-mark"><MapPin size={19} /></span> ATLAS / PL</a>
        <span className="top-note">GEOGRAFICZNA GRA ZRĘCZNOŚCIOWA</span>
        <a className="ranking-link" href="#ranking"><Trophy size={16} /> Ranking</a>
      </header>
      <section className="game" id="start">
        <div className="game-head"><div><p className="eyebrow">POLSKA · 5 RUND · BEZ PODPOWIEDZI</p><h1>Zgadnij, gdzie<br /><em>jest miasto.</em></h1></div><div className="score-chip"><span>TWÓJ WYNIK</span><strong>{String(result?.total_score ?? 0).padStart(4, "0")}</strong><small>PKT</small></div></div>
        <div className="play-area">
          <aside className="prompt-panel">
            <div className="round-row"><span className="round-dot" /> RUNDA <b>{game ? game.round_number : "–"}</b><span>/ 5</span></div>
            <p className="prompt-label">{result?.finished ? "KONIEC GRY" : "SZUKANE MIASTO"}</p>
            <h2>{game ? result?.finished ? "Świetna gra!" : game.city_name : "Gotowy?"}</h2>
            <p className="prompt-copy">{game ? result ? `Miasto było oddalone o ${result.distance_km} km.` : "Kliknij na mapie, aby zaznaczyć swoją odpowiedź." : "Na mapie wskaż miejsce, w którym leży wylosowane miasto."}</p>
            {!game ? <form className="start-form" onSubmit={startGame}><label htmlFor="nickname">TWÓJ NICK</label><input id="nickname" maxLength={20} minLength={2} placeholder="np. Kartograf" value={nickname} onChange={(event) => setNickname(event.target.value)} required /><button className="primary-button" disabled={busy} type="submit">{busy ? "CHWILA…" : "ROZPOCZNIJ GRĘ"} <ArrowDownRight size={17} /></button></form>
              : result ? <div className="round-outcome"><div><span>ZDOBYTE PUNKTY</span><strong>+{result.points}</strong></div>{result.finished ? <button className="primary-button" type="button" onClick={resetGame}>ZAGRAJ PONOWNIE <RotateCcw size={16} /></button> : <button className="primary-button" type="button" onClick={nextRound}>NASTĘPNE MIASTO <ArrowDownRight size={17} /></button>}</div>
                : <button className="primary-button" disabled={!selected || busy} type="button" onClick={() => void submitGuess()}>{busy ? "SPRAWDZAM…" : "ZATWIERDŹ STRZAŁ"} <ArrowDownRight size={17} /></button>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <p className="hint">Im bliżej celu, tym więcej punktów.</p>
          </aside>
          <div className="map-frame" aria-label="Mapa Polski"><MapView selected={selected} target={result ? { lat: result.lat, lng: result.lng } : null} enabled={Boolean(game && !result && !busy)} onSelect={setSelected} />{game && !result && <div className={`round-timer${secondsLeft <= 10 ? " round-timer-urgent" : ""}`} aria-live="polite"><Clock3 size={17} /><span>POZOSTAŁY CZAS</span><strong>00:{String(secondsLeft).padStart(2, "0")}</strong></div>}<div className="map-legend"><span /> {result ? "CEL I TWÓJ STRZAŁ" : selected ? "PUNKT ZAZNACZONY" : "WSKAŻ MIEJSCE KLIKNIĘCIEM"}</div></div>
        </div>
          {result?.finished && <section className="round-summary"><div className="summary-title"><div><p className="eyebrow">GRA ZAKOŃCZONA · {nickname}</p><h2>Wynik końcowy</h2></div><strong>{result.total_score} <small>PKT</small></strong></div><ol>{history.map((round, index) => <li key={`${round.city_name}-${index}`}><span>0{index + 1}</span><b>{round.city_name}</b><span>{round.distance_km} km</span><strong>{round.points} pkt</strong></li>)}</ol></section>}
        <div className="game-foot"><span>{game ? String(game.round_number).padStart(2, "0") : "01"} — 05 <i> / </i> RUND</span><span>POLSKA · 2026</span><span>WYNIKI ZAPISYWANE AUTOMATYCZNIE</span></div>
      </section>
      <section className="leaderboard" id="ranking"><div className="leaderboard-heading"><p className="eyebrow">NAJLEPSI GRACZE</p><h2>Ranking <span>— TOP 20</span></h2></div>{ranking.length ? <ol className="ranking-list">{ranking.map((entry, index) => <li key={`${entry.nickname}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><b>{entry.nickname}</b><strong>{entry.score} PKT</strong></li>)}</ol> : <p>Ranking pojawi się po ukończeniu pierwszej gry.</p>}</section>
      <footer>ATLAS / PL <span>PROJEKT EDUKACYJNY · DANE SUPABASE</span></footer>
    </main>
  );
}