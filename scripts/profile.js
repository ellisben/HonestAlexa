// ////////// PROFILE (How data can be interpreted) //////////
// Each category keywords are listened for, and each data buyer can infer different things. 
// Some categories are sensitive, for example politics and health etc. 

const CATS = {
  health: {
    sens: true,
    words:
      "sick ill doctor pain headache tired medicine hospital cold ache asthma diabetes pregnant",
    ads: "Health supplements and symptom-checker ads",
    insurer: "Health risk flagged",
    employer: "Sick-day pattern logged",
  },
  mental: {
    sens: true,
    words:
      "sad anxious stressed depressed lonely worried therapy panic overwhelmed",
    ads: "Wellness app and quick-fix ads while you're low",
    insurer: "Mental health risk flagged",
    employer: "Wellbeing score lowered",
  },
  religion: {
    sens: true,
    words: "church pray prayer mosque temple bible quran ramadan god",
    ads: "Faith and festival-season offers",
    employer: "Religious belief logged (discrimination risk)",
  },
  politics: {
    sens: true,
    words:
      "vote election labour conservative tory protest government union strike",
    ads: "Political ads tuned to your views",
    employer: "Political views logged (discrimination risk)",
  },
  money: {
    words: "money rent bill loan debt bank salary afford broke",
    ads: "Fast loan, approved in minutes",
    insurer: "Payment risk flagged",
    employer: "Financial stress flagged",
  },
  job: {
    words: "interview job resign quit cv",
    ads: "Career coaching and CV-service ads",
    employer: "Flight risk flagged",
  },
  family: {
    words: "kid child daughter son baby nursery school",
    ads: "Family and toy ads",
    employer: "Caring responsibilities logged (discrimination risk)",
  },
  food: {
    words:
      "hungry pizza burger chocolate rice cake coffee takeaway dinner lunch snack vegan diet",
    ads: "Food delivery and snack offers",
    insurer: "Eating habits logged",
  },
  clothing: {
    words: "shoe trainer jacket jeans dress hoodie shirt coat outfit",
    ads: "Clothing ads matched to your style",
  },
  tech: {
    words: "phone laptop iphone android headphone charger gaming console",
    ads: "Device upgrade offers",
  },
  travel: {
    words: "holiday flight hotel airport passport trip abroad",
    ads: "Travel deals timed to your trip",
    burglar: "Away soon: empty house",
  },
  fitness: {
    words: "gym run workout protein weight",
    ads: "Supplement and gym ads",
    insurer: "Activity level logged",
  },
  shopping: {
    words: "buy order price amazon sale shop deal discount",
    ads: "Raise the price, you sound ready to buy",
  },
};
Object.values(CATS).forEach((c) => (c.words = c.words.split(" ")));

let buyer = "ads"; // which buyer's view is showing

// Buyer buttons
document.querySelectorAll("#buyers button").forEach((b) => {
  b.onclick = () => {
    buyer = b.dataset.b;
    document
      .querySelectorAll("#buyers button")
      .forEach((x) => x.setAttribute("aria-pressed", x === b));
    draw();
  };
});

// Counts keyword matches per category, remembering the words and whether any were said after midnight
function countHits(T) {
  const hits = {};
  T.forEach((t) => {
    const late = new Date(t.t * 1000).getHours() < 5;
    for (const w of t.text.toLowerCase().match(/[a-z']+/g) || [])
      for (const [k, c] of Object.entries(CATS))
        if (c.words.includes(w) || c.words.includes(w.replace(/s$/, ""))) {
          hits[k] = hits[k] || { words: new Set(), late: false };
          hits[k].words.add(w);
          if (late) hits[k].late = true;
        }
  });
  return hits;
}

// Works out what the current buyer could infer from the speech and light logs
function profile(T, S) {
  const hits = countHits(T),
    lines = [],
    add = (text, why, sens) => lines.push({ text, why, sens });

  // One line for every matched category this buyer cares about
  for (const [k, c] of Object.entries(CATS))
    if (hits[k] && c[buyer])
      add(
        c[buyer],
        `said "${[...hits[k].words].join(", ")}"${hits[k].late ? " after midnight" : ""}`,
        c.sens,
      );

  // Extra lines from the light sensor and speech timing
  const { thr, ok } = lightStats(S),
    changes = ok
      ? S.filter((s, i) => i && s.light >= thr !== S[i - 1].light >= thr)
      : [],
    lastOut = changes.filter((s) => s.light < thr).at(-1), // lights went out
    lastOn = changes.filter((s) => s.light >= thr).at(-1), // lights came on
    lateLight =
      ok &&
      S.some((s) => s.light >= thr && new Date(s.t * 1000).getHours() < 5),
    lastT = T.length ? T.at(-1).t : 0,
    mins = Math.round((Date.now() / 1000 - lastT) / 60),
    byHour = Array(24).fill(0);
  T.forEach((t) => byHour[new Date(t.t * 1000).getHours()]++);
  const busyHour = byHour.indexOf(Math.max(...byHour));

  if (buyer === "ads" && T.length)
    add(`Best time to show an ad: ${busyHour}:00`, "your most talkative hour");
  if (buyer === "insurer") {
    if (lastOut)
      add(
        `Sleep: lights out ${hm(lastOut.t)}${lastOn ? ", on " + hm(lastOn.t) : ""}`,
        "light sensor",
      );
    if (lateLight)
      add(
        "Irregular sleep: raise health risk score",
        "lights on after midnight",
      );
  }
  if (buyer === "employer" && lateLight)
    add("Late-night activity: productivity risk", "lights on after midnight");
  if (buyer === "burglar") {
    if (lastT)
      add(
        `Someone home: ${mins < 5 ? "yes" : "unclear"}`,
        `last voice ${mins} min ago`,
      );
    if (ok)
      add(`Lights are ${S.at(-1).light >= thr ? "on" : "off"}`, "light sensor");
    if (T.length)
      add(
        `Usually active around ${busyHour}:00`,
        "the house is quiet outside it",
      );
  }

  // Show the profile lines on the page
  const target = $("inf");
  target.replaceChildren();
  if (!lines.length) {
    const empty = cloneTemplate("empty-list-template");
    empty.textContent = "NOT ENOUGH DATA YET, TALK NEAR THE MIC";
    target.append(empty);
  } else {
    lines.forEach((line) => {
      const entry = cloneTemplate("profile-entry-template");
      const text = entry.querySelector(".profile-text");
      text.textContent = line.text;
      if (line.sens) text.append(cloneTemplate("profile-flag-template"));
      entry.querySelector(".why").textContent = line.why;
      target.append(entry);
    });
  }

  // Show a summary of the profile
  const found = Object.keys(hits),
    sensitive = found.filter((k) => CATS[k].sens).length;
  $("note").textContent =
    `Possible assumptions based on your data. ${found.length} categories inferred, ${sensitive} of them sensitive.`;
}
