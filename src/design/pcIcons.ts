// The Windows app's own icon set (DESIGN.md §6): drawn for it on a 24 × 24 grid with a 1.75 pen, round ends, and one
// part of each icon filled. The phone keeps icons.ts; only Icon.tsx and toolIcon.ts read this file, behind __PC__, so
// the phone's bundle leaves it out.
//
// A drawing is parts joined by "|". A part is path data, "o x,y,r" a circle, "e x,y,rx,ry" an ellipse or
// "r x,y,w,h,radius" a box. "*" before a part fills it with paper, "#" with ink.
import type { Category } from "../core/types";
import type { IconName } from "./icons";

const PAGE = "*M5 4a1.5 1.5 0 0 1 1.5-1.5h8L19.5 7.5V20a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20z|M14.5 2.5v5h5";
const TRAY = "|M4 16v2.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V16";
const SHIELD = "*M12 2.5 4.5 5.5v6c0 5 3.2 8.5 7.5 10 4.3-1.5 7.5-5 7.5-10v-6z";
const HEART = "*M12 20.5S3 15.3 3 9.3A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 9 2.3c0 6-9 11.2-9 11.2z";
const LENS = "*o10.3,10.3,6.8|M15.3 15.3l5.7 5.7";

/** One drawing for every name the app already uses. */
export const PC_ICON: Record<IconName, string> = {
  search: LENS + "|M7.2 10a3 3 0 0 1 2.6-2.7",
  image: "*r2.5,4,19,16,3|M3 16.5l5-4.8 4 3.8 3-2.6 6 5|o15.8,8.8,1.6",
  pdf: PAGE + "|#r2,11.5,12.5,6,1.5",
  data: "*r2.5,4,19,16,2.5|M2.5 9.5h19M9 9.5V20M15.2 9.5V20",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15",
  text: "M4 5.5h16M4 10h16M4 14.5h11M4 19h7",
  file: PAGE + "|M8.5 13h7M8.5 17h4.5",
  calc: "*r4.5,2.5,15,19,3|#r8,6,8,3.5,1|M8.5 13.5v.01M12 13.5v.01M15.5 13.5v.01M8.5 17.5v.01M12 17.5v.01M15.5 17.5v.01",
  media: "*r2.5,4.5,19,15,3|#M10 9v6l5-3z",
  lock: "*r4.5,10.5,15,11,3|M8 10.5V7.5a4 4 0 0 1 8 0v3|M12 14.8v2.5",
  home: "*M3.5 11.2 12 3.5l8.5 7.7V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z|M9.5 21v-5.5a2.5 2.5 0 0 1 5 0V21",
  grid: "*r3,3,7.5,7.5,2|r13.5,3,7.5,7.5,2|r3,13.5,7.5,7.5,2|*o17.25,17.25,3.75",
  folder: "*M2.5 6.5a2 2 0 0 1 2-2H9l2.5 3h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z|M2.5 11.5h19",
  flow: "*r2.5,3,7,7,2|*r14.5,14,7,7,2|M9.5 6.5H14a4 4 0 0 1 4 4V14",
  gear: "*M10.4 3.2a3.2 3.2 0 0 1 3.2 0l4.7 2.7a3.2 3.2 0 0 1 1.6 2.8v6.6a3.2 3.2 0 0 1-1.6 2.8l-4.7 2.7a3.2 3.2 0 0 1-3.2 0l-4.7-2.7a3.2 3.2 0 0 1-1.6-2.8V8.7a3.2 3.2 0 0 1 1.6-2.8z|o12,12,3.2",
  star: "*M12 3l2.7 5.7 6.1.8-4.5 4.3 1.1 6.2L12 17l-5.4 3 1.1-6.2-4.5-4.3 6.1-.8z",
  clock: "*o12,12,9|M12 6.8V12l3.7 2.3",
  x: "M5.5 5.5l13 13M18.5 5.5l-13 13",
  up: "M12 20V4.5M5.5 11 12 4.5l6.5 6.5",
  down: "M12 4v15.5M5.5 13l6.5 6.5 6.5-6.5",
  check: "M4.5 12.8l5 5 10-11.3",
  alert: "*M10.3 4.2a2 2 0 0 1 3.4 0l7.6 13.2a2 2 0 0 1-1.7 3H4.4a2 2 0 0 1-1.7-3z|M12 9.5V14M12 17.2v.01",
  send: "M3.5 12H20M13.5 5.5 20 12l-6.5 6.5",
  plus: "M12 4.5v15M4.5 12h15",
  sidebar: "r2.5,4,19,16,3|*M5.5 4H9.5v16h-4a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z",
  minus: "M4.5 12h15",
  back: "M14.5 5.5 8 12l6.5 6.5",
  menu: "M3.5 6.5h17M3.5 12h17M3.5 17.5h11",
  zip: "*M4 8.5h16V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z|M4 8.5l2-5h12l2 5|M12 3.5v2.5M12 8.5V11|#r10.3,12,3.4,4.5,1",
  save: "M12 3.5v11M7 9.5l5 5 5-5" + TRAY,
  device: "*r6,2.5,12,19,3|M10.5 18h3",
  heart: HEART,
  book: "*M12 6.5C10 4.8 6.5 4.3 3 4.8v13.5c3.5-.5 7 0 9 1.7 2-1.7 5.5-2.2 9-1.7V4.8c-3.5-.5-7 0-9 1.7z|M12 6.5V20",
  money: "*r2.5,5.5,19,13,2.5|o12,12,2.8|M6 9.5v.01M18 14.5v.01",
  house: "*M5 10.5v10h14v-10l-7-6z|M2.5 12.5 12 4l9.5 8.5|M16.5 7.5V4H19v5.5",
  pin: "*M12 21.5S5 15.5 5 9.8a7 7 0 0 1 14 0c0 5.7-7 11.7-7 11.7z|o12,9.8,2.5",
  chev: "M9 5.5l6.5 6.5L9 18.5",
  chevdown: "M5.5 9l6.5 6.5L18.5 9",
  chevup: "M5.5 15 12 8.5l6.5 6.5",
  play: "*M7 4.5v15l12.5-7.5z",
  pause: "*r5.5,4.5,4.5,15,1.5|*r14,4.5,4.5,15,1.5",
  stepback: "M5 5v14|*M19 5.5v13L9 12z",
  stepfwd: "M19 5v14|*M5 5.5v13L15 12z",
  razor: "*r2,8,7.5,8,1.5|r14.5,8,7.5,8,1.5|M12 3v18",
  moon: "*M20.5 14.3A8.8 8.8 0 1 1 9.7 3.5a7 7 0 0 0 10.8 10.8z",
  sun: "*o12,12,4.3|M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M5 19l1.7-1.7M17.3 6.7 19 5",
  crop: "*r6.5,6.5,11,11,0|M6.5 2v13A2.5 2.5 0 0 0 9 17.5h13M17.5 22V9A2.5 2.5 0 0 0 15 6.5H2",
  rotate: "*r3,11,10,10,2|M9 5.5h5a5.5 5.5 0 0 1 5.5 5.5v4M16.3 12l3.2 3.3 3-3.3",
  flip: "M12 2.5v19|*M9 6.5 3 17.5h6z|M15 6.5l6 11h-6z",
  resize: "*r3,12.5,8.5,8.5,2|M12.5 3.5h8v8M20.5 3.5 13 11",
  compress: "*r3,9.8,18,4.4,1.5|M12 1.8v5M9.5 4.6 12 7.1l2.5-2.5M12 22.2v-5M9.5 19.4l2.5-2.5 2.5 2.5",
  convert: "M3.5 8h15M14.8 4.3 18.5 8l-3.7 3.7M20.5 16h-15M9.2 12.3 5.5 16l3.7 3.7",
  merge: "*r2.5,3,6.5,6.5,2|*r15,3,6.5,6.5,2|M5.75 9.5V11a3 3 0 0 0 3 3h6.5a3 3 0 0 0 3-3V9.5M12 14v7M9 18.3l3 3 3-3",
  scissors: "*o6,6,3|*o6,18,3|M8.5 7.7 21 17.5M8.5 16.3 21 6.5",
  pages: "M15.5 2.5h-10a2 2 0 0 0-2 2V17|*r7.5,6.5,13,15,2|M11 11.5h6M11 15.5h6",
  qr: "*r3,3,7,7,1.5|*r14,3,7,7,1.5|*r3,14,7,7,1.5|M14 14h3.5v3.5M21 14v3M14 21h2.5M21 20.9v.1M6.5 6.5v.01M17.5 6.5v.01M6.5 17.5v.01",
  barcode: "M3.5 5v14M20.5 5v14M12 5v14|#r6.4,5,2.4,14,.3|#r15,5,2.4,14,.3",
  key: "*o7.5,15.5,4.5|M11 12.5 20.5 3M16.5 7l3 3M13.5 10l2 2",
  hash: "M9.5 3l-2 18M16.5 3l-2 18M4 8.5h16.5M3.5 15.5H20",
  shield: SHIELD + "|M8.5 12l2.6 2.6 4.6-5",
  unlock: "*r4.5,10.5,15,11,3|M8 10.5V7a4 4 0 0 1 7.7-1.5|M12 14.8v2.5",
  eye: "*M2 12c2-4 5.7-6.5 10-6.5S20 8 22 12c-2 4-5.7 6.5-10 6.5S4 16 2 12z|#o12,12,2.8",
  eyeoff:
    "M4.5 8.7C3.5 9.6 2.7 10.7 2 12c2 4 5.7 6.5 10 6.5 1.7 0 3.2-.4 4.6-1M9 6c1-.3 2-.5 3-.5 4.3 0 8 2.5 10 6.5-.6 1.2-1.4 2.3-2.3 3.2M3.5 3.5l17 17|o12,12,2.8",
  inspect:
    "M12 21.5H6.5A1.5 1.5 0 0 1 5 20V4a1.5 1.5 0 0 1 1.5-1.5h8L19.5 7.5V10M8.5 8.5h4M8.5 12.5H11|*o16,16,3.7|M18.7 18.7l3 3",
  timer: "*o12,13.5,8|M12 9v4.5M9.5 2.5h5M19 5.5l1.5 1.5",
  calendar:
    "r3,4.5,18,17,3|*M6 4.5h12a3 3 0 0 1 3 3V10H3V7.5a3 3 0 0 1 3-3z|M8 2.5v4M16 2.5v4M8 14.3v.01M12 14.3v.01M16 14.3v.01M8 17.8v.01M12 17.8v.01",
  chart: "*r3.5,12,4,8.5,1|*r10,4,4,16.5,1|*r16.5,8.5,4,12,1",
  trend: "M3 3.5V18a2.5 2.5 0 0 0 2.5 2.5H21M7 15l4.5-5 3.5 3 5.5-7M16.5 6h4v4",
  checklist: "*r3,3.5,6.5,6.5,1.8|*r3,14,6.5,6.5,1.8|M13 6.8h8M13 17.3h8M4.8 6.9l1.2 1.2 2-2.5",
  braces:
    "M9 3.5H8A2.5 2.5 0 0 0 5.5 6v3c0 1.7-.8 3-2.5 3 1.7 0 2.5 1.3 2.5 3v3A2.5 2.5 0 0 0 8 20.5h1M15 3.5h1A2.5 2.5 0 0 1 18.5 6v3c0 1.7.8 3 2.5 3-1.7 0-2.5 1.3-2.5 3v3a2.5 2.5 0 0 1-2.5 2.5h-1|#o12,12,1",
  terminal: "*r2.5,4,19,16,3|M6.5 9l3.5 3-3.5 3M12.5 15.5h5",
  link: "M10 7.5H7.5a4.5 4.5 0 0 0 0 9H10M14 7.5h2.5a4.5 4.5 0 0 1 0 9H14M8.5 12h7",
  globe: "*o12,12,9|M3 12h18|M12 3c3.3 3 4 6 4 9s-.7 6-4 9c-3.3-3-4-6-4-9s.7-6 4-9z",
  wifi: "M2.5 9a14 14 0 0 1 19 0M6 13a9 9 0 0 1 12 0|#o12,17.5,1.7",
  palette:
    "*M12 3a9 9 0 1 0 0 18c1.6 0 2.2-1.2 1.7-2.5-.6-1.6.5-3 2.1-3H18a3 3 0 0 0 3-3C21 7 17 3 12 3z|#o7.5,12,1.1|#o9.5,7.7,1.1|#o14.5,7.5,1.1",
  droplet: "*M12 2.5s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z|M9 14.5a3 3 0 0 0 2.5 3",
  type: "M4.5 7.5v-3h15v3M12 4.5v15M8.5 19.5h7",
  pen: "*M16.3 3.5l4.2 4.2L8.5 19.7l-5.2 1 1-5.2z|M13.5 6.3l4.2 4.2",
  brush:
    "M20.5 3.5c-4 .8-8.5 4.8-11 9.3l1.7 1.7c4.5-2.5 8.5-7 9.3-11z|*M9.5 12.8c-2.7-.3-4.5 1.3-4.7 4-.1 1.5-.9 2.7-2.3 3.2 3 1.5 8.3 1 8.7-5.5z",
  layers: "*M12 3l9 4.8-9 4.7-9-4.7z|M3 12.3 12 17l9-4.7M3 16.5l9 4.7 9-4.7",
  music: "*o6.5,18,3|*o17.5,16,3|M9.5 18V5.5L20.5 3v13",
  mic: "*r8.5,2.5,7,12,3.5|M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8.5 21.5h7",
  wave: "M3 10.5v3M7.5 7v10M12 3v18M16.5 7v10M21 10.5v3",
  film: "*r2.5,4,19,16,2.5|M7.5 4v16M16.5 4v16M2.5 9.3h5M2.5 14.7h5M16.5 9.3h5M16.5 14.7h5",
  camera:
    "*M4.5 7h2.7l1.6-2.5h6.4L16.8 7h2.7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z|o12,13.3,3.7",
  cc: "*r2.5,4,19,16,3|M6 11.5h5M14 11.5h4M6 15.8h8M17 15.8h1",
  volume: "*M3.5 9h4L13 4.5v15L7.5 15h-4z|M16.5 8.5a5 5 0 0 1 0 7M19.3 5.7a9 9 0 0 1 0 12.6",
  ruler: "*M2.5 16.5l14-14 5 5-14 14z|M6.5 12.5l2 2M9.7 9.3l3 3M13 6l2 2",
  scale: "M12 3v17.5M7.5 20.5h9M4 7h16|*M5.5 7l-3 7a3 3 0 0 0 6 0z|*M18.5 7l-3 7a3 3 0 0 0 6 0z",
  thermo: "*M14.8 14V5a2.8 2.8 0 0 0-5.6 0v9a4.8 4.8 0 1 0 5.6 0z|M12 8.5v8|#o12,17.8,1.7",
  flame:
    "*M12 21.5c4 0 7-2.8 7-6.7 0-4.3-3.7-6-4.5-11.3-2.7 1.5-4 4-4 6.5-1-.5-1.7-1.6-1.8-3C6.5 8.7 5 11.5 5 14.8c0 3.9 3 6.7 7 6.7z|M12 21.5c-1.8 0-3-1.2-3-2.9 0-1.6 1.5-2.6 3-4.6 1.5 2 3 3 3 4.6 0 1.7-1.2 2.9-3 2.9z",
  pulse: HEART + "|M6 11.8h3l1.5-3 2.5 5.5 1.5-2.5H18",
  pill: "*M4.3 19.7a5 5 0 0 1 0-7l8.4-8.4a5 5 0 0 1 7 7l-8.4 8.4a5 5 0 0 1-7 0z|M8.5 8.5l7 7",
  car: "*M3 16.5v-4l2-1 2-5a2 2 0 0 1 1.9-1.3h6.2A2 2 0 0 1 17 6.5l2 5 2 1v4a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5z|M5 11.5h14M6 18v2.5M18 18v2.5M7 14.7v.01M17 14.7v.01",
  fuel: "*M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16z|M2.5 21h13M7 6.5h4V10H7zM14 12.5h1.5a2 2 0 0 1 2 2V17a1.8 1.8 0 0 0 3.6 0V9l-3.6-3.5",
  plane: "*M10.3 14.2 3 11.8l1.7-1.7 7.3.5 4.8-5c1.2-1.2 3.3-1.8 4-1.1s.1 2.8-1.1 4l-5 4.8.5 7.3-1.7 1.7z",
  compass: "*o12,12,9|#M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z",
  receipt: "*M5 2.5h14v19l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2-2.3 2z|M8.5 7.5h7M8.5 11.3h7M8.5 15h3.5",
  percent: "*o7,7,3.2|*o17,17,3.2|M19 4.5l-14 15",
  coins: "*o9,9,6.3|M17.3 10a6 6 0 1 1-7.3 7.3M9 6.3v5.4",
  bank: "*M12 2.5 2.5 8v2h19V8z|M5.5 10v7.5M10 10v7.5M14 10v7.5M18.5 10v7.5M4 17.5h16M3 21h18",
  wallet:
    "M18 8V5a2 2 0 0 0-2-2H5.5a2.5 2.5 0 0 0 0 5|*M3 5.5V18a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2H5.5A2.5 2.5 0 0 1 3 5.5z|#o16.8,14.5,1.3",
  briefcase: "*r2.5,7,19,13.5,2.5|M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7M2.5 12.5c6 2.3 13 2.3 19 0M12 13v2.5",
  user: "*o12,8,4.5|M3.5 21a8.5 8.5 0 0 1 17 0",
  users: "*o9,8,4|M2 20.5a7 7 0 0 1 14 0M15.5 4.3a4 4 0 0 1 0 7.4M18 14.5a7 7 0 0 1 4 6",
  idcard: "*r2.5,4.5,19,15,3|o8.5,10.5,2.2|M5 16.5a3.5 3.5 0 0 1 7 0M14.5 9.5h4M14.5 13.5h4",
  mail: "*r2.5,4.5,19,15,3|M3.5 6.5 12 13l8.5-6.5",
  chat: "*M5.5 3.5h13a3 3 0 0 1 3 3V14a3 3 0 0 1-3 3H11l-5 4v-4h-.5a3 3 0 0 1-3-3V6.5a3 3 0 0 1 3-3z|M7.5 8.5h9M7.5 12h5.5",
  stamp: "*M3.5 15.5a2 2 0 0 1 2-2h4c.8-2-1-3.5-1-6a3.5 3.5 0 0 1 7 0c0 2.5-1.8 4-1 6h4a2 2 0 0 1 2 2v2h-17z|M5 21h14",
  sliders: "M3 7h8M17 7h4M3 17h4M13 17h8|*o14,7,3|*o10,17,3",
  wand: "*M17 2.5l1.3 3.7L22 7.5l-3.7 1.3L17 12.5l-1.3-3.7L12 7.5l3.7-1.3z|M3 21l9-9M6 3.5v3M4.5 5h3M19 16v3M17.5 17.5h3",
  blend: "*o9,9.5,6.2|o15,14.5,6.2",
  sort: "M7 4v16M3.5 16.5 7 20l3.5-3.5M13.5 5.5h7M13.5 11h5M13.5 16.5h3",
  dice: "*r3.5,3.5,17,17,4|#o8.5,8.5,1.3|#o15.5,15.5,1.3|#o12,12,1.3",
  sigma: "M18 7.5V4H5.5l7 8-7 8H18v-3.5",
  fx: "M12 3.7c-2.5-1-4 .3-4.3 2.8L6 18c-.4 2.5-1.7 3.3-3.5 2.5M4.5 9.5h7M13.5 12l7 8M20.5 12l-7 8",
  triangle: "*M3 19.5l7.5-15 10.5 15z|M8 19.5c0-1.7-.8-3.2-2.2-4.2",
  atom: '#o12,12,1.7|<ellipse cx="12" cy="12" rx="9.5" ry="3.9" transform="rotate(30 12 12)"/>|<ellipse cx="12" cy="12" rx="9.5" ry="3.9" transform="rotate(90 12 12)"/>|<ellipse cx="12" cy="12" rx="9.5" ry="3.9" transform="rotate(150 12 12)"/>',
  flask: "*M9.5 2.5v6.3L3.8 18a2.3 2.3 0 0 0 2 3.5h12.4a2.3 2.3 0 0 0 2-3.5l-5.7-9.2V2.5|M8 2.5h8M6.5 14.5h11",
  cap: "*M1.5 9 12 4l10.5 5L12 14z|M6 11.3V16c2.5 2.7 9.5 2.7 12 0v-4.7M22.5 9v5.5",
  quote: "*r3,11,7,7,2|*r14,11,7,7,2|M3 13.5C3 9 4.5 6.5 8 5.5M14 13.5c0-4.5 1.5-7 5-8",
  case: "M2.5 18.5l5-13 5 13M4.3 14h6.4M21 11.5v7|*o17.5,15,3.5",
  counter:
    "*r2.5,6,19,12,2.5|M8.8 6v12M15.2 6v12M5 10.3l1.2-.8v5M11 10.3c.4-.9 2-.9 2 .3S11 13 11 14.5h2.1M17.3 9.5h2l-1.2 2c1.6.1 1.5 3-.9 2.9",
  translate:
    "M2.5 5.5h10M7.5 3v2.5M4.5 5.5c.5 4 3 6.5 6.5 8M10.5 5.5c-.5 4-3.5 7-7.5 8.5M12.5 21 17 10.5 21.5 21M14 17.5h6",
  regex: "M15.5 3.5v9M11.6 5.8l7.8 4.5M19.4 5.8l-7.8 4.5M11 19.5h9|#o5.5,18.5,2",
  database: "*e12,5.5,8.5,3|M3.5 5.5v13c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3v-13M3.5 12c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3",
  note: "*M5.5 3.5h13a2 2 0 0 1 2 2V14l-6.5 6.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z|M14 20.5V16a2 2 0 0 1 2-2h4.5M7.5 8h9M7.5 11.5h5",
  kanban: "r2.5,3.5,19,17,3|*r5.3,7,3.6,10,1|*r10.2,7,3.6,6,1|*r15.1,7,3.6,8,1",
  mindmap:
    "*r8,9,8,6,2|o4,4.5,2|o20,4.5,2|o4,19.5,2|o20,19.5,2|M5.5 5.9 8.7 9.3M18.5 5.9l-3.2 3.4M5.5 18.1l3.2-3.4M18.5 18.1l-3.2-3.4",
  hourglass: "*M7 2.5V6c0 3 5 4.5 5 6s-5 3-5 6v3.5h10V18c0-3-5-4.5-5-6s5-3 5-6V2.5z|M5.5 2.5h13M5.5 21.5h13",
  roller: "*r2.5,3,15,6.5,2|M17.5 6H21v6h-9v3|r10,15,4,6.5,1.2",
  brick:
    "*r2.5,5,19,14,1.5|M2.5 9.7h19M2.5 14.3h19M9 5v4.7M16 5v4.7M6 9.7v4.6M12.5 9.7v4.6M18.5 9.7v4.6M9 14.3V19M16 14.3V19",
  bolt: "*M13.5 2.5l-9 11H11l-1 8 9-11h-6.5z",
  battery: "*r2,7,17,10,2.5|M22 10.5v3|#r5,10,6,4,.8",
  pot: "*M4 10.5h16V17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z|M1.5 12H4M20 12h2.5M3.5 10.5c1-2.5 4-4 8.5-4s7.5 1.5 8.5 4M12 6.5V4",
  cup: "*M3.5 9h14v6a5.5 5.5 0 0 1-5.5 5.5H9A5.5 5.5 0 0 1 3.5 15z|M17.5 10.5H19a2.7 2.7 0 0 1 0 5.5h-1.7M8 2.5v3M13 2.5v3",
  dumbbell: "*r4.5,6.5,3.5,11,1.2|*r16,6.5,3.5,11,1.2|M8 12h8M2 9.5v5M22 9.5v5",
  bed: "M2.5 19.5V5M2.5 16h19v3.5M21.5 16v-2.5A3.5 3.5 0 0 0 18 10h-7.5v6|*o6.5,11.5,2",
  wind: "M2.5 8.5H14a3 3 0 1 0-3-3M2.5 12.5h16a3.2 3.2 0 1 1-3.2 3.2M2.5 16.5h8A2.5 2.5 0 1 1 8 19",
  monitor: "*r2.5,3.5,19,13,2.5|M12 16.5V21M7.5 21h9",
  hand: "*M9 12.5V5a2 2 0 0 1 4 0v6l5 1.3a3 3 0 0 1 2.2 3.4L19.5 19a3.5 3.5 0 0 1-3.5 2.5h-3a5 5 0 0 1-4-2l-4-5c-1.2-1.6 1-3.3 2.3-2z",
  torch: "*M7.5 2.5h9V7L14 10.5v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-10L7.5 7z|M7.5 6.5h9M12 13v2.5",
  zoom: LENS + "|M10.3 7.5v5.6M7.5 10.3h5.6",
  level: "*r1.5,7.5,21,9,3|M8.5 7.5v9M15.5 7.5v9|#o12,12,1.7",
  gauge: "*M4.2 18.5a9.5 9.5 0 1 1 15.6 0z|M12 14.5 16 9|#o12,14.5,1.4",
  radar:
    "#o12,12,2|M7.5 16.5a6.4 6.4 0 0 1 0-9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 19.4a10.5 10.5 0 0 1 0-14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8",
  printer: "M7 8.5V3h10v5.5M17.5 12v.01|r2.5,8.5,19,9,2.5|*r7,14,10,7.5,1",
  award: "M8.5 14.5 7 22l5-3 5 3-1.5-7.5|*o12,9,6.5|M9.5 9l1.8 1.8 3.4-3.3",
  tag: "*M3 4.5A1.5 1.5 0 0 1 4.5 3h8l9 9-9 9.5L3 12z|#o8,8,1.5",
  archive: "*M4.5 8.5h15V19a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z|r2.5,3.5,19,5,1.5|M9.5 12.5h5",
  smile: "*o12,12,9|M8 14a4.5 4.5 0 0 0 8 0|#o9,9.5,1|#o15,9.5,1",
  graph: "M3.5 3v15A2.5 2.5 0 0 0 6 20.5h15M6.5 16.5C9 6 12 6 14 10.5s4 4 6.5-5",
  matrix: "M7.5 3.5H4v17h3.5M16.5 3.5H20v17h-3.5|#o9.5,9,1.2|#o14.5,9,1.2|#o9.5,15,1.2|#o14.5,15,1.2",
  share: "M8.7 10.5l6.6-4M8.7 13.5l6.6 4|*o18,5,3|*o6,12,3|*o18,19,3",
  signature: "M3 16c4-4.5 6-12.5 8-12.5S9.5 16 12 16s3-5 5-5 .5 4 4 4M3 20.5h18",
  frame: "*r2.5,2.5,19,19,2|r6.5,6.5,11,11,1|M6.5 14.5l3-3 2.5 2.5 2-1.7 3.5 3",
  laptop: "*r4.5,4,15,11,2|M1.5 19.5h21L20 15H4z",
  window: "r2.5,3.5,19,17,3|*M5.5 3.5h13a3 3 0 0 1 3 3V9h-19V6.5a3 3 0 0 1 3-3z|M6 6.3v.01M9 6.3v.01",
  appicon: "*r3,3,18,18,5.5|M12 8v8M8 12h8",
  eraser:
    "*M3.2 15.3 14 4.5a2 2 0 0 1 2.8 0l3.7 3.7a2 2 0 0 1 0 2.8L10.5 21H7l-3.8-3.5a1.5 1.5 0 0 1 0-2.2z|M9 9.5l6.5 6.5M10.5 21H21",
  wrench: "*M14.5 3.2a5.5 5.5 0 0 0-4 7.5l-7 7a2 2 0 0 0 2.8 2.8l7-7a5.5 5.5 0 0 0 7.5-6.8l-3.3 3.3-3.2-.8-.8-3.2z",
  shieldok: SHIELD + "|M12 11.5v4|#o12,10.3,1.7",
  upload: "M12 14.5v-11M6.5 9 12 3.5 17.5 9" + TRAY,
  history: "M4 4v5h5M4.5 9A9 9 0 1 1 3 13.5M12 7.5V12l3 2",
  trash:
    "*M5.5 7h13l-1 12.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2z|M3.5 7h17M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7M10 11.5V17M14 11.5V17",
};

