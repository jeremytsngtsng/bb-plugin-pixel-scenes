import { z } from "zod";
import { companion, companionSchema, MAX_COMPANIONS } from "./avatars.ts";

// A scene is plain, bounded data. Recipes written by a model go through this
// schema, so they can only choose among things the renderer already draws.
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const unit = z.number().min(0).max(1);
export const FAR = ["peaks", "hills", "forest", "city", "sea"] as const;
export const PROPS = ["tree", "pine", "bamboo", "torii", "house", "pole", "lantern"] as const;
export const PLANTS = ["cosmos", "daisy", "sunflower", "tulip", "lavender", "wheat", "grass", "none"] as const;
export const PARTICLES = ["petals", "leaves", "fireflies", "snow", "rain", "none"] as const;

export const recipeSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sky: z.object({ top: color, middle: color, horizon: color }).describe("Midday sky colors. Dawn, dusk and night are added by the renderer."),
  clouds: unit.describe("0 clear, 0.5 a few towering cumulus, 1 overcast"),
  cloudColor: color,
  far: z.array(z.object({ shape: z.enum(FAR), color, height: unit.describe("Share of the picture, usually 0.1 to 0.5"), snow: z.boolean() })).max(4).describe("Distant layers, farthest first"),
  props: z.array(z.object({ kind: z.enum(PROPS), x: unit.describe("0 left, 1 right. Keep 0.3 to 0.7 mostly free"), size: unit, color })).max(8),
  ground: color,
  plants: z.object({ kind: z.enum(PLANTS), colors: z.array(color).min(1).max(5), density: unit, rise: unit.describe("How high plants climb at the left and right edges") }),
  particles: z.object({ kind: z.enum(PARTICLES), color }),
  animals: z.array(companionSchema).max(MAX_COMPANIONS).describe("Who lives in the scene. Usually one to three in all"),
  rocky: z.boolean().describe("True for a bare rocky mountain path, false for a grassy hill"),
}).strict();
export type Recipe = z.infer<typeof recipeSchema>;

const MEADOW: Recipe = {
  name: "Flower meadow", sky: { top: "#2f6fc4", middle: "#5ea6e0", horizon: "#bfe3f2" }, clouds: .55, cloudColor: "#ffffff",
  far: [{ shape: "peaks", color: "#86aad0", height: .27, snow: false }, { shape: "hills", color: "#7fae9b", height: .19, snow: false }],
  props: [], ground: "#6f9446",
  plants: { kind: "cosmos", colors: ["#f58bab", "#ee6f86", "#fbb6c6", "#fff1ea", "#e2628f"], density: .8, rise: .75 },
  particles: { kind: "petals", color: "#ffc0d0" }, animals: [companion("cat", "orange")], rocky: false,
};
const MOUNTAIN: Recipe = {
  name: "Mountain ledge", sky: { top: "#3f93de", middle: "#7cc0ee", horizon: "#cdeaf6" }, clouds: .3, cloudColor: "#ffffff",
  far: [{ shape: "peaks", color: "#7d9cc4", height: .62, snow: true }, { shape: "peaks", color: "#5c86a0", height: .42, snow: false }, { shape: "forest", color: "#3f7062", height: .24, snow: false }],
  props: [], ground: "#6fa352", plants: { kind: "none", colors: ["#6fa352"], density: 0, rise: 0 },
  particles: { kind: "none", color: "#ffffff" }, animals: [companion("cat", "orange")], rocky: true,
};

