// Misst, wie komplex ein Projekt ist. Reine Funktionen ohne Zugriff auf Git oder Dateien.
//
// Codezeilen sagen wenig aus. Gezählt werden deshalb Entscheidungen: jede Stelle,
// an der der Code verzweigt (if, Schleife, case, catch, &&, ||, ??, ?:).

const LANGUAGES = {
  js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript",
  ts: "TypeScript", tsx: "TypeScript",
  html: "HTML", css: "CSS", scss: "CSS",
  py: "Python", java: "Java", kt: "Kotlin", cs: "C#", go: "Go", rs: "Rust",
  c: "C", h: "C", cpp: "C++", hpp: "C++", ino: "C++", pde: "Processing",
  pas: "Pascal", php: "PHP", sql: "SQL",
};

const WITHOUT_LOGIC = new Set(["CSS", "SQL"]);
const FOREIGN_CODE = /(^|\/)(node_modules|vendor|lib|libs|third_party|dist|build)\/|\.min\.(js|css)$/i;
const HIDDEN = /(^|\/)\.[^/]/;

// Obergrenzen der Skala: Wer sie erreicht, bekommt in diesem Teil die volle Punktzahl.
const SCALE = {
  decisions: { max: 3000, weight: 70 },
  files: { max: 150, weight: 20 },
  languages: { max: 6, weight: 10 },
};

export function languageOf(path) {
  return LANGUAGES[path.split(".").pop().toLowerCase()] ?? null;
}

export function isOwnCode(path, ignore = []) {
  if (!languageOf(path) || FOREIGN_CODE.test(path) || HIDDEN.test(path)) return false;
  return !ignore.some((entry) => path === entry || path.startsWith(entry.replace(/\/?$/, "/")));
}

/** Entfernt Kommentare und den Inhalt von Zeichenketten, damit nur Code gezählt wird. */
export function stripNonCode(source, { hashComments = false } = {}) {
  const pattern = hashComments
    ? /"""[\s\S]*?"""|'''[\s\S]*?'''|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g
    : /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;
  return source.replace(pattern, (match) => {
    if (match[0] !== "`") return " ";
    // In Template-Strings steckt mit ${…} echter Code.
    return (match.match(/\$\{[^}]*\}/g) ?? []).join(" ");
  });
}

export function countDecisions(source, language) {
  if (WITHOUT_LOGIC.has(language)) return 0;

  if (language === "HTML") {
    return [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
      .filter(([, attributes]) => !/type\s*=\s*["']?(application|importmap|text\/(?!javascript))/i.test(attributes))
      .reduce((sum, [, , code]) => sum + countDecisions(code, "JavaScript"), 0);
  }

  if (language === "Python") {
    const code = stripNonCode(source, { hashComments: true });
    return (code.match(/\b(if|elif|for|while|except|and|or|case)\b/g) ?? []).length;
  }

  const code = stripNonCode(source);
  const keywords = code.match(/\b(if|for|while|case|catch)\b/g) ?? [];
  const operators = code.match(/&&|\|\||\?\?/g) ?? [];
  // Fragezeichen des ternären Operators: nicht ?. und ??, nicht (?: im RegExp, nicht a?: in TypeScript
  const ternaries = code.match(/(?<![?(])\?(?![?.:)\],;=])/g) ?? [];
  return keywords.length + operators.length + ternaries.length;
}

function part(value, { max, weight }) {
  return weight * Math.min(1, Math.log1p(value) / Math.log1p(max));
}

/** 0 bis 100. Logarithmisch, damit ein großes Projekt die kleinen nicht auf null drückt. */
export function score({ decisions, files, languages }) {
  return Math.round(
    part(decisions, SCALE.decisions) + part(files, SCALE.files) + part(languages, SCALE.languages),
  );
}

/** @param files Liste aus { path, source }, bereits auf eigenen Code gefiltert */
export function analyze(files) {
  const profile = files
    .map(({ path, source }) => {
      const language = languageOf(path);
      return { path, language, decisions: countDecisions(source, language) };
    })
    .sort((a, b) => a.path.localeCompare(b.path, "en"));

  const decisions = profile.reduce((sum, file) => sum + file.decisions, 0);
  const languages = [...new Set(profile.map((file) => file.language))].sort();
  return {
    score: score({ decisions, files: profile.length, languages: languages.length }),
    decisions,
    files: profile.length,
    languages,
    profile,
  };
}