/** Subjects only tools use. */
const MORE = {
  png: "*r2.5,4,19,16,3|#r6,7.5,3,3,0|#r12,7.5,3,3,0|#r9,10.5,3,3,0|#r15,10.5,3,3,0|#r6,13.5,3,3,0|#r12,13.5,3,3,0",
  webp: "*r2.5,4,19,16,3|o12,12,4.7|M7.3 12h9.4M12 7.3c2 2.7 2 6.7 0 9.4-2-2.7-2-6.7 0-9.4",
  avif: "*r2.5,5.5,19,13,3|M3 15.5c4-7 7-1 10-4s5-2 8 1|#o7.5,9.5,1.3",
  bmp: "*r3,3,18,18,2|M9 3v18M15 3v18M3 9h18M3 15h18|#r9,9,6,6,0",
  gif: "M6.5 8h-2a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2H17|*r6.5,4,15,12,2.5|#M12 7.5v5l4.2-2.5z",
  vector: "M5 17C5 7 19 17 19 7|*r2.5,16.5,4.5,4.5,1|*r17,3,4.5,4.5,1",
  mosaic: "*r3,3,18,18,2.5|M3 9h18M3 15h18M9 3v18M15 3v18|#r3.9,9,5.1,6,0|#r9,3.9,6,5.1,0|#r15,15,5.1,5.1,0",
  collage: "*r3,3,8,11,1.8|r14,3,7,6.5,1.8|r3,17,8,4,1.5|*r14,12.5,7,8.5,1.8",
  portrait: "*r4,2.5,16,19,2.5|o12,9.5,3|M7 18a5 5 0 0 1 10 0",
  meme: "*r3,3,18,18,3|M6.5 7h11M8 17.5h8|#o9,11,1|#o15,11,1|M9.5 13.7a3.5 3.5 0 0 0 5 0",
  pano: "*M2.5 5c6 2.5 13 2.5 19 0v14c-6-2.5-13-2.5-19 0z|M9 6.7v10.6M15 6.7v10.6",
  stack: "*r5,2.5,14,5.5,1.5|r5,9.3,14,5.5,1.5|*r5,16,14,5.5,1.5",
  sidebyside: "*r2,5,9,14,2|*r13,5,9,14,2|M2.5 15l3-3 3 3M13.5 15l3-3 3 3",
  contrast: "o12,12,9|#M12 3a9 9 0 0 1 0 18z",
  drama: "*o12,12,9|M4.5 7h15M3 12h18M4.5 17h15",
  slides: "*r2.5,3.5,19,13,2|M2.5 3.5h19M12 16.5v2M7.5 21.5l4.5-3 4.5 3M7.5 12.5V10M12 12.5v-5M16.5 12.5v-3.5",
  markdown: "*r2,5,20,14,3|M5.5 15V9l3 3.5 3-3.5v6M16.5 9v5.5M14.5 12.7l2 2 2-2",
  htmlpage: PAGE + "|M10 12l-2.5 2.5L10 17M14 12l2.5 2.5L14 17",
  tree: "M5 3.5V17h5M5 9h5|*r10,6.5,11,5,1.5|*r10,14.5,11,5,1.5",
  headphones: "M3.5 15v-2a8.5 8.5 0 0 1 17 0v2|*r2.5,14,4.5,7,2|*r17,14,4.5,7,2",
  metronome: "*M9 3h6l4 18H5z|M12 15.5l6-11M6.3 15.5h11.4",
  tuner: "M8 3v6a4 4 0 0 0 8 0V3M12 13v8.5M3.5 6v4M20.5 6v4",
  disc: "*o12,12,9|o12,12,2.5|M12 6.3a5.7 5.7 0 0 1 5.7 5.7",
  clapper: "*M3 10.5h18V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z|M3 10.5l-.7-3.7 17.5-4 .7 3.5zM8 5.5l2.5 3M13.5 4.2l2.5 3",
  tallvideo: "*r6.5,2.5,11,19,2.5|#M10.3 9v6l4.7-3z",
  bell: "*M6 16.5v-6a6 6 0 0 1 12 0v6l1.5 2h-15z|M10 21.5h4M12 4.5V2.5",
  speech: "*o9,8,4|M2 20.5a7 7 0 0 1 14 0M18 6a4 4 0 0 1 0 5M20.5 3.5a8 8 0 0 1 0 10",
  glass: "*M5.5 3h13L17 21.5H7z|M6.2 11c2-1.5 4 1.5 5.8 0s4-1 5.8 0",
  shoe: "*M3 7.5V18a2 2 0 0 0 2 2h14a2.5 2.5 0 0 0 2-4c-1-1.3-6-2.5-8.5-8.5l-3 2.3C7 10.3 4.5 9 3 7.5z|M11.5 12l2-1.5M14 14.7l2-1.5M3 16.5h18.5",
  pizza: "*M12 21.5 3 6.5c5.5-4 12.5-4 18 0z|M5 9.8c4.5-2.8 9.5-2.8 14 0|#o10.5,12,1.2|#o14,13.5,1.2",
  basket: "*M3 10h18l-2 11H5z|M8 10l3-6.5M16 10l-3-6.5M9.5 14v3.5M14.5 14v3.5",
  pan: "*M3 10h18l-2 8.5a2.5 2.5 0 0 1-2.5 2h-9a2.5 2.5 0 0 1-2.5-2z|M1.8 10h20.4M8 6.5c0-1.5 1.5-1.5 1.5-3M14 6.5c0-1.5 1.5-1.5 1.5-3",
  meat: "*M13.5 3.5c4-1.5 8 2 7 6.5-1 5-7 8-11 7.5L6.5 20A2 2 0 1 1 4 17.5l2.5-3C6 10.5 8.5 5.5 13.5 3.5z|o15.3,8.7,2",
  stairs: "*M3 20.5V16h4.5v-4.5H12V7h4.5V3.5H21v17z",
  fence: "*M3.5 21V8L6 4.5 8.5 8v13zM9.5 21V8L12 4.5 14.5 8v13zM15.5 21V8L18 4.5 20.5 8v13z|M2 11h20M2 16.5h20",
  tank: "*M4 6.5V18c0 1.7 3.5 3 8 3s8-1.3 8-3V6.5|e12,6,8,3|M4 13.5c2.5 1.5 5-1 8 0s5.5 1.5 8 0",
  solar: "*M5.5 9h13l3 11h-19z|M12 9v11M4 14.5h16M12 2v3.5M6 3.5l1.3 2M18 3.5l-1.3 2",
  bulb: "*M9 17c0-2.5-3.5-4-3.5-8a6.5 6.5 0 0 1 13 0c0 4-3.5 5.5-3.5 8z|M9.5 20.5h5M12 17v-4.5",
  resistor: "M1.5 12H6M18 12h4.5|*r6,8,12,8,3|M9.5 8v8M12 8v8M15 8v8",
  snow: "M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4.3 12 6.8l2.5-2.5M9.5 19.7l2.5-2.5 2.5 2.5",
  plug: "M8.5 2.5V8M15.5 2.5V8M12 18v4|*M5.5 8h13v3.5a6.5 6.5 0 0 1-13 0z",
  floorplan: "*r3,3,18,18,1.5|M3 13h8M11 3v6M15 21v-8h6",
  map: "*M2.5 6.5 9 4l6 2.5L21.5 4v13.5L15 20l-6-2.5L2.5 20z|M9 4v13.5M15 6.5V20",
  suitcase: "*r3.5,7,17,13.5,3|M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7M8 7v13.5M16 7v13.5",
  tire: "*o12,12,9.5|o12,12,4|M12 2.5V8M12 16v5.5M2.5 12H8M16 12h5.5",
  route: "M6 19.5h9.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H18|*o4.5,19.5,2.3|*o19.5,5.5,2.3",
  sunrise: "*M6 17a6 6 0 0 1 12 0z|M2 17h20M5 21h14M12 7.5v-5M9.5 5 12 2.5 14.5 5M3 10l2 1.5M21 10l-2 1.5",
  passport: "*r4.5,2.5,15,19,2.5|o12,10,3.7|M8.3 10h7.4M9 17.5h6",
  jar: "*M5 8.5h14V19a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19z|r3.5,4,17,4.5,1.5|o12,15,2.8",
  card: "*r2.5,5,19,14,2.5|#r2.5,8.5,19,2.8,0|M6 15.5h4",
  pie: "*M10.5 4a9 9 0 1 0 9.5 9.5h-9.5z|M14.5 2.5a7.5 7.5 0 0 1 7 7h-7z",
  umbrella: "*M2.5 12.5a9.5 9.5 0 0 1 19 0z|M12 3V1.5M12 12.5V19a2.5 2.5 0 0 1-5 0",
  plant: "M12 21.5V11M7 21.5h10|*M12 15c0-4 2.5-6.5 8-6.5 0 4.5-2.5 7-8 6.5z|*M12 11.5C12 7 9.5 4 4 4c0 5 2.5 8 8 7.5z",
  taxform: PAGE + "|M9 18l6-6.5M9.3 12v.01M14.7 17.5v.01",
  cart: "M2 3.5h3l.7 3.5|*M5.7 7H21l-2 8.5H7.5z|#o9,19.5,1.6|#o17,19.5,1.6",
  box: "*M12 2.5 21 7v10l-9 4.5L3 17V7z|M3 7l9 4.5L21 7M12 11.5v10",
  truck: "*r1.5,5.5,12.5,11,1.5|M14 9h4l4 4.5v3h-8|*o6,18,2.3|*o17.5,18,2.3",
  target: "*o12,12,9.5|o12,12,5.3|#o12,12,1.7",
  megaphone: "*M3 9.5v5h4L18 19.5v-15L7 9.5z|M8 14.5l1.5 6h3M21 10v4",
  cursor: "*M5 3l14.5 7.5-6.3 2.2L10.5 19z",
  circle: "*o12,12,9|M12 12l6.3-6.3|#o12,12,1.4",
  shapes: "*r3,11,10,10,1.5|o16,8,5.5",
  line: "M4 3v17h17M4.5 18.5 20 5|#o9,14.5,1.5|#o15.5,8.9,1.5",
  bellcurve: "*M2.5 18c5.5 0 5.5-13 9.5-13s4 13 9.5 13z|M12 5v13M2.5 21h19",
  scatter: "M3.5 3v17.5H21M6.5 17.5 19 6|#o8,12,1.3|#o12.5,14,1.3|#o13,8,1.3|#o18,11,1.3",
  vector2: "M5 19 19 5M12 5h7v7M5 6v13h13|#o5,19,1.7",
  integral: "M16.5 4.5c-2-2-4.3-.8-4.6 2l-1 11c-.3 2.8-2.5 4-4.5 2M15.5 14.5l5 6M20.5 14.5l-5 6",
  root: "M2 13h3l3.5 7.5L13 4h9M14.5 10l5.5 7M20 10l-5.5 7",
  divide: "M4 12h16|#o12,6.2,1.9|#o12,17.8,1.9",
  equals: "M4.5 8.5h15M4.5 15.5h15",
  fraction: "M4.5 12h15|*r9,3,6,6,1.5|*r9,15,6,6,1.5",
  element: "*r3.5,3.5,17,17,2.5|M8.5 17.5V9.5l7 8v-8M7 6.5v.01",
  ramp: "*M2.5 20.5h19V9z|o9.5,8.5,3.5|M15.5 5.5l3-1.5",
  flashcards: "M7.5 3.5H19A2.5 2.5 0 0 1 21.5 6v9|*r2.5,7,15.5,13.5,2.5|M7 12h6.5M7 16h4",
  keyboard: "*r1.5,6,21,12.5,2.5|M5.5 10v.01M9 10v.01M12.5 10v.01M16 10v.01M19 10v.01M8 14.8h8",
  squared: "*r3.5,2.5,17,19,2|M3.5 8.5h17M3.5 15h17M9.2 2.5v19M14.8 2.5v19",
  quadrants: "r3,3,18,18,3|*M12 3h6a3 3 0 0 1 3 3v6h-9z|*M3 12h9v9H6a3 3 0 0 1-3-3z",
  flag: "M5 21.5V3|*M5 4c4-2 8 2 14 0v9c-6 2-10-2-14 0z",
  loopcheck: "M20 8a9 9 0 1 0 1 5.5M20.5 3.5V8H16M8.5 12.2l2.6 2.6 4.6-5",
  clipboard: "*r3.5,4.5,17,17,2.5|*r7.5,2.5,9,4,1.2|M8 12h8M8 16h5",
  bookmark: "*M6 3h12v18.5L12 17l-6 4.5z",
  gantt: "M3 3v18|*r5.5,4,9,4.2,1.2|*r9,10,9,4.2,1.2|*r12.5,16,9,4.2,1.2",
  whiteboard: "*r2.5,3.5,19,13,2|M6.5 12c2-5 4 3 6-1s3-1 5 0M8.5 21l1.7-4.5M15.5 21l-1.7-4.5",
  hook: "M15 7v8a5 5 0 0 1-10 0v-3l3.5 3|*o15,4.7,2.3",
  fingerprint:
    "M6 19c1-2 1.5-4 1.5-7a4.5 4.5 0 0 1 9 0c0 3.5-.5 6.5-2 9.5M12 12c0 4-1 7-2.5 9.5M3.5 14.5c.3-1 .5-1.5.5-2.5a8 8 0 0 1 14.5-4.7M20 11.5c.2 2.5 0 4.5-.5 7",
  certificate: "*r2.5,4,19,12.5,2|M6 8h8M6 11.5h5M15.5 18v4l1.7-1 1.7 1v-4|*o17.2,15.5,3",
  branch: "M6.5 7.5v9M17.5 9.5c0 4-5 4-11 5.5|*o6.5,5,2.5|*o6.5,19,2.5|*o17.5,7,2.5",
  containers: "*r3,11.5,5.5,5.5,1|*r9.5,11.5,5.5,5.5,1|*r9.5,5,5.5,5.5,1|r16,11.5,5.5,5.5,1|M1.5 20.5h21",
  server: "*r3,3.5,18,7,2|*r3,13.5,18,7,2|M7 7v.01M7 17v.01M12 7h5M12 17h5",
  network: "*r9,2.5,6,5.5,1.5|*r2.5,16,6,5.5,1.5|*r15.5,16,6,5.5,1.5|M12 8v4M5.5 16v-2a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2",
  curve: "M4.5 18.5C11 18.5 13 5.5 19.5 5.5M4.5 18.5H13M19.5 5.5H11|*o4.5,18.5,2|*o19.5,5.5,2",
  shadow: "M20.5 8v10a2.5 2.5 0 0 1-2.5 2.5H8|*r3,3,14,14,2.5",
  corner: "*M3.5 20.5v-17H11a9.5 9.5 0 0 1 9.5 9.5v7.5z|M3.5 8.5H11a4.5 4.5 0 0 1 4.5 4.5v7.5",
  blob: "*M12 3c4 0 5 2.5 7.5 4.5s2 6-.5 8.5-5 5-9 4.5-7.5-3-7-7.5S8 3 12 3z",
  button: "*r2,6.5,20,11,4|M7 12h10",
  spinner: "M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M5.3 18.7l2.8-2.8",
  waves: "*M2.5 14c3-4 6 2 9.5-1.5s6-2 9.5.5v6a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z|M2.5 7.5c3-4 6 2 9.5-1.5s6-2 9.5.5",
  dots: "#o5,5,1.7|#o12,5,1.7|#o19,5,1.7|#o8.5,12,1.7|#o15.5,12,1.7|#o5,19,1.7|#o12,19,1.7|#o19,19,1.7",
  checker:
    "*r3,3,18,18,2|#r3.9,3.9,4.1,4.1,0|#r12,3.9,4,4.1,0|#r8,8,4,4,0|#r16,8,4.1,4,0|#r3.9,12,4.1,4,0|#r12,12,4,4,0|#r8,16,4,4.1,0|#r16,16,4.1,4.1,0",
  wheel: "*o12,12,9|M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9",
  swatches: "*r3,3,6.5,18,2|M9.5 8 14 3.5 18.6 8.1 9.5 17M13.5 13.5H19a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H6.5|#o6.2,17.3,1",
  poster: "*r4,2.5,16,19,2|#r7.5,6,9,4,1|M7.5 14h9M7.5 17.5h5",
  fontfile: PAGE + "|M8.5 13.5V12h7v1.5M12 12v6",
  typescale: "M2.5 19 6 10.5 9.5 19M3.7 16.3h4.6M11.5 19l5-13.5L21.5 19M13.3 14.5h6.5",
  drive: "*M5.5 4h13l3 9.5V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-4.5z|M2.5 13.5h19M17.5 16.8v.01M6.5 16.8h5",
  comic: "*r3,3,18,18,2|M12 3v18M12 11h9M3 14h9",
  noise:
    "#o5,6,1.1|#o10,4,1.1|#o16,6,1.1|#o20,10,1.1|#o7,11,1.1|#o13,10,1.1|#o17,14.5,1.1|#o4,16,1.1|#o10,16,1.1|#o14,20,1.1|#o20,19.5,1.1|#o7.5,20.5,1.1",
  screen: "*r2.5,4,19,16,2|M2.5 4h19|#r14.5,12.5,2.5,2.5,0",
  steps:
    "*M5 3.5c2.5 0 3.5 2.5 3.5 5S8 13 6 13s-3-2-3-4.5 0-5 2-5z|*M18 8c2 0 3 2.5 3 5s-1 4.5-3 4.5-2.5-2-2.5-4.5S15.5 8 18 8z|M4 16.5c0 2 .5 3 2 3s2-1 2-3M16 20.5c0 .7.7 1.5 2 1.5",
  baby: "*o12,12,9|M9 15.5a4 4 0 0 0 6 0M12 3c-2 1.5-1 4 1 3.5|#o8.5,11,1.1|#o15.5,11,1.1",
  body: "*o12,5,2.7|M12 8v6.5M5.5 10h13M8.5 21.5l3.5-7 3.5 7",
  gem: "*M6.5 4h11l4 5.5L12 21 2.5 9.5z|M2.5 9.5h19M12 21 8.5 9.5l3.5-5.5 3.5 5.5z",
  ring: "*o12,14.5,7|M9 7.7 6.5 4.5l2-2h7l2 2L15 7.7",
  shirt: "*M8 3 2.5 6.5l2 4.5 2.5-1V21h10V10l2.5 1 2-4.5L16 3c-1 2.5-7 2.5-8 0z",
  speaker: "*r5,2.5,14,19,2.5|o12,14.5,3.5|#o12,7,1.3",
  id3: "*r3,3,18,18,3|M10 16.5V8l6-1.3v8.5|#o8.3,16.5,1.7|#o14.3,15.2,1.7",
  eq: "M6 3v18M12 3v18M18 3v18|*r3.5,12,5,4,1.3|*r9.5,6,5,4,1.3|*r15.5,14,5,4,1.3",
  spectrum: "*r2.5,4,19,16,2.5|M6.5 16.5v-3M10 16.5V9M13.5 16.5v-5M17 16.5V7.5",
  gauge2: "*o12,12,9.5|M12 12l4.5-3.5M6 12v.01M8 7.5v.01M12 5.7v.01M8 17h8",
  quiz: "*o12,12,9|M9.3 9.3a2.8 2.8 0 1 1 4 2.7c-.9.5-1.3 1-1.3 2M12 17v.01",
  isbn: "*M5 5a2.5 2.5 0 0 1 2.5-2.5H19v15H7.5A2.5 2.5 0 0 0 5 20z|M5 20a2 2 0 0 0 2 1.5h12M9 7v6M11.5 7v6M15 7v6",
  phone: "*M6 3h3l1.7 4.7-2.2 1.7a12 12 0 0 0 6 6l1.8-2.2L21 15v3a3 3 0 0 1-3.3 3C10 20.3 3.7 14 3 6.3A3 3 0 0 1 6 3z",
  at: "o12,12,3.7|M15.7 8.3v5.2a2.6 2.6 0 0 0 5.3-.5v-1a9 9 0 1 0-3.5 7.1",
  paragraph: "M10 20.5v-17h9M15 3.5v17|*M10 3.5a4.7 4.7 0 0 0 0 9.5z",
  broom: "M20.5 3.5 13 11|*M10 9.5l4.5 4.5c-1 4-4 6.5-9 7L3 18.5c2-1.5 5.5-5 7-9z|M7.5 20.5l2-3",
  star4: "*M12 2.5l2.3 7.2 7.2 2.3-7.2 2.3-2.3 7.2-2.3-7.2L2.5 12l7.2-2.3z",
  sticky: "*M4 4h16v10.5L14.5 20H4z|M14.5 20v-5.5H20",
  rocket: "*M12 2.5c4 2.5 5.5 6.5 5 11.5l-2 2.5H9L7 14c-.5-5 1-9 5-11.5z|M7 13l-3 3v4l4-2M17 13l3 3v4l-4-2|o12,9,1.8",
  chartline: "*r2.5,3.5,19,17,3|M6.5 15.5l3.5-4 3 2.5 4.5-6",
  braille: "#o8,5,1.8|#o8,12,1.8|#o16,12,1.8|#o16,19,1.8|o16,5,1.5|o8,19,1.5",
  morse: "#o4.5,12,1.7|#r8.5,10.3,7,3.4,1.7|#o19.5,12,1.7",
  radio: "*r3,9,18,12,2.5|M7 9l11-6.5M13.5 13h4M13.5 17h4|o8,15,2.5",
  hi: "*r2.5,4,19,16,3|M6.5 8v8M11 8v8M6.5 12H11M15.5 11v5M15.5 8v.01",
  rows: "*r2.5,4,19,4.5,1.5|r2.5,10,19,4.5,1.5|*r2.5,16,19,4.5,1.5",
  columns: "*r3,3.5,5,17,1.5|r9.5,3.5,5,17,1.5|*r16,3.5,5,17,1.5",
  pivot: "*r3,3,18,18,2.5|M3 9h18M9 3v18M13 17h3.5v-3.5M12.5 13l4 4",
  funnel: "*M3 4h18l-7 8.5V19l-4 2v-8.5z",
  mask: "*M2.5 7c6-1.5 13-1.5 19 0 0 6-2 10-5.5 10-2 0-2.5-2.5-4-2.5S10 17 8 17c-3.5 0-5.5-4-5.5-10z|#e8,10.8,1.7,1.1|#e16,10.8,1.7,1.1",
  gap: "*r3,4,18,16,2.5|M3 9.3h18M3 14.7h18M10 4v16|#r12.5,11,5.5,2,1",
  twin: "M16 7V4.5a2 2 0 0 0-2-2H4.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H7|*r8,8,13.5,13.5,2.5|M12 13h5.5M12 17h5.5",
};

