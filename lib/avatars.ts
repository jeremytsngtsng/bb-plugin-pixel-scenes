import { z } from "zod";

// A character is a set of parts and colors, like a scene is a set of shapes.
// One rig draws and animates every combination, so built-in animals and
// avatars written from a prompt walk, nap, react and get picked up alike.
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const BODIES = ["slim", "stout", "small", "upright", "bird"] as const;
export const EARS = ["none", "pointed", "floppy", "long", "round", "side"] as const;
export const FACES = ["flat", "snout", "broad", "beak", "screen"] as const;
export const TAILS = ["none", "long", "curled", "bushy", "stub", "tuft"] as const;
export const PATTERNS_ON_COAT = ["plain", "stripes", "spots", "patches", "mask", "wool", "panels"] as const;
export const EXTRAS = ["none", "horns", "antlers", "antenna", "crown", "hat", "flower", "leaf", "glasses"] as const;
export const NECKS = ["none", "scarf", "bell", "bow"] as const;
export const GAITS = ["walk", "hop", "float"] as const;
export const EMOTES = ["heart", "note", "spark", "star"] as const;

export const avatarSchema = z.object({
  name: z.string().trim().min(1).max(30),
  body: z.enum(BODIES).describe("slim: cat, dog, fox, deer. stout: cow, sheep, pig, bear, elephant. small: rabbit, hamster, frog, hedgehog. upright: anything on two legs, such as a robot, monkey, penguin or person. bird: duck, chicken, owl"),
  ears: z.enum(EARS).describe("side: small ears that stick out sideways, as on a cow or monkey"),
  face: z.enum(FACES).describe("flat: cat, rabbit, monkey, person. snout: dog, fox, crocodile. broad: wide muzzle with nostrils, such as cow or pig. beak: birds. screen: a robot's display"),
  tail: z.enum(TAILS), pattern: z.enum(PATTERNS_ON_COAT).describe("mask: the face takes the points color. wool: curly body. panels: robot plating"),
  extra: z.enum(EXTRAS).describe("Worn or grown on the head"), neck: z.enum(NECKS), gait: z.enum(GAITS).describe("float: hovers without legs, such as a ghost or drone"),
  emote: z.enum(EMOTES).describe("What pops up when it is happy"),
  coat: color.describe("Main color"), belly: color.describe("Belly and muzzle"), marking: color.describe("Stripes, spots, patches or curls"),
  points: color.describe("Ears, legs and tail. Same as coat unless they differ"), eye: color.describe("Very dark unless the coat is dark"), accent: color.describe("Extra, neck wear, beak or screen glow"),
}).strict();
export type Avatar = z.infer<typeof avatarSchema>;

const INK = "#2c1b1e", BLACK_EYE = "#f2c14e";
type Paint = Pick<Avatar, "coat" | "belly" | "marking" | "points"> & Partial<Pick<Avatar, "eye" | "accent" | "pattern">>;
type Shape = Omit<Avatar, "name" | "eye" | "accent" | "pattern" | "coat" | "belly" | "marking" | "points"> & Partial<Pick<Avatar, "accent" | "pattern">>;
const paint = (coat: string, belly: string, marking: string, points = coat, more: Partial<Paint> = {}): Paint => ({ coat, belly, marking, points, ...more });
const shape = (body: Avatar["body"], ears: Avatar["ears"], face: Avatar["face"], tail: Avatar["tail"], more: Partial<Shape> = {}): Shape => ({ body, ears, face, tail, extra: "none", neck: "none", gait: "walk", emote: "heart", ...more });

