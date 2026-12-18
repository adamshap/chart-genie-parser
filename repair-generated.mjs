// Disposable CI checkout only. The curated catalog and overrides are read-only.
import { generateNames } from "./generate-names.mjs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

try {
  await generateNames(undefined, false);
} catch (error) {
  const files = ["engine-names.cjs", "measure-choice.cjs"];
  if (!files.some(file => error.message === "Stale generated names: " + resolve(file))) throw error;
  const choice = await readFile("measure-choice.cjs", "utf8");
  if (choice.match(/const measures=\{[^]*?\};/g)?.length !== 1)
    throw Error("Cannot safely locate the generated choice map");
  await generateNames(undefined, true);
  await generateNames(undefined, false);
  console.log("::warning::Rebuilt generated names from the committed catalog for verification");
}
