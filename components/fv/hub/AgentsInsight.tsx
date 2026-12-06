"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- agents API JSON */
// Research → agents: the market read your agents just recorded on HCS (RSI, distance from the bands, trend,
// volatility), which strategy fits it, and one click to put an agent on it (it opens the Agents screen and spawns
// it there, with its progress), on the venue whose asset was observed. Also the fleet at a glance.
import { useEffect, useState } from "react";

type Rec = { kind: string; title: string; why: string };
function regime(sig: Record<string, number> | null, asset: string): { label: string; detail: string; recs: Rec[] } | null {
  if (!sig || !(sig.price > 0)) return null;
  const { price, ma, rsi, z, vol, volScale } = sig;
  const above = ma ? (price / ma - 1) * 100 : 0;
  const parts = [`${asset} $${price}`, ma ? `${above >= 0 ? "+" : ""}${above.toFixed(1)}% vs its average` : "", rsi !== undefined ? `RSI ${rsi.toFixed(0)}` : "", z !== undefined ? `${z.toFixed(2)}σ from its band centre` : "", vol !== undefined ? `volatility ${(vol * 100).toFixed(1)}%/candle` : ""].filter(Boolean);
  const hot = (rsi !== undefined && rsi >= 70) || (z !== undefined && z > 1.5);
  const cold = (rsi !== undefined && rsi <= 35) || (z !== undefined && z < -1);
  const wild = volScale !== undefined && volScale < 0.8;
  if (hot) return { label: "Stretched to the upside", detail: parts.join(" · "), recs: [
    { kind: "breakout", title: "Breakout", why: "buys strength when price clears its recent high; dip buyers are waiting" },
    { kind: "momentum", title: "Momentum", why: "buys only while the uptrend holds" },
  ] };
  if (cold) return { label: "Oversold dip", detail: parts.join(" · "), recs: [
    { kind: "rsi_dip", title: "RSI dip buyer", why: "buys up to 2.5× while RSI is oversold" },
    { kind: "bollinger", title: "Bollinger mean reversion", why: "sizes up the further price sits below its band" },
  ] };
  if (wild) return { label: "Choppy and volatile", detail: parts.join(" · "), recs: [
    { kind: "vol_target", title: "Volatility-targeted DCA", why: "keeps risk per buy constant: smaller buys while it's wild" },
    { kind: "smart_dca", title: "Smart DCA", why: "leans into dips, cut for volatility" },
  ] };
  return { label: above >= 0 ? "Drifting above its average" : "Drifting below its average", detail: parts.join(" · "), recs: [
    { kind: "smart_dca", title: "Smart DCA", why: above < 0 ? "below average: buys more than the plain amount" : "above average: buys less, waiting for dips" },
    { kind: above >= 0 ? "momentum" : "bollinger", title: above >= 0 ? "Momentum" : "Bollinger mean reversion", why: above >= 0 ? "buys if the drift turns into a confirmed uptrend" : "sizes by distance below the band" },
  ] };
}

export function AgentsInsight({ go }: { go: (view: string) => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/agents", { credentials: "same-origin" }).then((r) => r.json()).then((j) => live && setD(j)).catch(() => live && setD({ owner: null }));
    return () => { live = false; };
  }, []);
  if (!d) return null;
  const box = { background: "var(--fvb-FFFFFF)", border: "1px solid var(--fvb-E3E6DB)", borderRadius: 16, padding: "16px 18px", margin: "6px 0 18px", display: "flex", flexDirection: "column" as const, gap: 10 };
  const eyebrow = { fontSize: 11, letterSpacing: ".2em", fontWeight: 600, color: "var(--fvc-6F786B)" };
  const btn = (primary: boolean) => ({ padding: "7px 12px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: "pointer", border: primary ? "1px solid var(--fvb-2A4034)" : "1px solid var(--fvb-DDE1D4)", background: primary ? "var(--fvb-2A4034)" : "var(--fvb-FFFFFF)", color: primary ? "#fff" : "var(--fvc-1E2A22)" });
  const spawn = (kind: string, venue: string) => { window.location.href = `?view=agents&spawn=${kind}&venue=${venue}`; };
  if (!d.owner) return (
    <section style={box} aria-label="Agents">
      <div style={eyebrow}>AGENTS · HEDERA</div>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Turn research into an agent that trades it, logs every decision on Hedera before it moves, and has to beat a plain DCA.</div>
      <div><button type="button" style={btn(true)} onClick={() => go("agents")}>Open Agents</button></div>
    </section>
  );
  const agents: any[] = (d.agents ?? []).filter((a: any) => a.state !== "pruned");
  const scored = agents.filter((a) => a.score?.status === "scored").sort((x, y) => y.score.edgeBps - x.score.edgeBps);
  const leader = scored[0];
  // The latest decision WITH market signals, and its asset: HBAR (SaucerSwap on Hedera) or ETH (Uniswap on Sepolia).
  const last = (d.events ?? []).find((e: any) => e.kind === "decision" && e.record?.signals?.price > 0 && e.record?.proposal?.target);
  const asset: string = last?.record?.proposal?.target ?? "HBAR";
  const venue = asset === "ETH" ? "uniswap-sepolia" : "hedera";
  const seen = last ? Math.max(1, Math.round((Date.now() - Date.parse(last.at)) / 60000)) : null;
  const r = regime(last?.record?.signals ?? null, asset);
  const pnl = agents.map((a) => a.score?.pnlPct).filter((x) => typeof x === "number");
  return (
    <section style={box} aria-label="Agents">
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span style={eyebrow}>AGENTS · MARKET READ FROM YOUR FLEET'S LAST DECISION ON HCS</span>
        <div style={{ flex: 1 }} />
        <button type="button" style={btn(false)} onClick={() => go("agents")}>{agents.length} agent{agents.length === 1 ? "" : "s"}{leader ? ` · leader ${leader.ensName?.split(".")[0] ?? leader.label} ${leader.score.edgeBps > 0 ? "+" : ""}${leader.score.edgeBps} bps` : ""}{pnl.length ? ` · best ref. return ${Math.max(...pnl) > 0 ? "+" : ""}${Math.max(...pnl)}%` : ""} →</button>
      </div>
      {r ? (
        <>
          <div style={{ fontSize: 17, fontWeight: 650 }}>{r.label}</div>
          <div style={{ fontSize: 13, color: "var(--fvc-6F786B)" }}>{r.detail} · observed {seen} min ago by {(d.agents ?? []).find((a: any) => a.id === last.agentId)?.label ?? "an agent"} ({venue === "hedera" ? "SaucerSwap on Hedera" : "Uniswap on Sepolia"})</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 10 }}>
            {r.recs.map((x, i) => (
              <div key={x.kind} style={{ border: "1px solid var(--fvb-E3E6DB)", borderRadius: 12, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 650, fontSize: 14 }}>{x.title}</div><div style={{ fontSize: 12.5, color: "var(--fvc-6F786B)" }}>{x.why}</div></div>
                <button type="button" style={btn(i === 0)} onClick={() => spawn(x.kind, venue)}>Put an agent on it ({venue === "hedera" ? "Hedera" : "Uniswap"})</button>
              </div>
            ))}
          </div>
        </>
      ) : <div style={{ fontSize: 13.5 }}>No decisions yet: spawn an agent and its first decision will give you a market read here.</div>}
    </section>
  );
}
