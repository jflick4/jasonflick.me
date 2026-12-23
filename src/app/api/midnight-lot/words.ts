// What strangers may show each other. Anything a player types goes through here before anyone else sees it.
export const PHRASES = ["Hi neighbour!", "Nice lot!", "Love the skin", "Party time?", "Good game", "Truce?", "You asked for it", "That was sneaky", "Thanks!", "Be friends?", "Nice catch", "See you tomorrow"];
const BAD = ["fuck", "fuk", "fck", "shit", "bitch", "cunt", "nigg", "fagg", "dyke", "tranny", "retard", "slut", "whore", "rape", "rapist", "porn", "penis", "vagina", "dick", "cock", "pussy", "boob", "titty", "titties", "blowjob", "handjob", "cumshot", "jizz", "dildo", "hentai", "nude", "sexy", "horny", "nazi", "hitler", "heil", "kkk", "kys", "killyourself", "suicide", "pedo", "molest", "asshole", "bastard", "wank", "twat", "spic", "chink", "kike", "paki", "coon"];
const SHORT = /\b(ass|sex|cum|fag|anal|anus|tit|tits|hoe|milf)\b/i;
const FINE = /scunthorpe|cocktail|peacock|hancock|cockatoo|cockpit|shuttlecock|dickens|raccoon|cocoon|tycoon|grape|drape|scrape|therapeu|spice|spicy|spicier|torpedo|pakistan|dickson/gi;
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };
export function rude(text: string): boolean {
  const t = text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(FINE, " ").replace(/[0134579@$!]/g, (c) => LEET[c] ?? c);
  const words = t.replace(/[^a-z]+/g, " ").trim(), joined = words.replace(/\b([a-z]) (?=[a-z]\b)/g, "$1"); // "f u c k" is one word
  const squeezed = joined.replace(/(.)\1{2,}/g, "$1$1");
  return SHORT.test(words) || BAD.some((w) => squeezed.includes(w)) || BAD.some((w) => w.length > 4 && squeezed.replace(/ /g, "").includes(w));
}
// Contact details, links and handles: the ways a chat leaves the game.
const digits = (t: string) => t.replace(/[\s().+-]/g, "").match(/\d{6,}/);
export const leaks = (t: string) => /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ca|me|gg|io|co|tv|app|xyz|link|uk)\b|\S+@\S+|(^|\s)@\w|\b(discord|snapchat|snap ?me|insta(gram)?|whats ?app|telegram|tik ?tok|kik)\b/i.test(t) || !!digits(t);
export const tidy = (t: unknown, max: number) => (typeof t === "string" ? t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export function nameProblem(n: string): string | null {
  if (n.length < 3 || n.length > 16) return "Names are 3 to 16 letters long.";
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(n)) return "Use letters, numbers and spaces.";
  if (rude(n) || leaks(n) || /\b(admin|moderator|jasonflick|official|computer)\b/i.test(n)) return "Pick a different name.";
  return null;
}
const A = ["Midnight", "Neon", "Lucky", "Turbo", "Sleepy", "Golden", "Rainy", "Salty", "Cosmic", "Crispy", "Velvet", "Electric"], B = ["Fox", "Noodle", "Otter", "Raccoon", "Dumpling", "Comet", "Panda", "Taco", "Badger", "Moth", "Pickle", "Lantern"];
export const madeUp = (r: () => number) => `${A[Math.floor(r() * A.length)]} ${B[Math.floor(r() * B.length)]} ${10 + Math.floor(r() * 90)}`.slice(0, 20);