type Kind = Readonly<{ name: string; shape: Shape; coats: Readonly<Record<string, Paint>> }>;
const LIBRARY = {
  cat: { name: "Cat", shape: shape("slim", "pointed", "flat", "long", { pattern: "stripes" }), coats: {
    orange: paint("#f09a48", "#fff1dc", "#cc6c2b"), black: paint("#4a4558", "#6a6478", "#383445", "#4a4558", { eye: BLACK_EYE }), white: paint("#f6f1ea", "#ffffff", "#dcd3cb"), gray: paint("#9aa3b2", "#eef0f3", "#717a8c"),
    calico: paint("#fbf3e8", "#ffffff", "#e88f42", "#fbf3e8", { pattern: "patches", accent: "#4b4250" }), siamese: paint("#efe2cf", "#f8efe2", "#dccab2", "#6b5149", { eye: "#6fb2f0", pattern: "mask" }),
  } },
  dog: { name: "Dog", shape: shape("slim", "pointed", "snout", "curled", { neck: "none" }), coats: {
    shiba: paint("#e0965a", "#fff4e4", "#c87a40"), husky: paint("#7d8799", "#ffffff", "#5b6476", "#e9edf2", { eye: "#4aa3e0" }), white: paint("#f7f2ea", "#ffffff", "#ddd2c4"), black: paint("#4d4652", "#d99a5c", "#39333f", "#4d4652", { eye: BLACK_EYE }),
  } },
  puppy: { name: "Puppy", shape: shape("small", "floppy", "snout", "stub", { neck: "bell", accent: "#d8463c" }), coats: {
    beagle: paint("#fbf0e0", "#ffffff", "#a8683a", "#fbf0e0", { pattern: "patches" }), golden: paint("#e8b66a", "#fbe6c0", "#c98f42"), chocolate: paint("#8a5a40", "#c99a78", "#5e3a2a"),
  } },
  rabbit: { name: "Rabbit", shape: shape("small", "long", "flat", "stub", { gait: "hop" }), coats: {
    white: paint("#faf6f2", "#ffffff", "#e3dad4", "#faf6f2", { eye: "#b8404e" }), brown: paint("#b98a64", "#f1e2cf", "#96694a"), gray: paint("#a7a9b4", "#ecedf0", "#83858f"),
  } },
  hamster: { name: "Hamster", shape: shape("small", "round", "flat", "none"), coats: {
    golden: paint("#eeb060", "#fff6e6", "#d08d3e"), gray: paint("#b3b4c0", "#ffffff", "#8c8d9b"), cream: paint("#f7e3c0", "#ffffff", "#e0c290"),
  } },
  cow: { name: "Cow", shape: shape("stout", "side", "broad", "tuft", { pattern: "patches", extra: "horns", neck: "bell", accent: "#c8493c" }), coats: {
    holstein: paint("#fbf8f4", "#f2b3ac", "#4a434c"), brown: paint("#a9694a", "#eccbb0", "#8a5038", "#a9694a", { pattern: "plain" }),
  } },
  sheep: { name: "Sheep", shape: shape("stout", "side", "flat", "stub", { pattern: "wool" }), coats: {
    white: paint("#f7f1e6", "#f7f1e6", "#dccfbd", "#5b4c52", { eye: "#f4ead8" }), black: paint("#5a5162", "#5a5162", "#453d4c", "#33293a", { eye: BLACK_EYE }), pink: paint("#f9cfd8", "#f9cfd8", "#eaa8b8", "#7a5563", { eye: "#fff1f3" }),
  } },
  monkey: { name: "Monkey", shape: shape("upright", "side", "flat", "long", { pattern: "mask" }), coats: {
    brown: paint("#8f5f42", "#e8bd95", "#6f4630", "#e8bd95"), snow: paint("#c9bfb2", "#e9a596", "#a99d8e", "#e9a596"),
  } },
  robot: { name: "Robot", shape: shape("upright", "none", "screen", "none", { pattern: "panels", extra: "antenna", emote: "spark" }), coats: {
    silver: paint("#c4ced8", "#8f9cab", "#7c8998", "#8f9cab", { eye: "#6ff0ff", accent: "#ff6a5c" }), mint: paint("#8fdcc0", "#5fae96", "#4d9a83", "#5fae96", { eye: "#eaffd0", accent: "#ffd24a" }), pink: paint("#f5a8c4", "#cf7a9a", "#c06a8c", "#cf7a9a", { eye: "#fff3a8", accent: "#7ad0ff" }),
  } },
  fox: { name: "Fox", shape: shape("slim", "pointed", "snout", "bushy"), coats: {
    red: paint("#e8743a", "#fff3e6", "#c8582a", "#6b3f35"), arctic: paint("#f4f6fa", "#ffffff", "#d5dbe6", "#dfe5ef"),
  } },
  duck: { name: "Duck", shape: shape("bird", "none", "beak", "none", { accent: "#f39a2f", emote: "note" }), coats: {
    white: paint("#fbf8f0", "#ffffff", "#e4dccb"), yellow: paint("#fbd850", "#fff0a8", "#e8b832"), mallard: paint("#a08a74", "#d9cbb8", "#77634f", "#2f7a5a", { pattern: "mask" }),
  } },
  penguin: { name: "Penguin", shape: shape("upright", "none", "beak", "none", { accent: "#f39a2f", emote: "note" }), coats: {
    classic: paint("#3f4660", "#fbfaf5", "#2c3248", "#3f4660", { eye: "#fbfaf5" }), blue: paint("#5f8fc8", "#f6f9fc", "#4672a8", "#5f8fc8"),
  } },
  panda: { name: "Panda", shape: shape("stout", "round", "flat", "stub"), coats: {
    classic: paint("#fbf9f4", "#ffffff", "#e6e1d8", "#3b3540"), red: paint("#b8553a", "#fbe6d2", "#8f3c2a", "#4d2c2a"),
  } },
  pig: { name: "Pig", shape: shape("stout", "pointed", "broad", "curled"), coats: {
    pink: paint("#f5b3b8", "#f08f9b", "#e08a94"), spotted: paint("#f5c3c0", "#f09aa2", "#5d4a55", "#f5c3c0", { pattern: "spots" }),
  } },
  frog: { name: "Frog", shape: shape("small", "round", "flat", "none", { gait: "hop", emote: "note" }), coats: {
    green: paint("#7fc05a", "#e4f3b8", "#5a9a3e"), blue: paint("#5fb0d8", "#e2f4fb", "#3f86b0"),
  } },
  capybara: { name: "Capybara", shape: shape("stout", "round", "broad", "none"), coats: {
    brown: paint("#a87a54", "#8a6244", "#8a6040"),
  } },
  deer: { name: "Deer", shape: shape("slim", "side", "snout", "stub", { extra: "antlers", pattern: "spots" }), coats: {
    fawn: paint("#c98a56", "#fbeedb", "#f6dfc0", "#a96c42"),
  } },
} as const satisfies Record<string, Kind>;
export type AvatarKind = keyof typeof LIBRARY;
export const KINDS = Object.keys(LIBRARY) as [AvatarKind, ...AvatarKind[]];
export const kindName = (kind: AvatarKind): string => LIBRARY[kind].name;
export const coatsOf = (kind: AvatarKind): string[] => Object.keys(LIBRARY[kind].coats);

