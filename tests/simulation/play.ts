import { chooseBotAction } from "@/game/bots";
import { advancePhase, applyAction, getPhaseId } from "@/game/engine";
import { randomInt, shuffle } from "@/game/random";
import type { GameState } from "@/game/types";
import { toPlayerView } from "@/game/view";

/** Longer than any legal game: 2 setup + 6 rounds of 5 + the whole finale. */
const MAX_PHASES = 60;

type Options = {
  onState?: (state: GameState) => void;
  /** One turn in this many is lost, like a player who dropped out. */
  missOneIn?: number;
};

/** Plays bots against each other in simulated time until the game ends. */
export function playBotGame(start: GameState, options: Options = {}): GameState {
  const { onState = () => {}, missOneIn = 5 } = options;
  const source = { seed: `table|${start.seed}`, rngCursor: 0 };
  let state = start;
  onState(state);
  for (let phases = 0; state.phase !== "GAME_OVER"; phases++) {
    if (phases > MAX_PHASES) throw new Error(`${start.seed}: stuck in ${getPhaseId(state)}`);
    const endsAt = state.phaseEndsAt!;
    for (const { id } of shuffle(source, state.players)) {
      if (randomInt(source, missOneIn) === 0) continue;
      const body = chooseBotAction(toPlayerView(state, id), start.seed);
      if (!body) continue;
      const action = { ...body, playerId: id, phaseId: getPhaseId(state) };
      const result = applyAction(state, action, endsAt - 1);
      if (!result.ok) {
        throw new Error(
          `${start.seed}: ${result.error.code} for ${JSON.stringify(body)} in ${getPhaseId(state)}`,
        );
      }
      state = result.state;
      onState(state);
    }
    state = advancePhase(state, endsAt);
    onState(state);
  }
  return state;
}
