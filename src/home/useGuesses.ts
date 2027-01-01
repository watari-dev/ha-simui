import { useHassSource } from '../hass/context';
import { guesses, kinFor } from './kin';

/** Whether these blinds only ever guess where they are. */
export function useGuesses(ids: string[]): boolean {
  const source = useHassSource();
  const [kin, states] = [kinFor(source), source.getStates()];
  return ids.length > 0 && ids.every((id) => guesses(id, states, kin));
}
