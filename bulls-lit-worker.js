// Makes Conjunction's turning bodies off the page (bulls-lit.js's spinBodies): each body's surface sampled on its grid and what
// each pixel keeps, one body after another, handed back without a copy. A body takes a few hundred milliseconds on a phone.
import { prepareData, buffersOf } from "./bulls-lit.js";

self.onmessage = e => {
  const { n, count } = e.data;
  for (let i = 0; i < count; i++) { const d = prepareData(i, n); self.postMessage(d, buffersOf(d)); }
};
