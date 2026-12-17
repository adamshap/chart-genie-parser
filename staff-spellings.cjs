"use strict";

// Correct one letter within a known full label. Numbers, thresholds and word order
// are significant. Discard candidate spellings shared by different series.
function staffSpellings(names, exact) {
  const guesses = new Map();
  for (const [id, labels] of Object.entries(names)) {
    for (const label of labels) {
      const phrase = label.toLowerCase();
      for (const {0: word, index} of phrase.matchAll(/\b[a-z]{4,}\b/g)) {
        for (let i = 0; i < word.length; i++) {
          const start = index + i;
          const left = phrase.slice(0, start);
          const right = phrase.slice(start + 1);
          const candidates = [left + right, left + word[i] + word[i] + right];
          if (i + 1 < word.length) candidates.push(left + right[0] + word[i] + right.slice(1));
          for (const key of candidates) {
            if (exact.has(key)) continue;
            guesses.set(key, guesses.has(key) && guesses.get(key) !== id ? null : id);
          }
        }
      }
    }
  }
  return guesses;
}
module.exports = {staffSpellings};