/** What a tool does to its subject, drawn small in the corner. */
const MARK = {
  to: "M12.5 18H22M18.5 14.3l3.7 3.7-3.7 3.7",
  squeeze: "M17.5 12v4M15.3 14.2l2.2 2.2 2.2-2.2M17.5 23.5v-4M15.3 21.3l2.2-2.2 2.2 2.2",
  size: "M13.5 22 22 13.5M17.8 13.5H22v4.2M13.5 17.8V22h4.2",
  crop: "M15 12v7.5h7.5M12 15h7.5v7.5",
  cut: "o14.7,21,1.7|o20.3,21,1.7|M15.7 19.6 20.3 13M19.3 19.6 14.7 13",
  turn: "M21.8 17.5a4.3 4.3 0 1 1-1.5-3.3M21.8 12v2.8H19",
  flip: "M17.5 12v11M14.8 14.5l-2.6 6h2.6zM20.2 14.5l2.6 6h-2.6z",
  lock: "*r13.3,16.7,8.4,6,1.4|M15.3 16.7v-1.5a2.2 2.2 0 0 1 4.4 0v1.5",
  unlock: "*r13.3,16.7,8.4,6,1.4|M15.3 16.7v-1.9a2.2 2.2 0 0 1 4.2-.8",
  key: "*o15.3,20,2.4|M17.1 18.2l5-5M20.2 15.1l1.7 1.7",
  plus: "M17.5 13v9M13 17.5h9",
  minus: "M13 17.5h9",
  x: "M14 14l7.5 7.5M21.5 14 14 21.5",
  check: "M13 18l3 3 6-7",
  find: "*o16.5,16.5,3.5|M19.2 19.2l3.3 3.3",
  see: "*M12 18c1.3-2.4 3.2-3.7 5.5-3.7S21.7 15.6 23 18c-1.3 2.4-3.2 3.7-5.5 3.7S13.3 20.4 12 18z|#o17.5,18,1.1",
  hide: "*M12 18c1.3-2.4 3.2-3.7 5.5-3.7S21.7 15.6 23 18c-1.3 2.4-3.2 3.7-5.5 3.7S13.3 20.4 12 18z|M13.5 22.5l8-9",
  pen: "*M20 12.5l2.7 2.7-6.3 6.3-3.4.7.7-3.4z",
  drop: "*M17.5 12s4.2 4.2 4.2 6.8a4.2 4.2 0 0 1-8.4 0c0-2.6 4.2-6.8 4.2-6.8z",
  spark: "*M17.5 11.8l1.6 4.1 4.1 1.6-4.1 1.6-1.6 4.1-1.6-4.1-4.1-1.6 4.1-1.6z",
  text: "M13.5 15.5v-2h8.5v2M17.75 13.5v8.5M16 22h3.5",
  hash: "M13.5 16.3H22.5M13 20h9M16.5 13.2l-1 9.6M20.5 13.2l-1 9.6",
  count: "M13.5 14.5l1.7-1.2v8.7M18.3 15.3c.3-2.6 4-2.5 4 0 0 2.2-4 4-4 6.7h4.2",
  sort: "M15 12.5v9.5M12.8 19.8l2.2 2.2 2.2-2.2M19 14h4M19 17.5h3M19 21h2",
  lines: "M13.5 14h9M13.5 18h9M13.5 22h5.5",
  grid: "*r13,13,9.5,9.5,1.5|M13 17.5h9.5M17.5 13v9.5",
  braces:
    "M16.5 12.8c-1.7 0-1.9.8-1.9 2.1 0 1.6-.2 2.4-1.6 2.9 1.4.5 1.6 1.3 1.6 2.9 0 1.3.2 2.1 1.9 2.1M19.3 12.8c1.7 0 1.9.8 1.9 2.1 0 1.6.2 2.4 1.6 2.9-1.4.5-1.6 1.3-1.6 2.9 0 1.3-.2 2.1-1.9 2.1",
  angle: "M16.2 14l-3.9 4 3.9 4M19.3 14l3.9 4-3.9 4",
  note: "*o14.8,21,1.8|*o20.5,19.7,1.8|M16.6 21v-7.5l5.7-1.2v7.4",
  play: "#M14.5 13v9.5l7.7-4.7z",
  pic: "*r12.3,13,10.7,9,1.7|M12.8 20.3l3-2.9 2.2 2.2 1.7-1.5 3 2.7",
  page: "*M13.5 13.5a1 1 0 0 1 1-1h4.3l3.2 3.2v6.8a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1z|M15.8 17.7h4M15.8 20.5h4",
  chart: "M13 22.5h10M15 19.8v-2.3M18 19.8v-6M21 19.8v-4",
  clock: "*o17.5,17.7,5|M17.5 15v2.7l1.9 1.2",
  globe: "*o17.5,17.5,5|M12.5 17.5h10M17.5 12.5c2.5 3 2.5 7 0 10-2.5-3-2.5-7 0-10",
  sound: "*M12.5 16.3h2l3-2.5v8.4l-3-2.5h-2z|M20 15.8a3.2 3.2 0 0 1 0 4.4M22 13.8a6 6 0 0 1 0 8.4",
  mute: "*M12.5 16.3h2l3-2.5v8.4l-3-2.5h-2z|M20 16l3.3 4M23.3 16 20 20",
  fast: "#M12.5 14v8l5-4z|#M18 14v8l5-4z",
  join: "M13 13.5l4.5 4.5 4.5-4.5M17.5 18v5",
  split: "M17.5 12.5v4.5l-4.3 5M17.5 17l4.3 5",
  back: "M22.5 21.5c0-3.3-2-5-5-5h-4.5M16 13.5l-3.2 3 3.2 3",
  coin: "*o17.5,17.5,5|M17.5 14.8v5.4",
  percent: "M21.7 13.3l-8.4 9|*o14.7,14.7,1.7|*o20.3,20.8,1.7",
  user: "*o17.5,15.3,2.6|M12.8 23a4.7 4.7 0 0 1 9.4 0",
  shuffle: "M12.5 14.5H14l5 7h3.5M12.5 21.5H14l1.5-2M17.5 16.5l1.5-2h3.5M21 12.5l2 2-2 2M21 19.5l2 2-2 2",
  bolt: "*M18.7 11.8l-5.7 6.7h3.7l-.9 5 6-7.2h-3.9z",
  phone: "*r14,12.3,7.5,11,1.6|M16.8 20.8h2",
  out: "M17.5 12.3v7M14.7 16.7l2.8 2.8 2.8-2.8M13 23h9",
  stamp: "*o17.5,17.5,4.8|M15.5 17.5l1.5 1.5 2.5-3",
  warn: "*M17.5 12.5l5.5 10H12z|M17.5 16.3v2.7",
  cal: "*r12.7,13.3,9.8,9.2,1.5|M12.7 16.7h9.8M15.5 12v2.3M19.7 12v2.3",
  heart: "*M17.5 22.5s-5-3-5-6.3a2.7 2.7 0 0 1 5-1.4 2.7 2.7 0 0 1 5 1.4c0 3.3-5 6.3-5 6.3z",
  star: "*M17.5 12l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8L12 16l3.8-.5z",
  wave: "M13 16.5v2.5M15.7 14v7.5M18.5 12.5v10.5M21.2 15v5.5",
  dots: "#o13.8,18,1.3|#o17.8,18,1.3|#o21.8,18,1.3",
  frame: "*r12.5,12.5,10,10,1.5|r15,15,5,5,.5",
  round: "M22.5 22.5V19a6.5 6.5 0 0 0-6.5-6.5h-3.5",
  up: "M17.5 23v-9.5M13.8 17l3.7-3.7 3.7 3.7",
  pin: "*M17.5 23s-4.5-3.8-4.5-6.8a4.5 4.5 0 0 1 9 0c0 3-4.5 6.8-4.5 6.8z|#o17.5,16.3,1.2",
  shield: "*M17.5 12l5 1.9v3.6c0 2.8-2 4.7-5 5.7-3-1-5-2.9-5-5.7v-3.6z",
  sun: "*o17.5,17.5,2.4|M17.5 12.3v1M17.5 21.7v1M12.3 17.5h1M21.7 17.5h1M13.9 13.9l.7.7M20.4 20.4l.7.7M21.1 13.9l-.7.7M14.6 20.4l-.7.7",
  link: "M16.3 15h-.8a3 3 0 0 0 0 6h.8M19 15h.8a3 3 0 0 1 0 6H19M16 18h3.3",
  A: "M13.5 22.5l4-9.5 4 9.5M15 19.3h5",
  B: "M14.5 13v9.5h3.7a2.7 2.7 0 0 0 0-5.3h-3.7 3.2a2.1 2.1 0 0 0 0-4.2z",
  C: "M21.5 14.8a4.7 4.7 0 1 0 0 6",
  G: "M21.7 14.8a4.7 4.7 0 1 0 .4 3.7h-3.8",
  H: "M14.3 13v9.5M21 13v9.5M14.3 17.7H21",
  I: "M17.7 13v9.5M15.5 13h4.5M15.5 22.5H20",
  J: "M20.5 13v6.5a3 3 0 0 1-6 0",
  K: "M14.8 13v9.5M21 13l-6.2 5.5M17 16.7l4.2 5.8",
  M: "M13 22.5V13l4.6 5.7 4.6-5.7v9.5",
  N: "M14.2 22.5V13l6.8 9.5V13",
  P: "M14.8 22.5V13h3.7a3 3 0 0 1 0 6h-3.7",
  R: "M14.8 22.5V13h3.7a2.8 2.8 0 0 1 0 5.7h-3.7M18.3 18.7l3.2 3.8",
  S: "M21 14.7c-.5-1.1-1.7-1.7-3.3-1.7-1.9 0-3.2.9-3.2 2.3 0 3.3 6.9 1.5 6.9 4.7 0 1.5-1.4 2.5-3.5 2.5-1.8 0-3.2-.8-3.7-2",
  T: "M14 13h7.5M17.75 13v9.5",
  W: "M12.5 13l2.3 9.5 2.8-7 2.8 7 2.3-9.5",
  X: "M14 13l7.3 9.5M21.3 13 14 22.5",
  Z: "M14.3 13h7l-7 9.5h7",
  7: "M14 13h7.5l-4.8 9.5",
};