export const MAX_COMPANIONS = 8;
export const companionSchema = z.object({
  kind: z.enum([...KINDS, "custom"]).describe("Pick a ready-made character. Use custom, with a look, for anything that is not listed"),
  coat: z.string().max(20).describe(`Ready-made coats. ${KINDS.map(kind => `${kind}: ${coatsOf(kind).join(", ")}`).join("; ")}. Empty for custom`),
  count: z.number().int().min(1).max(MAX_COMPANIONS),
  look: avatarSchema.nullable().describe("Only for custom, otherwise null"),
}).strict().refine(value => value.kind !== "custom" || value.look !== null, "A custom character needs a look.");
export type Companion = z.infer<typeof companionSchema>;

export function lookOf({ kind, coat, look }: Pick<Companion, "kind" | "coat" | "look">): Avatar {
  if (kind === "custom") return look!;
  const { name, shape, coats }: Kind = LIBRARY[kind], colors = coats[coat] ?? Object.values(coats)[0]!;
  return { name, eye: INK, accent: "#d8463c", pattern: "plain", ...shape, ...colors };
}
export const companion = (kind: AvatarKind, coat = "", count = 1): Companion => ({ kind, coat, count, look: null });
/** Every character to draw, in order, never more than the scene can hold. */
export function castOf(companions: readonly Companion[]): Avatar[] {
  return companions.flatMap(entry => Array<Avatar>(entry.count).fill(lookOf(entry))).slice(0, MAX_COMPANIONS);
}
