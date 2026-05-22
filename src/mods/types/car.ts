import type { IRNG } from '../../utils/rng';
import { registerType } from './types';

/**
 * Car type — the canonical complex mod. Data side (worker-safe): schema,
 * randomization, methods, format. UI lives in ./car.ui.tsx.
 *
 * The on-disk shape matches the legacy car token, so old saved nets load
 * unchanged.
 */

export interface CarValue {
  model: string;
  color: string;
  targets: string[];
  isBus: boolean;
  isTaxi: boolean;
  isPriority: boolean;
}

export interface CarRandomizerCfg {
  targetPool: string[];
  targetCount: number;
  taxiProbability: number;
  busProbability: number;
  emergencyProbability: number;
}

/** 100 animal names for car model randomization. */
export const ANIMAL_NAMES = [
  'Aardvark', 'Albatross', 'Alligator', 'Alpaca', 'Ant',
  'Antelope', 'Armadillo', 'Badger', 'Barracuda', 'Bat',
  'Bear', 'Beaver', 'Bee', 'Bison', 'Buffalo',
  'Butterfly', 'Camel', 'Capybara', 'Caribou', 'Cassowary',
  'Cat', 'Caterpillar', 'Cheetah', 'Chicken', 'Chimpanzee',
  'Chinchilla', 'Clam', 'Cobra', 'Cockroach', 'Cod',
  'Condor', 'Cormorant', 'Coyote', 'Crab', 'Crane',
  'Crocodile', 'Crow', 'Deer', 'Dingo', 'Dinosaur',
  'Dog', 'Dolphin', 'Donkey', 'Dove', 'Dragonfly',
  'Duck', 'Eagle', 'Echidna', 'Eel', 'Egret',
  'Elephant', 'Elk', 'Emu', 'Falcon', 'Ferret',
  'Finch', 'Flamingo', 'Fox', 'Frog', 'Gazelle',
  'Gecko', 'Giraffe', 'Goat', 'Goose', 'Gorilla',
  'Grasshopper', 'Grouse', 'Hamster', 'Hare', 'Hawk',
  'Hedgehog', 'Heron', 'Hippo', 'Hornet', 'Horse',
  'Hummingbird', 'Hyena', 'Ibex', 'Ibis', 'Iguana',
  'Impala', 'Jackal', 'Jaguar', 'Jellyfish', 'Kangaroo',
  'Kiwi', 'Koala', 'Komodo', 'Lemur', 'Leopard',
  'Lion', 'Llama', 'Lobster', 'Lynx', 'Magpie',
  'Mantis', 'Meerkat', 'Mole', 'Mongoose', 'Moose',
];

function generateCarColor(rng: IRNG): string {
  const hue = rng.randomInt(0, 360);
  const saturation = rng.randomInt(40, 100);
  const lightness = rng.randomInt(20, 60);
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function normalizeProbabilities(probs: number[]): number[] {
  const sum = probs.reduce((a, b) => a + b, 0);
  if (sum === 0) return probs.map(() => 1 / probs.length);
  return probs.map((p) => p / sum);
}

function selectCarType(rng: IRNG, taxiP: number, busP: number, emergencyP: number) {
  const regularP = Math.max(0, 1 - taxiP - busP - emergencyP);
  const probs = normalizeProbabilities([taxiP, busP, emergencyP, regularP]);
  const rand = rng.random();
  let cumulative = 0;
  cumulative += probs[0];
  if (rand < cumulative) return { isTaxi: true, isBus: false, isPriority: false };
  cumulative += probs[1];
  if (rand < cumulative) return { isTaxi: false, isBus: true, isPriority: false };
  cumulative += probs[2];
  if (rand < cumulative) return { isTaxi: false, isBus: false, isPriority: true };
  return { isTaxi: false, isBus: false, isPriority: false };
}

registerType<CarValue, CarRandomizerCfg>({
  id: 'car',
  label: 'Car',
  schema: [
    { name: 'model', type: 'string' },
    { name: 'color', type: 'string' },
    { name: 'targets', type: 'any' },
    { name: 'isBus', type: 'boolean' },
    { name: 'isTaxi', type: 'boolean' },
    { name: 'isPriority', type: 'boolean' },
  ],
  createDefaultValue: () => ({
    model: '',
    color: '#FF0000',
    targets: [],
    isBus: false,
    isTaxi: false,
    isPriority: false,
  }),
  format: (car) => {
    const targetsStr = car.targets.filter((t) => t.trim()).join(', ');
    return `${car.model}${targetsStr ? ': ' + targetsStr : ''}`;
  },
  randomizer: {
    createDefaultConfig: () => ({
      targetPool: [],
      targetCount: 3,
      taxiProbability: 0,
      busProbability: 0,
      emergencyProbability: 0,
    }),
    randomize: (_current: CarValue, config: CarRandomizerCfg, rng: IRNG): CarValue => {
      const { isTaxi, isBus, isPriority } = selectCarType(
        rng, config.taxiProbability, config.busProbability, config.emergencyProbability,
      );
      const animal = rng.randomChoice(ANIMAL_NAMES);
      const number = rng.randomInt(1, 99);
      const model = `${animal} ${number}`;
      const targets = config.targetPool.length > 0
        ? rng.randomChoices(config.targetPool, config.targetCount)
        : [];
      return { model, color: generateCarColor(rng), targets, isBus, isTaxi, isPriority };
    },
  },
  methods: {
    /** True if the car's target list contains the given tag. */
    hasTarget: (car, tag) => (car as CarValue).targets.includes(tag as string),
    /**
     * True if the car's NEXT target (targets[0]) matches the transition's tag,
     * or if the transition is untagged (any car can pass). Mirrors the legacy
     * routing behaviour and consumes the cleanest input shape: `$1[0].isForMe($t)`.
     */
    isForMe: (car, transitionTags) => {
      const c = car as CarValue;
      const tags = (Array.isArray(transitionTags) ? transitionTags : [transitionTags]) as string[];
      if (!tags || tags.length === 0) return true;
      if (!c.targets || c.targets.length === 0) return false;
      return tags.includes(c.targets[0]);
    },
    /**
     * Returns a new car with `targets` replaced. Accepts an array of strings
     * (whitespace around each entry is trimmed). Used by the Pillar B
     * migration of the legacy SetCarTargets activation.
     */
    withTargets: (car, targets) => {
      const c = car as CarValue;
      const list = Array.isArray(targets) ? (targets as unknown[]) : [];
      const cleaned = list
        .map((t) => (typeof t === 'string' ? t.trim() : String(t).trim()))
        .filter((t) => t.length > 0);
      return { ...c, targets: cleaned };
    },
  },
});
