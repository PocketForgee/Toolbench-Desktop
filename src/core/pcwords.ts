// The tools' texts were written for the phone. The Windows build rewrites their wording once, while bundling
// (vite.config.ts), so the shared tool files stay as they are and the Android bundle never changes.
const WORDS: [RegExp, string][] = [
  // Whole sentences that describe Android first.
  [/your phone's model, Android version and security patch, RAM/g, "your PC's model, Windows version, processor, RAM"],
  [/and the battery's charge, health, temperature and voltage/g, "and the battery's charge"],
  [/Uses your phone's own decoder \(Android 9 or later\)/g, "Uses Windows' own decoder"],
  [
    /Record your phone's screen, with your voice if you like, to an MP4 encoded by the phone's own video chip\. It keeps recording while you use other apps; stop from the notification or back here\./g,
    "Record your screen or one window, with your voice if you like, to a WebM video. It keeps recording while you use other apps; stop it back here.",
  ],
  [
    /Record your phone's screen, with your voice if you like, to an MP4…/g,
    "Record your screen or one window, with your voice if you like…",
  ],
  [/It's read on this phone in pieces/g, "It's read on this PC in pieces"],
  [
    /Move files between your phone and a computer on the same Wi-Fi/g,
    "Move files between this PC and a phone or computer on the same Wi-Fi",
  ],
  [
    /Scan the code or type the address into the computer's browser: download what the phone shares, or drop files to send them to the phone\./g,
    "Scan the code with a phone, or type the address into the other computer's browser: download what this PC shares, or send files to it.",
  ],
  [/Allow it in the phone's settings for this app/g, "Allow it in Windows Settings under Privacy & security"],
  [/the phone's video chip/g, "Windows' own H.264 encoder"],
  [/come back here, or tap Stop in the notification, to finish/g, "come back here to finish"],
  [/On Android you can also save it as a WAV file/g, "You can also save it as a WAV file"],
  [/, and HEIC on Android\)/g, ", and HEIC with Windows' HEIF extension)"],
  // Settings say where files are saved.
  [/Save puts them in Downloads\//g, "Save keeps them in "],
  [/", Downloads\/"/g, '", "'],
  [/"Saved" : "Save to Downloads"/g, '"Saved" : "Save"'],
  // The rest.
  [/\b([Tt])his phone\b/g, "$1his PC"],
  [/\b(read on|leaves|leave|to fill) the phone\b/g, "$1 the PC"],
  [/\blanguage the phone can show\b/g, "language Windows can show"],
  [/\bPinch or double tap to zoom\b/g, "Ctrl + scroll or double-click to zoom"],
  [/\bin one tap\b/g, "in one click"],
  [
    /\b([Tt])ap(?= (?:a|an|any|one|to|the|on|it|here|again|where|each|for|pages|as|when|Start|Stop|Add|Again|Send|Connect|Look|Update)\b)/g,
    (m: string) => (m === "Tap" ? "Click" : "click"),
  ],
] as [RegExp, string][];

export const pcWords = (s: string) => WORDS.reduce((t, [re, to]) => t.replace(re, to), s);