const ALL: Record<string, string> = /*#__PURE__*/ Object.assign({}, PC_ICON, MORE);

const drawn = new Map<string, string>();
const part = (p: string): string => {
  if (p[0] === "<") return p;
  const c = p[0] === "*" ? ' class="f"' : p[0] === "#" ? ' class="k"' : "";
  const d = c ? p.slice(1) : p;
  const n = d.slice(1).split(",");
  if (d[0] === "o") return `<circle${c} cx="${n[0]}" cy="${n[1]}" r="${n[2]}"/>`;
  if (d[0] === "e") return `<ellipse${c} cx="${n[0]}" cy="${n[1]}" rx="${n[2]}" ry="${n[3]}"/>`;
  if (d[0] === "r") return `<rect${c} x="${n[0]}" y="${n[1]}" width="${n[2]}" height="${n[3]}" rx="${n[4]}"/>`;
  return `<path${c} d="${d}"/>`;
};
const draw = (spec: string) => spec.split("|").map(part).join("");

/** SVG for a name of the set, or for a tool's "subject+action". The action's halo cuts it free from the subject. */
export function pcSvg(name: string): string {
  let s = drawn.get(name);
  if (s == null) {
    const [base, mark] = name.split("+") as [string, string?];
    s = draw(ALL[base] ?? PC_ICON.file);
    if (mark) {
      const m = draw((MARK as Record<string, string>)[mark] ?? "");
      s += `<g class="halo">${m}</g><g class="mk">${m}</g>`;
    }
    drawn.set(name, s);
  }
  return s;
}
export const known = (name: string) => {
  const [base, mark] = name.split("+") as [string, string?];
  return base in ALL && (!mark || mark in MARK);
};

