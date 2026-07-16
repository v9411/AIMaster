import type { MeetingState } from "../types";
import { getStatesFilePath } from "../utils/filePaths";
import { readJsonFile, writeJsonFile } from "./jsonStore";

export type MeetingStateMap = Record<string, MeetingState>;

export async function getStates(filePath: string = getStatesFilePath()): Promise<MeetingStateMap> {
  return readJsonFile<MeetingStateMap>(filePath, {});
}

export async function saveStates(
  states: MeetingStateMap,
  filePath: string = getStatesFilePath(),
): Promise<void> {
  await writeJsonFile(filePath, states);
}

export async function upsertMeetingState(
  state: MeetingState,
  filePath: string = getStatesFilePath(),
): Promise<MeetingState> {
  const states = await getStates(filePath);
  const nextStates: MeetingStateMap = {
    ...states,
    [state.meetingId]: state,
  };

  await saveStates(nextStates, filePath);

  return state;
}

export async function loadMeetingStates(
  filePath: string = getStatesFilePath(),
): Promise<MeetingState[]> {
  const states = await getStates(filePath);
  return Object.values(states);
}

export async function saveMeetingStates(
  states: MeetingState[],
  filePath: string = getStatesFilePath(),
): Promise<void> {
  const stateMap = states.reduce<MeetingStateMap>((accumulator, state) => {
    accumulator[state.meetingId] = state;
    return accumulator;
  }, {});

  await saveStates(stateMap, filePath);
}
