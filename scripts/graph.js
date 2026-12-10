///////////// GRAPH SCRIPTS //////////
// Light graph, timeline and stats. 

// Draws the 24 hour timeline (Blue tick is activation, the black line is current time)
function day(acts, start) {
  const x = (t) => ((t - start) / 86400) * 1000,
    target = $("day"),
    tick = (px, y1, y2, className) => {
      target.append(
        makeSvgNode("svg-line-template", {
          x1: px,
          x2: px,
          y1,
          y2,
          class: className,
          "vector-effect": "non-scaling-stroke",
        }),
      );
    };
  target.replaceChildren();
  target.append(
    makeSvgNode("svg-line-template", {
      x1: 0,
      x2: 1000,
      y1: 20,
      y2: 20,
      class: "day-base",
      "vector-effect": "non-scaling-stroke",
    }),
  );
  for (let h = 0; h <= 24; h++)
    tick((h * 1000) / 24, h % 6 ? 17 : 13, h % 6 ? 23 : 27, "day-hour");
  acts.forEach((t) => tick(x(t.t), 5, 20, "day-activation"));
  tick(x(Date.now() / 1000), 2, 38, "day-now");
}

// Latest, lowest and highest light reading
function lightStats(S) {
  const vs = S.map((s) => s.light),
    min = Math.min(...vs),
    max = Math.max(...vs);
  return {
    cur: vs[vs.length - 1],
    min,
    max,
    thr: (min + max) / 2,
    ok: S.length > 1 && max - min >= 60,
  };
}

// Light meter strip and the light intensity graph
function light(S) {
  const el = $("chart");
  if (!S.length) {
    showChartWait(el);
    return;
  }
  const { cur, min, max, thr, ok } = lightStats(S);

  // Meter strip
  $("ltFill").style.height = (cur / 1023) * 100 + "%";
  $("ltMax").style.bottom = (max / 1023) * 100 + "%";
  $("ltMin").style.bottom = (min / 1023) * 100 + "%";
  $("ltGate").style.bottom = (thr / 1023) * 100 + "%";
  $("ltGate").style.display = ok ? "" : "none";
  $("ltVal").textContent = cur;

  // Graph
  if (S.length < 2) {
    showChartWait(el);
    return;
  }
  const t0 = S[0].t,
    t1 = S.at(-1).t,
    W = 900,
    H = 220,
    PX = 40,
    PT = 22,
    PB = 24,
    boxH = H - PT - PB + 12,
    x = (t) => PX + ((t - t0) / (t1 - t0 || 1)) * (W - PX - 10),
    y = (v) => H - PB - ((v - min) / (max - min || 1)) * (H - PT - PB);

  el.replaceChildren();

  ////////////////// IMPORTING SVG TEMPLATES FROM INDEX.HTML //////////////////

  if (ok) {
    // Shade the dark stretches and draw the dark/bright line
    for (let i = 0; i < S.length - 1; i++)
      if (S[i].light < thr)
        el.append(
          makeSvgNode("svg-rect-template", {
            x: x(S[i].t),
            y: PT - 6,
            width: x(S[i + 1].t) - x(S[i].t),
            height: boxH,
            class: "chart-shade",
          }),
        );
    el.append(
      makeSvgNode("svg-line-template", {
        x1: PX,
        x2: W - 10,
        y1: y(thr),
        y2: y(thr),
        class: "chart-threshold",
      }),
    );
  }
  el.append(
    makeSvgNode("svg-rect-template", {
      x: PX,
      y: PT - 6,
      width: W - PX - 10,
      height: boxH,
      class: "chart-outline",
    }),
  );
  el.append(
    makeSvgNode("svg-polyline-template", {
      class: "chart-series",
      points: S.map((p) => x(p.t) + "," + y(p.light)).join(" "),
    }),
  );
  el.append(
    makeSvgNode(
      "svg-text-template",
      {
        x: PX - 6,
        y: PT,
        "text-anchor": "end",
      },
      max,
    ),
  );
  el.append(
    makeSvgNode(
      "svg-text-template",
      {
        x: PX - 6,
        y: H - PB + 4,
        "text-anchor": "end",
      },
      min,
    ),
  );
  el.append(makeSvgNode("svg-text-template", { x: PX, y: H - 6 }, hm(t0)));
  el.append(
    makeSvgNode(
      "svg-text-template",
      {
        x: W - 10,
        y: H - 6,
        "text-anchor": "end",
      },
      hm(t1),
    ),
  );
}

// Draws a graph of the last 30 microphone levels
function showChartWait(target) {
  target.replaceChildren(
    makeSvgNode(
      "svg-text-template",
      {
        x: 450,
        y: 110,
        "text-anchor": "middle",
      },
      "WAITING FOR LIGHT DATA",
    ),
  );
}
