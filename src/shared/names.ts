/** Auto-names for sessions that don't pick one: a tech word + a creature. */

const TECH = [
  'async', 'atomic', 'binary', 'cached', 'cosmic', 'cyber', 'debug', 'docker', 'elastic', 'fuzzy',
  'git', 'glitch', 'hex', 'hyper', 'kernel', 'lambda', 'latent', 'lazy', 'linux', 'macro',
  'micro', 'mutex', 'nano', 'neural', 'null', 'octal', 'packet', 'parallel', 'pixel', 'proxy',
  'quantum', 'query', 'react', 'recursive', 'regex', 'rusty', 'sandbox', 'schema', 'serial', 'shell',
  'socket', 'sparse', 'stack', 'static', 'swift', 'sync', 'tensor', 'token', 'turbo', 'typed',
  'unix', 'vector', 'virtual', 'volatile', 'webhook', 'yaml', 'zero', 'byte', 'cloud', 'daemon',
] as const;

const CREATURES = [
  'albatross', 'alpaca', 'axolotl', 'badger', 'barracuda', 'beaver', 'bison', 'bobcat', 'capybara', 'chameleon',
  'cheetah', 'cobra', 'condor', 'corgi', 'coyote', 'crane', 'dingo', 'dolphin', 'dragon', 'eagle',
  'falcon', 'ferret', 'flamingo', 'fox', 'gecko', 'gibbon', 'griffin', 'hawk', 'hedgehog', 'heron',
  'hippo', 'hornet', 'husky', 'ibex', 'iguana', 'jackal', 'jaguar', 'kestrel', 'kingfisher', 'koala',
  'kraken', 'lemur', 'leopard', 'llama', 'lynx', 'macaw', 'magpie', 'manatee', 'mantis', 'marmot',
  'meerkat', 'mongoose', 'narwhal', 'ocelot', 'octopus', 'orca', 'osprey', 'otter', 'owl', 'panda',
  'pangolin', 'panther', 'parrot', 'pelican', 'penguin', 'phoenix', 'puffin', 'puma', 'quokka', 'raven',
  'salamander', 'seahorse', 'sparrow', 'sphinx', 'squid', 'swan', 'tapir', 'tiger', 'toucan', 'walrus',
  'weasel', 'wolf', 'wombat', 'yak', 'yeti', 'zebra',
] as const;

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

/** A fresh name not in `taken`; adds a number in the (unlikely) case every try collides. */
export function generateName(taken: Iterable<string> = []): string {
  const used = new Set(taken);
  for (let i = 0; i < 50; i++) {
    const name = `${pick(TECH)}-${pick(CREATURES)}`;
    if (!used.has(name)) return name;
  }
  for (let n = 2; ; n++) {
    const name = `${pick(TECH)}-${pick(CREATURES)}-${n}`;
    if (!used.has(name)) return name;
  }
}

/** Names Claude picks: lowercase words joined by dashes, 2–40 chars. */
export function cleanName(raw: string): string | null {
  const name = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return name.length >= 2 ? name : null;
}
