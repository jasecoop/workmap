import type { ProcessContainer } from "./lifecycle-types";

export const CODE_PATTERN: RegExp;
export function assignCodes(container: ProcessContainer): ProcessContainer;
export function codesOf(container: ProcessContainer): Map<string, string>;
