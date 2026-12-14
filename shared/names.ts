/**
 * Player names. A name is refused when, after tidying tricks are undone (numbers and symbols for letters,
 * repeated letters, sounds spelled differently), it still contains a rude word.
 */

/** Rude words, written in their plain form. Checked after the tricks below are undone. */
const BLOCKED = ['nigg', 'assblaster', 'fuck', 'fck', 'shit', 'bitch', 'btch', 'cunt', 'nigger', 'nigga', 'faggot', 'fag', 'retard', 'rape', 'rapist', 'nazi', 'hitler', 'porn', 'dick', 'cock', 'pussy', 'whore', 'slut', 'bastard', 'kike', 'spic', 'chink', 'gook', 'wetback', 'tranny', 'dyke', 'twat', 'wank', 'prick', 'jizz', 'anus', 'boob', 'tits', 'penis', 'vagina', 'nude', 'nsfw', 'hentai', 'molest', 'pedo', 'pedophile', 'incest', 'terrorist', 'jihad', 'kys', 'stfu', 'gtfo', 'dumbass', 'asshole', 'arsehole', 'motherfucker', 'bullshit', 'cocksucker', 'dildo', 'dipshit', 'shitface'];

/** Digits and symbols that stand in for letters. */
const LOOKALIKES: [RegExp, string][] = [
  [/[@4]/g, "a"],
  [/3/g, "e"],
  [/[1!|]/g, "i"],
  [/0/g, "o"],
  [/[5$]/g, "s"],
  [/7/g, "t"],
];

/** Sounds spelled another way, checked after the letters are tidied. */
const SOUNDS: [RegExp, string][] = [
  [/ph/g, "f"],
  [/ck/g, "k"],
];

/** Lower case; look-alike symbols as letters; only letters kept; repeats collapsed; sounds folded. */
export function plain(name: string): string {
  let text = name.toLowerCase();
  for (const [from, to] of LOOKALIKES) text = text.replace(from, to);
  text = text.replace(/[^a-z]/g, "").replace(/(.)\1+/g, "$1");
  for (const [from, to] of SOUNDS) text = text.replace(from, to);
  return text;
}

/** True when the name is fine to use. */
/** Edit distance, to catch a word with one letter changed, added or dropped. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

/** True when the word's letters all appear in the name, in any order: catches scrambles like "ngiag" for "nigga". */
const scrambled = (text: string, word: string) => {
  const have = [...text];
  for (const ch of word) {
    const at = have.indexOf(ch);
    if (at < 0) return false;
    have.splice(at, 1);
  }
  return true;
};

/** True when the name is fine to use. Checks the plain spelling, scrambles, and near misses of the longer words. */
export function isNameAllowed(name: string): boolean {
  const text = plain(name);
  const squeezed = text.replace(/(.)\1+/g, '$1');
  return !BLOCKED.some((word) => {
    const root = plain(word);
    // A word also counts when its letters are separated (f.u.c.k) or padded with other letters.
    if (text.includes(root)) return true;
    // Longer words only: short ones match too many ordinary names.
    if (word.length < 5) return false;
    // Only in a short run of letters, so a long name that happens to hold the same letters is not caught.
    for (let len = root.length; len <= root.length + 2; len++) {
      for (let i = 0; i + len <= squeezed.length; i++) if (scrambled(squeezed.slice(i, i + len), root)) return true;
    }
    // One letter off, for longer roots only: short ones would catch ordinary names (prick and prok).
    if (root.length < 6) return false;
    return distance(squeezed, root) <= 1 || squeezed.split('').some((_, i) => distance(squeezed.slice(i, i + root.length), root) <= 1);
  });
}

/** The name as it will be kept: trimmed, cut to 32 letters, with markup removed. Falls back to 'Player'. */
export function cleanName(name: string): string {
  const kept = (typeof name === 'string' ? name : '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32);
  return kept && isNameAllowed(kept) ? kept : 'Player';
}

/** The bots' names (the same list is in supabase/lock-leaderboard.sql). */
export const BOT_NAMES = ['Rivet', 'Bolt', 'Sprocket', 'Crank', 'Torque', 'Gasket', 'Piston'];

/** A name nobody chose ("Player", "Player 12") or a bot's: it gets no place on the leaderboard. */
export function isDefaultName(name: string): boolean {
  const tidy = name.trim().toLowerCase();
  return /^player ?[0-9]*$/.test(tidy) || BOT_NAMES.some((bot) => bot.toLowerCase() === tidy);
}

/** A name as it is shown on the leaderboard: a flagged name keeps its first half and the rest becomes *, so it stays readable. */
export function censored(name: string): string {
  if (isNameAllowed(name)) return name;
  const keep = Math.ceil(name.length / 2);
  return name
    .split('')
    .map((ch, i) => (i < keep || ch === ' ' ? ch : '*'))
    .join('');
}