// ---------- which drawing a tool gets ----------
// One line per rule, "pattern drawing", tried in order against the tool's id within its group.
const TOOLS: Record<Category, string> = {
  Images: `
photo-editor image+pen
screenshot-studio monitor+spark
screenshot-annotator monitor+pen
^batch-image-processor stack+spark
batch-resize stack+size
batch-converter stack+to
batch-compressor stack+squeeze
batch-rotate stack+turn
batch-crop stack+crop
batch-watermark stack+stamp
batch-exif stack+cal
rotate-flip-and-crop stack+flip
target-size image+K
compress image+squeeze
optimizer image+bolt
exam-form signature+size
dpi printer+size
resizer image+size
circle-crop portrait+round
crop crop
rotat rotate
flipper flip
remove-metadata image+hide
image-metadata image+lines
dimensions image+see
histogram chartline
compare sidebyside+find
blur-and-redact portrait+drop
pixelate-image bmp
^pixelate portrait+grid
pixel-art mosaic
blur-image droplet
denoise noise+x
film-grain noise
sharpen triangle
vignette contrast+round
grid-splitter collage+split
panorama-carousel pano+split
splitter image+split
combiner collage+plus
collage collage
contact-sheet collage+lines
side-by-side sidebyside
screenshots-vertical stack
print-layout printer+pic
palette-from swatches+pic
color-extractor palette+pic
remove-watermark stamp+x
watermark stamp+pic
date-stamp image+cal
filters blend
effects image+spark
auto-enhance wand
grayscale contrast
sepia image+clock
invert contrast+back
duotone blend+C
posterize layers+pic
threshold contrast+minus
emboss shadow+pic
edge-detection image+frame
pencil-sketch pen+pic
halftone dots
colorize palette+plus
gamma sun+pic
hue-shift wheel+back
solarize sun+back
lut wheel+grid
color-replace wheel+to
color-blindness-check eye+check
blindness-simulator eye+C
image-viewer image+find
border-and-frame frame
rounded-corners corner
browser-mockup window+pic
macos-window window+M
windows-window window+W
phone-mockup device+pic
laptop-mockup laptop+pic
heic-to-jpg device+J
heic-to-png device+P
^jpg-to-png image+P
^png-to-jpg png+J
^jpg-to-webp image+W
^png-to-webp png+W
^webp-to-jpg webp+J
^webp-to-png webp+P
^avif-to-jpg avif+J
^avif-to-png avif+P
^bmp-to-png bmp+P
^gif-to-png gif+P
^ico-to-png appicon+P
^svg-to-png vector+P
tiff image+T
to-avif image+A
raw-photo camera+R
trace vector+pic
^image-converter image+to
gif-frame gif+out
gif gif
letter-emoji appicon+heart
favicon window+star
image-to-ico appicon+pic
app-icon appicon
white-background eraser+minus
solid-background eraser
green-screen user+x
signature signature+out
meme meme
caption chat+pic
add-text image+text
ascii terminal+pic
sprite-sheet squared+pic
placeholder frame+x
base64 code+pic
images-to-pdf image+page
pdf-to-images pdf+pic
extract-pdf pdf+out
background-generator waves
mesh-gradient blob+dots
css-pattern checker+angle
^pattern checker
noise-texture noise+pic
webcam camera
passport portrait
tile-maker checker+pic
mosaic mosaic+pic
document-scanner camera+page
perspective pano+size
takeout calendar+pic
motion-photo image+play
similar-photo twin+find`,
  PDF: `
pdf-editor pdf+pen
pdf-studio pages+spark
latex fx
front-and-back pages+shuffle
mail-merge pdf+user
^merge merge
letterhead mail+plus
insert-pages pages+plus
unlock unlock
protect pdf+lock
change-pdf-password pdf+key
restrict shield+x
pdf-viewer book
presentation slides+play
compress pdf+squeeze
size-analyzer pie
bookmarks-or-size bookmark+cut
^split pdf+cut
odd-or-even pages+split
^extract-pages pages+out
by-range pages+minus
delete-pages pages+x
reorder pages+sort
rotate pdf+turn
duplicate-pages twin
reverse-pages pages+back
page-organizer collage+sort
highlights-export pen+out
remove-pdf-annot pen+x
annotator chat+pen
sign-pdf signature
to-text pdf+text
remove-pdf-metadata pdf+hide
pdf-metadata pdf+lines
remove-pdf-watermark stamp+x
watermark stamp
page-numbers pages+count
bates hash+page
screenshot crop+page
compare twin+find
redact eyeoff
header-and-footer poster
add-date calendar+page
flatten checklist+minus
form-filler checklist+pen
form-builder checklist+plus
structure-inspector tree+find
page-counter counter
page-size ruler
version-checker pdf+check
font-inspector fontfile+find
attachment archive+out
color-space palette+find
text-to-pdf text+page
^markdown-to markdown+page
^word-to file+page
^powerpoint-to slides+page
^excel-to data+page
^html-to htmlpage+page
word-counter pdf+count
to-html pdf+angle
to-webp pdf+W
to-jpg pdf+J
to-png pdf+P
to-word file+W
to-excel pdf+grid
to-powerpoint pdf+play
to-markdown pdf+M
n-up quadrants+page
booklet book+turn
crop-pdf crop
resize-pdf pdf+size
margins frame
contact-sheet collage
grayscale contrast
repair wrench
bookmarks-editor bookmark
search-across pdf+find
dark-mode moon
link-extractor link+out
table-to-csv data+out
epub-reader book+see
epub-to-pdf book+page
mobi book+to`,
  Data: `
csv-studio data+pen
json-formatter braces+lines
json-studio braces+pen
json-viewer tree
json-validator braces+check
schema-generator braces+spark
json-diff braces+shuffle
json-minifier braces+squeeze
sort-keys braces+sort
unflatten tree+plus
flatten tree+minus
unescape code+back
json-escape code+plus
jsonpath route
typescript braces+T
json-to-sql braces+Z
json-to-csv braces+grid
csv-to-json data+braces
yaml-json tree+to
excel-json data+J
mock-data dice+grid
mock-csv dice+lines
csv-analyzer data+find
csv-cleaner broom
csv-charts data+chart
chart-maker chart
duplicate-row twin+find
missing-value gap
column-splitter columns+split
column-merger columns+join
column-editor columns+pen
sort-and-filter funnel
tsv-to-csv data+C
csv-to-tsv data+T
delimiter data+shuffle
csv-validator data+check
csv-formatter data+lines
^statistics sigma
standard-dev bellcurve
percentile bellcurve+percent
csv-to-sql data+Z
excel-viewer data+see
excel-to-csv data+to
csv-to-excel data+X
merge-csv data+join
split-csv data+cut
vlookup data+link
pivot pivot
anonymizer mask
query-csv database+find
sqlite database+see
parquet columns+see
xml-to-csv code+grid
vcard idcard+grid
ics calendar+grid
sample-and rows+shuffle
fuzzy twin+spark
frequency chart+count`,
  Design: `
color-picker palette+plus
eyedropper droplet+pic
gradient-gen blend+to
contrast contrast+check
palette swatches
text-shadow type+frame
shadow shadow
border-radius corner
type-scale typescale
font-pairing type+plus
font-preview type+see
font-converter fontfile+to
glyph fontfile+see
svg-viewer vector+see
svg-optimizer vector+squeeze
svg-inspector vector+find
svg-path vector+pen
svg-wave waves
spacing ruler
glass layers+drop
neumorph button+sun
brutal button+bolt
css-button button+plus
blob blob
noise noise
responsive-font type+size
aspect frame+size
dpi printer+find
color-mixer blend+drop
tint contrast+plus
harmony wheel
tailwind swatches+count
icon-library grid+find
logo star4
business-card idcard
letterhead mail+page
certificate certificate
invitation mail+heart
flyer poster
id-card portrait+lines
spinner spinner
psd layers+see`,
  Developer: `
regex-tester regex+check
regex-patterns regex+star
regex-escape regex+plus
regex-splitter regex+cut
regex-match regex+out
regex regex
diff-checker sidebyside+check
jwt-decoder key+see
jwt-gen key+pen
base64-enc code+lock
base64-dec code+unlock
base32 code+shuffle
url-encoder link+lock
url-decoder link+unlock
html-encoder htmlpage+lock
html-decoder htmlpage+unlock
hash-generator hash
checksum file+hash
uuid idcard+hash
nano-id dice+hash
ulid clock+hash
snowflake snow+hash
^timestamp clock+to
unix-timestamp clock+count
sql-formatter database+lines
sql-minifier database+squeeze
sql-insert database+plus
sql-in database+braces
er-diagram database+link
yaml-form tree+lines
xml-formatter code+lines
xml-validator code+check
cron clock+star
http-status server+count
http-headers server+lines
http-client server+to
websocket server+bolt
mime file+find
user-agent user+find
browser-info window+find
keyboard keyboard
hex-encoder hash+lock
hex-decoder hash+unlock
hex-viewer hash+see
text-binary text+count
text-ascii text+A
text-octal text+hash
ascii-table squared+A
unicode-escape type+plus
text-unicode type+hash
unicode-char type+find
rot13 rotate+A
morse morse
^url-parser link+cut
utm-cleaner link+hide
utm-link link+chart
query-string-b link+plus
query-string-p link+lines
curl-conv terminal+to
curl-gen terminal+plus
fetch-code globe+out
axios globe+X
httpie terminal+globe
git-command branch+lines
git-branch branch+plus
gitignore file+hide
commit branch+check
github branch+link
semver-calc tag+plus
semver-parser tag+lines
mock-json dice+braces
html-formatter htmlpage+lines
html-minifier htmlpage+squeeze
css-formatter sliders+lines
css-minifier sliders+squeeze
html-css-js window+pen
css-playground sliders+pen
javascript-play terminal+play
subnet-cidr network
subnet-split network+cut
ip-range network+lines
ipv6 network+count
ip-address network+to
chmod lock+pen
code-to-image code+pic
camelcase case+M
pascalcase case+P
snake case+minus
kebab case+dots
constant case+C
dot-case case+x
path-case case+cut
lowercase case+out
uppercase case+up
title-case case+T
sentence-case case+S
slug link+A
whitespace text+see
clamp type+size
px-rem ruler+to
viewport monitor+size
8px squared
golden shapes
number-base counter+to
random-string dice+A
secret-key key+dots
2fa device+clock
key-pair key+plus
ssh-key terminal+key
rsa-key key+R
open-graph window+pic
json-xml braces+angle
toml braces+T
ndjson braces+lines
go-struct braces+G
pydantic braces+P
rust braces+R
kotlin braces+K
java-pojo braces+J
c-class braces+C
swift braces+S
zod braces+Z
schema-valid braces+check
openapi server+see
graphql atom
markdown-table markdown+grid
mermaid flow+pen
javascript-min terminal+squeeze
beautifier terminal+spark
typescript-to code+J
string-literal quote+plus
line-endings text+back
text-encoding translate
punycode globe+A
iban bank+check
luhn card+check
isbn isbn
phone phone
dns globe+find
env-valid sliders+check
docker containers
meta-tag tag+angle
robots terminal+hide
sitemap network+globe
schema-org tree+globe
manifest appicon+lines
css-grid quadrants
flexbox columns+size
keyframe play+wave
bezier curve
svg-to-jsx vector+angle`,
  "Text & writing": `
markdown-editor markdown+pen
markdown-preview markdown+see
markdown-to-html markdown+angle
html-to-markdown htmlpage+M
toc markdown+lines
markdown-link markdown+link
markdown-formatter markdown+spark
markdown-diff markdown+shuffle
text-cleaner broom
word-counter text+count
character-counter type+count
sentence-counter chat+count
paragraph paragraph
line-counter rows+count
syllable speech+count
text-analyzer text+chart
reading-time book+clock
readability book+chart
duplicate-lines rows+x
duplicate-word twin+text
repeated-phrase twin+find
sort-lines sort
reverse-lines rows+back
empty-lines rows+minus
shuffle-lines rows+shuffle
line-numbers rows+hash
urls link+out
emails mail+out
hashtags hash+out
mentions at
phone-numbers phone+out
extract-numbers counter+out
case-converter case
lorem text+spark
text-diff sidebyside+text
find-and-replace search+to
trim text+cut
extra-spaces text+squeeze
strip-html htmlpage+x
smart-quotes quote
fancy-text-to type+back
fancy type+spark
^bold type+B
italic type+I
cursive signature
strike type+minus
upside type+turn
small-caps case+squeeze
bubble type+round
redactor text+hide
encrypt text+lock
decrypt text+unlock
passive pen+find
frequency chart+text
density text+percent
rhyme speech+note
anagram dice+text
speech volume+text
spell pen+check
summar text+star
keyword-ext tag+out
letter-temp file+pen
cover-letter user+page
email-sig mail+pen
invisible eyeoff
devanagari translate
braille braille
nato radio
kaomoji smile+star
emoji smile
mail-merge mail+user
teleprompter monitor+text`,
  Files: `
file-inspector inspect
encrypted-zip zip+lock
zip-extractor zip+out
zip-creator zip+plus
rar archive+R
7z archive+7
tar-gz-ex box+out
tar-gz-cr box+plus
archive-browser archive+see
type-detector file+find
size-analyzer file+chart
rename pen+lines
duplicate twin+find
file-compare sidebyside+find
folder-compare folder+shuffle
folder-overview folder+chart
encrypt file+lock
decrypt file+unlock
joiner file+cut
wi-fi wifi+phone
disk-space drive+chart
large-file drive+find
empty-folder folder+x
organizer-by-date calendar+pic
organizer folder+sort
docx file+see
pptx slides+see
metadata file+hide
email mail+see
comic comic`,
  Utilities: `
wi-fi-qr qr+wave
contact-qr qr+user
scanner qr+find
qr qr
ean-13 barcode+count
upc barcode+A
barcode barcode
unit-converter ruler+to
length ruler
^weight-conv scale
temperature thermo
speed gauge
^area squared+size
^volume glass
bytes drive+count
percentage-change percent+to
percentage percent
^duration hourglass+plus
ratio divide+dots
proportion equals+x
time-calc clock+plus
date-diff calendar+to
time-zone globe+clock
resolution monitor+size
scientific-calculator-pro calc+star
scientific calc+text
weighted scale+plus
average equals
prime hash+star
gcd divide
factorial counter+warn
exponent up+x
logarithm graph+minus
modulo percent+dots
quadratic graph
fraction fraction
world-clock globe+pin
week-number calendar+hash
iso-8601 calendar+lines
relative history
countdown-timer hourglass
countdown calendar+back
duration hourglass+plus
working-days briefcase+cal
add-subtract calendar+plus
random-number dice+count
random-color palette+shuffle
random-name user+shuffle
picker target
dice dice
roman counter+X
number-to-words counter+text
amount-in signature+coin
stopwatch timer
pomodoro timer+heart
^age user+cal
fuel fuel
electricity plug+coin
tone wave
noise noise+sound
metronome metronome
pressure gauge2
energy flame
power bolt
force dumbbell
density flask
data-rate wifi+fast
shoe shirt
ring ring
paper-size file+size
lakh money+count
gold gem
hijri moon+cal`,
  Finance: `
compound plant+plus
cagr trend+percent
amortization bank+lines
car-loan car+coin
prepayment bank+minus
loan-comparison bank+shuffle
loan bank
emi bank+cal
discount tag+percent
tip- receipt+heart
simple-interest plant+percent
step-up stairs+coin
sip plant
swp plant+out
lumpsum plant+coin
inflation cart+up
savings-goal jar+star
rule-of-72 clock+percent
unit-price tag+find
stamp-duty house+percent
federal taxform+S
india taxform+I
vat receipt+percent
split-bill receipt+cut
mortgage house+cal
affordability house+find
rent-vs-buy house+shuffle
hra house+minus
hourly clock+coin
roi target+percent
freelance laptop+coin
401 umbrella+K
uk-take wallet+K
50-30 pie
monthly-budget wallet+cal
debt card+minus
credit-card card+clock
fire flame+coin
retirement umbrella
net-worth gem
emergency shield+coin
currency coins+globe
fixed bank+lock
recurring jar+cal
ppf jar+P
epf briefcase+coin
nps umbrella+N
xirr trend+cal
stock chartline
gratuity award+coin
ctc wallet+minus
npv trend+find
subscription card+cal
settle-up users+coin
salary-slip file+coin`,
  Business: `
timesheet clock+page
proforma receipt+clock
gst-tax receipt+percent
invoice receipt
rent-receipt house+page
^receipt receipt+check
quote-est receipt+pen
simple-bill receipt+plus
expense wallet+lines
packing-slip box+lines
profit pie+percent
markup tag+up
break-even scale
revenue trend
commission user+percent
roas megaphone+coin
conversion funnel
ctr cursor+percent
cpm megaphone+see
cpc cursor+coin
purchase cart
credit-note receipt+back
envelope mail
certificate certificate
offer file+pen
challan truck
business-name briefcase+spark
runway rocket
saas chartline+back
eoq box+back
pandl file+chart
cash-flow waves+coin
coupon tag+cut
shift users+cal
label-sheet collage+text
price-tag tag
ledger book+coin
inventory box`,
  Social: `
social-image-maker image+pen
social-image-res image+size
instagram-post camera
instagram-story device+pic
x-twitter-post chat+pic
x-twitter-head pano
linkedin-post briefcase+pic
linkedin-banner pano+user
youtube-thumb media+pic
youtube-banner pano+play
profile portrait+round
character chat+count
caption chat+text
line-break text+back
hashtag hash
thread chat+cut
chapters media+lines
embed media+angle
click-to chat+link
whatsapp-text chat+B
bio link+user
calendar calendar+star
engagement heart+percent
stats chat+chart`,
  Security: `
url-cleaner link+hide
password-gen lock+spark
passphrase chat+key
exif-viewer image+see
exif-remover image+hide
token key+find
random-hex dice+hash
base64-key dice+key
pin-gen squared+lock
strength lock+chart
breach lock+warn
vault archive+lock
hash-ident hash+find
bcrypt hash+lock
hmac hash+key
pgp-enc mail+lock
pgp-key key+P
stegan image+lock
phishing hook
email-header mail+find
certificate certificate+lock`,
  Media: `
^audio-trimmer wave+cut
^trim-video film+cut
audio-insp wave+find
waveform wave
video-metadata film+lines
frame-extr film+out
thumbnails collage+play
images-to-gif gif+pic
gif-to-mp4 gif+play
gif-comp gif+squeeze
to-gif film+G
spectrogram spectrum
extract-audio film+wave
audio-volume volume
fade volume+minus
crop-video film+crop
to-target film+K
compress-video film+squeeze
resize-video film+size
remove-audio film+mute
screen-rec monitor+play
webcam-rec camera+play
voice-rec mic
change-audio-speed music+fast
tempo metronome
pitch music+up
reverse-audio music+back
normalize wave+check
silence wave+minus
stereo headphones+split
to-wav music+W
audio-joiner wave+join
audio-split wave+split
sweep wave+up
binaural headphones
dtmf phone+note
rotate-flip film+turn
video-speed film+fast
video-conv film+to
audio-conv music+to
to-mp3 film+note
merge-videos film+join
split-video film+split
music-to film+plus
burn-sub cc+plus
subtitle-editor cc+pen
srt-vtt cc+to
time-shift cc+clock
add-text film+text
thumbnail-maker media+pic
watermark film+stamp
slideshow image+play
equalizer eq
noise wave+spark
vocal mic+x
ringtone bell+note
bpm heart+note
tuner tuner
sound-level gauge2+sound
mic-speaker mic+check
vertical tallvideo
reverse-video film+back
color-and film+sun
id3 id3
visualizer spectrum+play`,
  Health: `
bmi scale+user
calorie-calc flame
burned flame+bolt
pace shoe+clock
water glass
sleep bed
macro pie
body-fat body+percent
ideal-weight scale+check
heart-rate pulse
one-rep dumbbell
steps steps
pregnancy baby
ovulation calendar+heart
period calendar+drop
caffeine cup+clock
fasting hourglass
workout dumbbell+lines
breathing wind
eye-rest eye+clock
reaction bolt
pressure-log heart+chart
sugar droplet+chart
weight-log scale+chart
medicine pill`,
  Student: `
cgpa-to cap+percent
cgpa cap+chart
^gpa cap
final-grade target
weighted-grade scale+star
attendance users+check
exam-count hourglass
timetable calendar
flashcards flashcards
quiz quiz
apa quote+A
mla quote+M
chicago quote+C
harvard quote+H
ieee quote+I
bibtex braces+page
periodic element
molar-mass scale
balancer flask+shuffle
molarity flask+drop
^ph- flask+chart
gas-law wind
kinematics ramp
ohm resistor
unit-circle circle
times-tables squared+x
worksheet file+plus
typing keyboard+clock
graph-lined squared
handwriting pen+text`,
  Math: `
graphing graph
linear-equation equals+x
system braces+x
polynomial graph+x
matrix matrix
vector vector2
derivative curve
integral integral
complex vector2+I
big-number counter+plus
significant counter+find
scientific-not counter+up
decimal-to fraction
percent-error percent+warn
probability dice
permutation blend+count
binomial chart
normal bellcurve
confidence bellcurve+see
sample-size users+find
t-test bellcurve+T
chi-square squared+check
regression scatter
triangle triangle
circle circle
2d shapes
3d box
slope line
prime tree+hash
long-division divide`,
  Productivity: `
printable calendar+page
sticky sticky
notes note
to-do checklist
kanban kanban
habit loopcheck
daily sun+lines
time-block columns+clock
meeting-cost users+coin
meeting-time users+clock
decision scale+grid
pros sidebyside+plus
eisenhower quadrants
goal flag
mind-map mindmap
flowchart flow
whiteboard whiteboard
clipboard clipboard
sticky sticky
snippet quote+star
bookmark bookmark
journal book+pen
ics calendar+plus
gantt gantt
checklist clipboard+check
interval timer+bolt
team users+shuffle`,
  "Home & DIY": `
^paint roller
^tile squared
flooring floorplan+lines
wallpaper roller+heart
concrete box
brick brick
gravel dots
stair stairs
fence fence
ac-size snow
solar solar
wire bolt+link
led bulb
color-code resistor+find
battery battery
inverter plug+clock
water-tank tank
room floorplan
land map`,
  Kitchen: `
scaler pot+size
cooking-unit glass+to
oven thermo+to
baking-pan pan
meat meat
coffee cup
pizza pizza
nutrition file+heart
recipe-card note+heart
meal basket
party users+star
substitution convert+heart`,
  Travel: `
trip-cost suitcase+coin
fuel-eco fuel
between pin+to
coordinate-conv globe+pin
packing suitcase
travel-budget wallet+pin
tire tire
ev plug+bolt
speed gauge
schengen passport+count
sunrise sunrise
moon moon
gpx route`,
  Device: `
dead-pixel screen
click cursor+fast
battery battery
refresh monitor+fast`,
};

const rules = new Map<Category, [RegExp, string][]>();
/** The drawing for a tool: its subject and, where that alone could be another tool's, its action. */
export function drawingOf(t: { id: string; category: Category }): string | null {
  let list = rules.get(t.category);
  if (!list) {
    list = TOOLS[t.category]
      .trim()
      .split("\n")
      .map((l) => {
        const [re, d] = l.split(" ") as [string, string];
        return [new RegExp(re), d];
      });
    rules.set(t.category, list);
  }
  return list.find(([re]) => re.test(t.id))?.[1] ?? null;
}