const SHRINE: Recipe = {
  name: "Autumn shrine", sky: { top: "#5b8fd0", middle: "#9cc3e6", horizon: "#f6dcb4" }, clouds: .4, cloudColor: "#fff1df",
  far: [{ shape: "peaks", color: "#8c8fb5", height: .38, snow: false }, { shape: "hills", color: "#b86a45", height: .26, snow: false }, { shape: "forest", color: "#8f4130", height: .17, snow: false }],
  props: [{ kind: "tree", x: .06, size: .9, color: "#d2452c" }, { kind: "torii", x: .82, size: .6, color: "#c8392b" }, { kind: "tree", x: .95, size: .75, color: "#e8782e" }, { kind: "lantern", x: .2, size: .35, color: "#a9a49a" }, { kind: "lantern", x: .71, size: .3, color: "#a9a49a" }],
  ground: "#a8743f", plants: { kind: "grass", colors: ["#c99a45", "#b5622f", "#d9b25c"], density: .45, rise: .25 },
  particles: { kind: "leaves", color: "#e0522a" }, animals: [companion("cat", "black")], rocky: false,
};
const SEASIDE: Recipe = {
  name: "Seaside town", sky: { top: "#4a8fd4", middle: "#86bce8", horizon: "#d6ecf2" }, clouds: .45, cloudColor: "#fbfaf5",
  far: [{ shape: "hills", color: "#8fb3b8", height: .28, snow: false }, { shape: "sea", color: "#3f8fb5", height: .22, snow: false }],
  props: [{ kind: "house", x: .08, size: .5, color: "#c8644a" }, { kind: "house", x: .19, size: .38, color: "#4f7390" }, { kind: "pole", x: .27, size: .55, color: "#5a4a42" }, { kind: "house", x: .82, size: .42, color: "#d08a55" }, { kind: "tree", x: .94, size: .55, color: "#4f8a5b" }, { kind: "lantern", x: .73, size: .25, color: "#e8a04c" }],
  ground: "#c9b98a", plants: { kind: "grass", colors: ["#8aa862", "#a9bd72", "#d8c98c"], density: .4, rise: .25 },
  particles: { kind: "none", color: "#ffffff" }, animals: [companion("cat", "white")], rocky: false,
};
const SNOW: Recipe = {
  name: "Snowy village", sky: { top: "#7d91a6", middle: "#a3b3c2", horizon: "#d6dde2" }, clouds: .95, cloudColor: "#c9d2da",
  far: [{ shape: "peaks", color: "#8da0b4", height: .48, snow: true }, { shape: "hills", color: "#b7c6d1", height: .32, snow: true }, { shape: "forest", color: "#5a7268", height: .2, snow: true }],
  props: [{ kind: "house", x: .1, size: .6, color: "#8a5a45" }, { kind: "house", x: .24, size: .4, color: "#6e5a50" }, { kind: "lantern", x: .19, size: .4, color: "#f2a345" }, { kind: "house", x: .86, size: .55, color: "#7d4f43" }, { kind: "lantern", x: .75, size: .45, color: "#ee8a3a" }, { kind: "lantern", x: .95, size: .35, color: "#f2a345" }, { kind: "pine", x: .02, size: .7, color: "#34503f" }, { kind: "pine", x: .97, size: .65, color: "#2f4a3c" }],
  ground: "#e4ebf0", plants: { kind: "grass", colors: ["#b9c4b6", "#d3dcd8", "#8f9c86"], density: .3, rise: .25 },
  particles: { kind: "snow", color: "#ffffff" }, animals: [companion("cat", "calico")], rocky: false,
};
const CITY: Recipe = {
  name: "Lavender city", sky: { top: "#3f93de", middle: "#7cc0ee", horizon: "#cdeaf6" }, clouds: .4, cloudColor: "#ffffff",
  far: [{ shape: "city", color: "#8297b8", height: .45, snow: false }, { shape: "city", color: "#546a8c", height: .28, snow: false }],
  props: [{ kind: "pine", x: .08, size: .7, color: "#3e6e58" }],
  ground: "#6f9446", plants: { kind: "lavender", colors: ["#9d7be0", "#b99af0"], density: .9, rise: .5 },
  particles: { kind: "fireflies", color: "#ffe58a" }, animals: [companion("cat", "siamese")], rocky: false,
};
export const BUILT_IN = { "flower-meadow": MEADOW, "cat-mountain": MOUNTAIN, "autumn-shrine": SHRINE, "seaside-town": SEASIDE, "snow-village": SNOW, "lavender-city": CITY } as const;
export type BuiltIn = keyof typeof BUILT_IN;
export const BUILT_INS = Object.keys(BUILT_IN) as [BuiltIn, ...BuiltIn[]];

export const MAX_PROMPT = 400;
export const RECIPE_CHARS = 9000;
/** Stored recipes are JSON text; anything unreadable falls back to the meadow. */
export function parseRecipe(text: string): Recipe {
  try { return recipeSchema.parse(JSON.parse(text)); } catch { return MEADOW; }
}
