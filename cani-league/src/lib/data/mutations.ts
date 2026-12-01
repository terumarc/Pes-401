"use client";

import { createClient } from "@/lib/supabase/client";
import type {
  Match,
  Player,
  PlayerCreateInput,
  PlayerUpdateInput,
  Team,
  TeamUpdateInput,
} from "@/types";


async function triggerServerRevalidate(tag?: string, path?: string) {
  try {
    await fetch("/api/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tag, path }),
    });
  } catch {}
}

export async function updateTeamClient(
  id: string,
  input: TeamUpdateInput,
): Promise<Team> {
  const { updateTeamAction } = await import("@/app/actions/teams");
  return updateTeamAction(id, input);
}

export async function createPlayerClient(
  input: PlayerCreateInput,
): Promise<Player> {
  const { createPlayerAction } = await import("@/app/actions/players");
  return createPlayerAction(input);
}

export async function updatePlayerClient(
  id: string,
  input: PlayerUpdateInput,
): Promise<Player> {
  const { updatePlayerAction } = await import("@/app/actions/players");
  return updatePlayerAction(id, input);
}

export async function deletePlayerClient(id: string): Promise<void> {
  const { deletePlayerAction } = await import("@/app/actions/players");
  await deletePlayerAction(id);
}

export async function setPlayerMarketClient(
  id: string,
  available: boolean,
): Promise<Player> {
  const { setPlayerMarketAction } = await import("@/app/actions/players");
  return setPlayerMarketAction(id, available);
}

export async function reorderStandingsClient(
  leagueId: string,
  orderedTeamIds: string[],
): Promise<void> {
  const supabase = createClient();

  const { data: current, error: fetchError } = await supabase
    .from("league_standings")
    .select("*")
    .eq("league_id", leagueId);

  if (fetchError) throw fetchError;

  const currentByTeam = new Map(
    (current ?? []).map((row) => [row.team_id, row]),
  );

  for (let i = 0; i < orderedTeamIds.length; i++) {
    const teamId = orderedTeamIds[i];
    const row = currentByTeam.get(teamId);
    if (!row) continue;

    const { error } = await supabase
      .from("league_standings")
      .update({
        previous_position: row.position,
        position: 1000 + i + 1,
      })
      .eq("id", row.id);

    if (error) throw error;
  }

  for (let i = 0; i < orderedTeamIds.length; i++) {
    const teamId = orderedTeamIds[i];
    const row = currentByTeam.get(teamId);
    if (!row) continue;

    const { error } = await supabase
      .from("league_standings")
      .update({ position: i + 1 })
      .eq("id", row.id);

    if (error) throw error;
  }

  await triggerServerRevalidate("standings");
}

// ─── Partidos ────────────────────────────────────────────────

import { calculateStartingBudget } from "@/lib/economy";

export async function recordMatchResultClient(
  matchId: string,
  homeGoals: number,
  awayGoals: number,
  scorers?: { teamId: string; playerId: string | null; playerName: string; goals: number }[],
): Promise<Match> {
  const res = await fetch("/api/matches/record", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ matchId, homeGoals, awayGoals, scorers }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.match) throw new Error(json.error || "No se pudo guardar el resultado.");
  return json.match as Match;
}

export async function recordDirectMatchClient(
  leagueId: string,
  homeTeamId: string,
  awayTeamId: string,
  homeGoals: number,
  awayGoals: number,
  preferredMatchId?: string,
): Promise<Match> {
  const { recordDirectMatchAction } = await import("@/app/actions/matches");
  return recordDirectMatchAction(leagueId, homeTeamId, awayTeamId, homeGoals, awayGoals, preferredMatchId);
}

export async function resetMatchResultClient(matchId: string): Promise<Match> {
  const { resetMatchResultAction } = await import("@/app/actions/matches");
  return resetMatchResultAction(matchId);
}

export async function generateFixturesClient(
  leagueId: string,
  teamIds?: string[],
): Promise<void> {
  const res = await fetch("/api/matches/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ leagueId }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || "Error al generar el calendario");
  }
}

import { ECONOMY_CONFIG } from "@/lib/economy";

export async function resetLeagueClient(
  leagueId: string,
  mode: "calendar" | "league" = "league",
): Promise<void> {
  const res = await fetch("/api/matches/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ leagueId, mode }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(
      json.error ||
        (mode === "calendar"
          ? "Error al reiniciar el calendario"
          : "Error al resetear la liga"),
    );
  }
}

export type ReleaseResult = {
  player: Player;
  sellerTeamId: string;
  sellerTeamName: string;
  previousBudget: number;
  newBudget: number;
  originalPrice: number;
  releaseFee: number;
};

export async function releasePlayerClient(
  playerId: string,
): Promise<ReleaseResult> {
  const res = await fetch("/api/market/release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId }),
  });

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Error al liberar al jugador");
  }

  return json as ReleaseResult;
}

