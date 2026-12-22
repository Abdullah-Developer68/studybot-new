// Sample content for the landing page's demos

export const navLinks = [
  { href: "#ask", label: "Ask" },
  { href: "#test", label: "Test" },
  { href: "#write", label: "Write" },
  { href: "#models", label: "Models" },
  { href: "#pricing", label: "Pricing" },
  { href: "#questions", label: "Questions" },
];

export const demoQuestions = [
  {
    text: "During which stage do homologous chromosomes separate?",
    options: [
      "Anaphase of mitosis",
      "Anaphase I",
      "Anaphase II",
      "Telophase I",
    ],
    correct: 1,
    why: "Homologues split in anaphase I. Sister chromatids wait until anaphase II.",
  },
  {
    text: "What does one diploid cell become after meiosis?",
    options: [
      "Two diploid cells",
      "Two haploid cells",
      "Four haploid cells",
      "Four diploid cells",
    ],
    correct: 2,
    why: "Two divisions follow each other, so one diploid cell ends as four haploid ones.",
  },
  {
    text: "When does crossing over happen?",
    options: [
      "Prophase I",
      "Prophase of mitosis",
      "Metaphase II",
      "Interphase",
    ],
    correct: 0,
    why: "Homologous chromosomes pair up in prophase I, which lets them swap segments.",
  },
];

// How each citation style sets the top of an essay
export const essayTemplates = [
  {
    name: "APA 7th",
    lines: ["Sara Malik", "BIO 210: Bioethics", "14 November 2026"],
    top: "text-center",
    title: "text-center font-bold",
    linesFirst: false,
  },
  {
    name: "MLA 9th",
    lines: ["Sara Malik", "Dr Rahman", "BIO 210", "14 November 2026"],
    top: "text-left",
    title: "text-center",
    linesFirst: true,
  },
  {
    name: "Harvard",
    lines: ["Sara Malik · BIO 210 · November 2026"],
    top: "text-left",
    title: "text-left font-bold",
    linesFirst: false,
  },
  {
    name: "Chicago",
    lines: ["Sara Malik", "Bioethics", "November 14, 2026"],
    top: "text-center",
    title: "text-center uppercase tracking-wide",
    linesFirst: false,
  },
];

export const faqs = [
  {
    q: "Is StudyBot allowed at my university?",
    a: "Rules differ between universities, and often between modules. Many allow AI for studying and drafting but limit what you can hand in, so check your module's policy first.",
  },
  {
    q: "What can I upload?",
    a: "PDF, Word, PowerPoint and Excel files, plain text and images. Some models can also read audio and video, so a recorded lecture works too.",
  },
  {
    q: "How exact is the AI score?",
    a: "It is an estimate. Detectors disagree with each other and can be wrong, so use it to find stiff sentences, not as proof of who wrote them.",
  },
  {
    q: "What does one credit buy?",
    a: "One message with a £ model. A ££ model uses two credits a message, and so does an AI scan.",
  },
  {
    q: "Do I need a university email?",
    a: "No. Any email address works, and the free plan needs no card.",
  },
];
