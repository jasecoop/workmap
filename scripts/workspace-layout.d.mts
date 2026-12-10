export const stateFolder: ".workmap";
export const legacyStateFolder: ".control-station";
export function statePath(path: string): string;
export function readableStatePath(root: string, path: string): string;
export function inStateFolder(path: string, sub: string): boolean;
export function configurationPath(root: string): "config.md" | "company.md";
export function workspacePath(root: string, path: string): string;
