import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { randomIndex } from "../_lib/random";

type Opt = { region: string; gender: string; n: number; last: boolean };

const sp = (s: string) => s.split(" ");
// [female, male, surnames]: common given names and family names, for placeholders, test data and characters.
const NAMES: Record<string, [string, string[], string[], string[]]> = {
  in: [
    "Indian",
    sp(
      "Aadhya Ananya Anika Avni Diya Gauri Ira Isha Kavya Kiara Meera Myra Navya Neha Pari Pooja Priya Riya Saanvi Sara Shreya Siya Sneha Tara Trisha Vanya Zara Lakshmi Divya Nandini",
    ),
    sp(
      "Aarav Aditya Arjun Aryan Ayaan Dev Dhruv Ishaan Kabir Karan Krishna Manav Neil Om Pranav Rahul Reyansh Rohan Sai Shaurya Siddharth Vihaan Vivaan Yash Rudra Arnav Kunal Nikhil Varun Harsh",
    ),
    sp(
      "Sharma Verma Patel Shah Gupta Singh Kumar Reddy Rao Nair Iyer Menon Das Bose Banerjee Mukherjee Chatterjee Joshi Kulkarni Desai Mehta Agarwal Kapoor Malhotra Chopra Pillai Naidu Yadav Mishra Pandey",
    ),
  ],
  en: [
    "English",
    sp(
      "Olivia Emma Amelia Ava Sophia Isla Grace Lily Freya Ella Mia Chloe Ruby Evie Harper Charlotte Alice Hannah Lucy Emily Jessica Sarah Holly Megan Zoe Abigail Rose Florence Phoebe Willow",
    ),
    sp(
      "Oliver George Noah Arthur Harry Leo Jack Charlie Oscar Jacob Henry Thomas William James Ethan Samuel Daniel Joseph Lucas Alexander Max Isaac Theo Archie Freddie Liam Mason Logan Owen Ryan",
    ),
    sp(
      "Smith Jones Taylor Brown Williams Wilson Johnson Davies Robinson Wright Thompson Evans Walker White Roberts Green Hall Wood Jackson Clarke Miller Moore Anderson Martin Harris Clark Lewis Turner Hill Baker",
    ),
  ],
  es: [
    "Spanish",
    sp(
      "Lucía Sofía Martina María Julia Paula Valeria Emma Daniela Carla Alba Noa Olivia Sara Carmen Ana Elena Isabel Laura Marta Camila Valentina Ximena Renata Mariana Gabriela Andrea Natalia Victoria Regina",
    ),
    sp(
      "Hugo Martín Lucas Mateo Leo Daniel Alejandro Pablo Manuel Álvaro Adrián David Mario Diego Javier Santiago Sebastián Matías Nicolás Samuel Gabriel Carlos José Miguel Andrés Tomás Emiliano Joaquín Rafael Iker",
    ),
    sp(
      "García Rodríguez González Fernández López Martínez Sánchez Pérez Gómez Martín Jiménez Ruiz Hernández Díaz Moreno Muñoz Álvarez Romero Alonso Gutiérrez Navarro Torres Domínguez Vázquez Ramos Gil Ramírez Serrano Blanco Molina",
    ),
  ],
  ar: [
    "Arabic",
    sp(
      "Fatima Aisha Maryam Zainab Noor Layla Hana Sara Amira Yasmin Salma Rania Dina Huda Leen Jana Lina Malak Reem Farah Nadia Samira Hiba Rana Aya Dalia Mona Najla Ghada Safa",
    ),
    sp(
      "Mohammed Ahmed Ali Omar Yusuf Ibrahim Hassan Hussein Khalid Hamza Bilal Tariq Karim Samir Faisal Zaid Adam Mustafa Nasser Rami Saeed Majid Walid Amir Imran Hadi Jamal Fadi Sami Anas",
    ),
    sp(
      "Al-Farsi Haddad Khalil Mansour Nasser Saleh Hamdan Rahman Aziz Qureshi Hakim Jaber Karam Darwish Bakr Habib Najjar Sabbagh Salem Yousef Abboud Farah Hassan Ibrahim Issa Kassab Masri Shami Tahan Zayed",
    ),
  ],
};

// Draws are uniform and independent (secure random). 4 regions × about 30 names each.
const def: ToolDef<null, string, Opt> = {
  id: "random-name-generator",
  name: "Random Name Generator",
  category: "Utilities",
  template: "generator",
  keywords: [
    "random name generator",
    "fake name",
    "baby name ideas",
    "character name",
    "placeholder names",
    "test data names",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Random first and last names, Indian, English, Spanish or Arabic, for test data, placeholders, games and stories. Tap Again for more.",
  options: {
    defaults: { region: "in", gender: "any", n: 10, last: true },
    fields: [
      { key: "region", label: "Names", type: "segmented", choices: Object.entries(NAMES).map(([k, v]) => [k, v[0]]) },
      {
        key: "gender",
        label: "First names",
        type: "segmented",
        choices: [
          ["any", "Any"],
          ["f", "Female"],
          ["m", "Male"],
        ],
      },
      { key: "n", label: "How many", type: "number", min: 1, max: 500, step: 1 },
      { key: "last", label: "With last names", type: "toggle" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(NAMES, o.region)) throw new ToolError("Pick a set of names.");
    const [, f, m, last] = NAMES[o.region]!;
    const first = o.gender === "f" ? f : o.gender === "m" ? m : [...f, ...m];
    const at = <T>(a: T[]) => a[randomIndex(a.length)]!;
    return Array.from({ length: num(o.n, "How many", 1, 500) }, () =>
      o.last === true ? `${at(first)} ${at(last)}` : at(first),
    ).join("\n");
  },
  examples: [
    {
      name: "ten Indian names",
      input: null,
      expect: (s) => s.split("\n").length === 10 && s.split("\n").every((l) => l.split(" ").length === 2),
    },
    {
      name: "female Spanish first names",
      input: null,
      opts: { region: "es", gender: "f", last: false, n: 20 },
      expect: (s) => s.split("\n").every((x) => NAMES.es![1].includes(x)),
    },
    { name: "edge: one name", input: null, opts: { n: 1 }, expect: (s) => !s.includes("\n") },
    { name: "invalid: unknown set", input: null, opts: { region: "xx" }, error: "Pick a set" },
  ],
};
export default def;
