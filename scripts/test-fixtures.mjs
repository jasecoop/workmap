// Copy filter for tests that start from a real company folder: leaves out
// local, git-ignored session state (the Mapping session), which
// belongs to that company and would make a copy under another ID fail.
export const withoutLocalState = (source) =>
  !/[\\/]\.(workmap|control-station)[\\/]mapper([\\/]|$)/.test(source);
