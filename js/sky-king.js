(function () {
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, text) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function ptsStr(pts) {
    return pts
      .map(function (p) {
        return p[0].toFixed(1) + "," + p[1].toFixed(1);
      })
      .join(" ");
  }

  function offsetPts(pts, dx, dy) {
    return pts.map(function (p) {
      return [p[0] + dx, p[1] + dy];
    });
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  // Fallback inline presentation styles so SVG never renders solid black if CSS is cached
  var STYLE_FALLBACKS = {
    "ori-paper-front": { fill: "#ffffff", stroke: "#1e3a5f", "stroke-width": "2", "stroke-linejoin": "round" },
    "ori-paper-back": { fill: "#cfe6fb", stroke: "#1e3a5f", "stroke-width": "1.9", "stroke-linejoin": "round" },
    "ori-paper-keel": { fill: "#dbe4ee", stroke: "#1e3a5f", "stroke-width": "1.9", "stroke-linejoin": "round" },
    "ori-paper-winglet": { fill: "#93c5fd", stroke: "#1e3a5f", "stroke-width": "1.9", "stroke-linejoin": "round" },
    "ori-lock-tab": { fill: "#fef3c7", stroke: "#d97706", "stroke-width": "2", "stroke-linejoin": "round" },
    "ori-lock-tab ori-lock-tab-locked": { fill: "#fde68a", stroke: "#b45309", "stroke-width": "2.2", "stroke-linejoin": "round" }
  };

  function addPoly(parent, pts, cls, withBaseShadow) {
    if (withBaseShadow) {
      parent.appendChild(
        el("polygon", {
          points: ptsStr(offsetPts(pts, 6, 7)),
          class: "ori-base-shadow",
          fill: "#0f172a",
          opacity: "0.15"
        })
      );
    }
    var attrs = { points: ptsStr(pts), class: cls };
    var fb = STYLE_FALLBACKS[cls];
    if (fb) {
      Object.keys(fb).forEach(function (k) {
        attrs[k] = fb[k];
      });
    }
    parent.appendChild(el("polygon", attrs));
  }

  // Exact A4 portrait coordinate helper: mmX in [-105, 105], mmY in [0, 297]
  var P_CX = 380;
  var P_TOP = 40;
  var P_SCALE = 1.32;
  function pt(mmX, mmY) {
    return [P_CX + mmX * P_SCALE, P_TOP + mmY * P_SCALE];
  }

  // Side-view coordinate helper: mmX in [-80.5, 80.5] (nose at +80.5), mmY relative to wing crease
  var S_CX = 380;
  var S_CY = 235;
  var S_SCALE = 1.95;
  function spt(mmX, mmY) {
    return [S_CX + mmX * S_SCALE, S_CY + mmY * S_SCALE];
  }

  // 3D-hinge vertex projection across crease line (a -> b)
  function hingePoint(p, a, b, angleRad, dir) {
    var dx = b[0] - a[0];
    var dy = b[1] - a[1];
    var len = Math.hypot(dx, dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var vx = p[0] - a[0];
    var vy = p[1] - a[1];
    var dot = vx * ux + vy * uy;
    var px = a[0] + dot * ux;
    var py = a[1] + dot * uy;
    var rx = p[0] - px;
    var ry = p[1] - py;
    var dist = Math.hypot(rx, ry);
    var c = Math.cos(angleRad);
    var s = Math.sin(angleRad);
    var fx = px + rx * c;
    var fy = py + ry * c;
    var z = (dir || 1) * dist * s;
    return {
      screen: [fx + 0.05 * z, fy - 0.19 * z],
      shadow: [fx + 0.14 * Math.abs(z), fy + 0.22 * Math.abs(z)],
      z: z
    };
  }

  function hingePoly(poly, a, b, angleRad, dir) {
    var screen = [];
    var shadow = [];
    for (var i = 0; i < poly.length; i++) {
      var h = hingePoint(poly[i], a, b, angleRad, dir);
      screen.push(h.screen);
      shadow.push(h.shadow);
    }
    return {
      screen: screen,
      shadow: shadow,
      flipped: angleRad >= Math.PI / 2,
      lift: Math.sin(angleRad)
    };
  }

  function addCastShadow(shadowLayer, pts, lift) {
    if (lift <= 0.03) return;
    shadowLayer.appendChild(
      el("polygon", {
        points: ptsStr(pts),
        class: "ori-cast-shadow",
        fill: "#0f172a",
        opacity: (lift * 0.2).toFixed(3)
      })
    );
  }

  function addCreaseDone(parent, a, b) {
    parent.appendChild(
      el("line", {
        x1: a[0].toFixed(1),
        y1: a[1].toFixed(1),
        x2: b[0].toFixed(1),
        y2: b[1].toFixed(1),
        class: "ori-crease-done",
        stroke: "#64748b",
        "stroke-width": "1.4",
        "stroke-dasharray": "4 4"
      })
    );
  }

  function addFoldLine(guides, a, b, kind) {
    var color = kind === "mountain" ? "#d97706" : kind === "wing" ? "#16a34a" : "#2563eb";
    guides.appendChild(
      el("line", {
        x1: a[0].toFixed(1),
        y1: a[1].toFixed(1),
        x2: b[0].toFixed(1),
        y2: b[1].toFixed(1),
        class: "ori-crease-active ori-crease-" + kind,
        stroke: color,
        "stroke-width": "2.8"
      })
    );
  }

  function addGuideArrow(guides, d, kind, opacity) {
    var marker =
      kind === "amber"
        ? "url(#ori-arr-amber)"
        : kind === "green"
          ? "url(#ori-arr-green)"
          : "url(#ori-arr-blue)";
    var color = kind === "amber" ? "#d97706" : kind === "green" ? "#16a34a" : "#2563eb";
    guides.appendChild(
      el("path", {
        d: d,
        class: "ori-arrow ori-arrow-" + kind,
        fill: "none",
        stroke: color,
        "stroke-width": "2.8",
        "marker-end": marker,
        opacity: opacity !== undefined ? opacity.toFixed(2) : "1"
      })
    );
  }

  function addGrabDot(guides, p, kind, opacity) {
    if (opacity !== undefined && opacity <= 0.04) return;
    var color = kind === "amber" ? "#d97706" : kind === "green" ? "#16a34a" : "#2563eb";
    guides.appendChild(
      el("circle", {
        cx: p[0].toFixed(1),
        cy: p[1].toFixed(1),
        r: "6.5",
        class: "ori-grab ori-grab-" + kind,
        fill: color,
        opacity: opacity !== undefined ? opacity.toFixed(2) : "1"
      })
    );
  }

  function addTargetDot(guides, p, opacity) {
    if (opacity !== undefined && opacity <= 0.04) return;
    guides.appendChild(
      el("circle", {
        cx: p[0].toFixed(1),
        cy: p[1].toFixed(1),
        r: "6",
        class: "ori-target",
        fill: "#ffffff",
        stroke: "#16a34a",
        "stroke-width": "2.5",
        opacity: opacity !== undefined ? opacity.toFixed(2) : "1"
      })
    );
  }

  function addLabelPill(guides, x, y, text, tone, opacity) {
    if (opacity !== undefined && opacity <= 0.05) return;
    var w = Math.max(120, text.length * 7.2 + 26);
    var g = el("g", { opacity: opacity !== undefined ? opacity.toFixed(2) : "1" });
    var bgClass = "ori-label-bg" + (tone ? " ori-label-bg-" + tone : "");
    var textClass = "ori-label-text" + (tone ? " ori-label-text-" + tone : "");
    var stroke =
      tone === "green"
        ? "#16a34a"
        : tone === "amber"
          ? "#d97706"
          : tone === "blue"
            ? "#2563eb"
            : "#cbd5e1";
    var fillText =
      tone === "green"
        ? "#15803d"
        : tone === "amber"
          ? "#b45309"
          : tone === "blue"
            ? "#1d4ed8"
            : "#0f172a";

    g.appendChild(
      el("rect", {
        x: (x - w / 2).toFixed(1),
        y: (y - 14).toFixed(1),
        width: w.toFixed(1),
        height: "26",
        rx: "13",
        class: bgClass,
        fill: "#ffffff",
        stroke: stroke,
        "stroke-width": "1.4"
      })
    );
    g.appendChild(
      el(
        "text",
        {
          x: x.toFixed(1),
          y: (y + 3).toFixed(1),
          "text-anchor": "middle",
          class: textClass,
          fill: fillText,
          "font-size": "12",
          "font-weight": "700"
        },
        text
      )
    );
    guides.appendChild(g);
  }

  function addHint(guides, x, y, text, cls, anchor, opacity) {
    guides.appendChild(
      el(
        "text",
        {
          x: x.toFixed(1),
          y: y.toFixed(1),
          "text-anchor": anchor || "middle",
          class: cls || "ori-hint",
          opacity: opacity !== undefined ? opacity.toFixed(2) : "1"
        },
        text
      )
    );
  }

  function addBracket(guides, x, y1, y2, side, labelTop, labelBottom) {
    var tick = side === "left" ? 8 : -8;
    var tx = side === "left" ? x - 8 : x + 8;
    var anchor = side === "left" ? "end" : "start";
    guides.appendChild(
      el("path", {
        d:
          "M " +
          (x + tick) +
          " " +
          y1.toFixed(1) +
          " L " +
          x +
          " " +
          y1.toFixed(1) +
          " L " +
          x +
          " " +
          y2.toFixed(1) +
          " L " +
          (x + tick) +
          " " +
          y2.toFixed(1),
        class: "ori-bracket",
        fill: "none",
        stroke: "#d97706",
        "stroke-width": "1.8"
      })
    );
    var mid = (y1 + y2) / 2;
    addHint(guides, tx, mid - 2, labelTop, "ori-hint-amber", anchor);
    if (labelBottom) {
      addHint(guides, tx, mid + 13, labelBottom, "ori-hint-dim", anchor);
    }
  }

  var STEPS = [
    {
      kicker: "Step 1 of 9 · Center Guideline",
      heading: "Fold in half, then open flat",
      text: "Stand your A4 sheet tall on a flat table. Fold the left edge over to match the right edge, press a sharp crease down the middle with your thumbnail, then open it back flat.",
      badge: "Valley Fold → Open",
      measure: "A4 Portrait (210 × 297 mm)",
      check: "Corners line up neatly and a crisp crease runs straight down the middle of the sheet.",
      why: "Every fold in the Sky King uses this center line to stay balanced and fly straight!",
      doneLabel: "Center crease ready ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle;
        if (t <= 0.52) {
          angle = easeInOut(t / 0.52) * Math.PI;
        } else {
          angle = (1 - easeInOut((t - 0.52) / 0.48)) * Math.PI;
        }
        var cTop = pt(0, 0);
        var cBot = pt(0, 297);
        var rightHalf = [cTop, pt(105, 0), pt(105, 297), cBot];
        var leftHalf = [pt(-105, 0), cTop, cBot, pt(-105, 297)];

        addPoly(base, rightHalf, "ori-paper-front", true);
        var h = hingePoly(leftHalf, cTop, cBot, angle, 1);
        addCastShadow(shadows, h.shadow, h.lift);
        addPoly(flaps, h.screen, h.flipped ? "ori-paper-back" : "ori-paper-front", false);

        if (t >= 0.45) {
          addCreaseDone(guides, cTop, cBot);
        } else {
          addFoldLine(guides, cTop, cBot, "valley");
        }

        var guideFade = clamp(1 - t * 3, 0, 1);
        if (guideFade > 0.05) {
          addGuideArrow(guides, "M 262 206 Q 380 132 498 206", "blue", guideFade);
          addGrabDot(guides, pt(-105, 126), "blue", guideFade);
          addTargetDot(guides, pt(105, 126), guideFade);
          addLabelPill(guides, 380, 146, "Fold left edge to right edge", "blue", guideFade);
        } else if (t > 0.44 && t < 0.72) {
          addLabelPill(guides, 380, 444, "Press crease sharp, then open flat!", "blue", 1);
        }
        addLabelPill(guides, 380, 236, "Sharp center crease ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 2 of 9 · House Roof",
      heading: "Fold both top corners to the middle",
      text: "Grab the top-left and top-right corners and fold them inward so their top edges hug the center crease cleanly. Press flat so your sheet looks like a tall house!",
      badge: "Two 45° Valley Folds",
      measure: "Edges hug the center line",
      check: "A sharp point at the top with zero gap between the two folded triangles.",
      why: "Starts moving paper weight toward the front nose so the plane glides cleanly.",
      doneLabel: "Looks like a house! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var body = [pt(0, 0), pt(105, 105), pt(105, 297), pt(-105, 297), pt(-105, 105)];
        addPoly(base, body, "ori-paper-front", true);
        addCreaseDone(base, pt(0, 0), pt(0, 297));

        var leftTri = [pt(0, 0), pt(-105, 0), pt(-105, 105)];
        var rightTri = [pt(0, 0), pt(105, 0), pt(105, 105)];
        var hL = hingePoly(leftTri, pt(0, 0), pt(-105, 105), angle, 1);
        var hR = hingePoly(rightTri, pt(0, 0), pt(105, 105), angle, 1);

        addCastShadow(shadows, hL.shadow, hL.lift);
        addCastShadow(shadows, hR.shadow, hR.lift);

        addPoly(flaps, hL.screen, hL.flipped ? "ori-paper-back" : "ori-paper-front", false);
        addPoly(flaps, hR.screen, hR.flipped ? "ori-paper-back" : "ori-paper-front", false);

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, pt(0, 0), pt(-105, 105), "valley");
          addFoldLine(guides, pt(0, 0), pt(105, 105), "valley");
          addGuideArrow(guides, "M 248 50 Q 326 86 372 164", "blue", fade);
          addGuideArrow(guides, "M 512 50 Q 434 86 388 164", "blue", fade);
          addGrabDot(guides, pt(-105, 0), "blue", fade);
          addGrabDot(guides, pt(105, 0), "blue", fade);
          addTargetDot(guides, pt(0, 105), fade);
          addLabelPill(guides, 380, 226, "Meet both edges at center line", "blue", fade);
        }
        addLabelPill(guides, 380, 310, "Looks like a house! ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 3 of 9 · Envelope Fold",
      heading: "Fold the pointy nose straight down",
      text: "Pick up the sharp top point and fold it straight down along the center crease. Stop about two finger-widths (2.5 cm) above the bottom edge—do not fold all the way to the bottom!",
      badge: "Horizontal Valley Fold",
      measure: "Leave ~2 fingers (2.5 cm) gap",
      check: "Your sheet looks like a closed envelope with a neat 2.5 cm strip visible at the bottom.",
      why: "Adds crucial front nose weight and sets up the hidden lock triangle.",
      doneLabel: "2-finger gap left! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var a = pt(-105, 136);
        var b = pt(105, 136);

        addPoly(base, [a, b, pt(105, 297), pt(-105, 297)], "ori-paper-front", true);
        addCreaseDone(base, pt(0, 136), pt(0, 297));

        var upperBody = [pt(0, 0), pt(105, 105), pt(105, 136), pt(-105, 136), pt(-105, 105)];
        var upperLeftFlap = [pt(0, 0), pt(-105, 105), pt(0, 105)];
        var upperRightFlap = [pt(0, 0), pt(105, 105), pt(0, 105)];

        var hBody = hingePoly(upperBody, a, b, angle, 1);
        var hLF = hingePoly(upperLeftFlap, a, b, angle, 1);
        var hRF = hingePoly(upperRightFlap, a, b, angle, 1);

        addCastShadow(shadows, hBody.shadow, hBody.lift);

        if (!hBody.flipped) {
          addPoly(flaps, hBody.screen, "ori-paper-front", false);
          addPoly(flaps, hLF.screen, "ori-paper-back", false);
          addPoly(flaps, hRF.screen, "ori-paper-back", false);
        } else {
          addPoly(flaps, hBody.screen, "ori-paper-back", false);
          var p0 = hingePoint(pt(0, 0), a, b, angle, 1).screen;
          var pMid = hingePoint(pt(0, 136), a, b, angle, 1).screen;
          addCreaseDone(flaps, p0, pMid);
        }

        addBracket(guides, 532, pt(105, 272)[1], pt(105, 297)[1], "right", "~2 fingers", "(2.5 cm gap)");

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, pt(-112, 136), pt(112, 136), "valley");
          addGuideArrow(guides, "M 380 48 C 462 130 462 296 392 392", "blue", fade);
          addGrabDot(guides, pt(0, 0), "blue", fade);
          addTargetDot(guides, pt(0, 272), fade);
        }
        addLabelPill(guides, 380, 178, "Envelope with 2.5 cm gap ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 4 of 9 · Second Corners",
      heading: "Fold the new top corners to the center",
      text: "Grab the new top-left and top-right corners and fold them diagonally inward to meet along the center line—just like Step 2! Notice how a little triangle tip stays peeking out right below them.",
      badge: "Two 45° Valley Folds",
      measure: "Little tip peeks out below!",
      check: "Both top corners meet at the center crease, and a neat little triangle sticks out underneath.",
      why: "Creates the sleek delta nose and exposes the exact locking tab for Step 5.",
      doneLabel: "Little lock tip peeking out! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var baseRect = [pt(0, 136), pt(105, 241), pt(105, 297), pt(-105, 297), pt(-105, 241)];
        addPoly(base, baseRect, "ori-paper-front", true);
        addPoly(base, [pt(0, 136), pt(105, 241), pt(0, 272), pt(-105, 241)], "ori-paper-back", false);
        addPoly(base, [pt(-31, 241), pt(31, 241), pt(0, 272)], "ori-lock-tab", false);
        addCreaseDone(base, pt(0, 136), pt(0, 297));

        var leftTri = [pt(0, 136), pt(-105, 136), pt(-105, 241)];
        var rightTri = [pt(0, 136), pt(105, 136), pt(105, 241)];
        var hL = hingePoly(leftTri, pt(0, 136), pt(-105, 241), angle, 1);
        var hR = hingePoly(rightTri, pt(0, 136), pt(105, 241), angle, 1);

        addCastShadow(shadows, hL.shadow, hL.lift);
        addCastShadow(shadows, hR.shadow, hR.lift);

        addPoly(flaps, hL.screen, hL.flipped ? "ori-paper-front" : "ori-paper-back", false);
        addPoly(flaps, hR.screen, hR.flipped ? "ori-paper-front" : "ori-paper-back", false);

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, pt(0, 136), pt(-105, 241), "valley");
          addFoldLine(guides, pt(0, 136), pt(105, 241), "valley");
          addGuideArrow(guides, "M 248 228 Q 324 274 372 346", "blue", fade);
          addGuideArrow(guides, "M 512 228 Q 436 274 388 346", "blue", fade);
          addGrabDot(guides, pt(-105, 136), "blue", fade);
          addGrabDot(guides, pt(105, 136), "blue", fade);
          addTargetDot(guides, pt(0, 241), fade);
        }
        addLabelPill(guides, 380, 178, "Little triangle peeks out! ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 5 of 9 · The Sky King Secret!",
      heading: "Flip the little triangle UP to lock the nose",
      text: "Grab that glowing little triangle sticking out at the bottom and fold it straight UP over the two big flaps. Press firmly—it acts like a paper seatbelt holding everything together!",
      badge: "Self-Locking Fold",
      measure: "Zero tape or glue needed!",
      check: "Give the paper a gentle wiggle—the two flaps stay locked flat underneath the triangle!",
      why: "Locks the plane together mid-flight so the wings never pop apart when you throw it.",
      doneLabel: "Nose locked tight! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var a = pt(-31, 241);
        var b = pt(31, 241);

        var body = [pt(0, 136), pt(105, 241), pt(105, 297), pt(-105, 297), pt(-105, 241)];
        addPoly(base, body, "ori-paper-front", true);
        addPoly(base, [pt(0, 136), pt(-105, 241), pt(0, 241)], "ori-paper-back", false);
        addPoly(base, [pt(0, 136), pt(105, 241), pt(0, 241)], "ori-paper-back", false);
        addCreaseDone(base, pt(0, 136), pt(0, 297));

        var lockTri = [a, b, pt(0, 272)];
        var hLock = hingePoly(lockTri, a, b, angle, 1);
        addCastShadow(shadows, hLock.shadow, hLock.lift);
        addPoly(flaps, hLock.screen, hLock.flipped ? "ori-lock-tab ori-lock-tab-locked" : "ori-lock-tab", false);

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, pt(-38, 241), pt(38, 241), "mountain");
          addGuideArrow(guides, "M 380 398 C 446 378 446 334 390 318", "amber", fade);
          addGrabDot(guides, pt(0, 272), "amber", fade);
          addTargetDot(guides, pt(0, 210), fade);
          addLabelPill(guides, 380, 178, "Fold the golden tip UP over both flaps!", "amber", fade);
        }
        addLabelPill(guides, 380, 178, "Flaps locked — zero tape! ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 6 of 9 · Mountain Fold & Rotate",
      heading: "Fold in half backwards & turn sideways",
      text: "Fold the whole plane in half AWAY from you along the center spine so the little locking triangle ends up on the OUTSIDE. Then turn the plane sideways with the nose pointing right!",
      badge: "Mountain Fold (Away)",
      measure: "Lock stays on the OUTSIDE",
      check: "You can see the little amber lock triangle sitting on the outside along the bottom edge.",
      why: "Creates a strong bottom handle (keel) and puts the heaviest paper right at the nose.",
      doneLabel: "Ready for wings! ✓",
      render: function (t, base, shadows, flaps, guides) {
        if (t <= 0.62) {
          var f = easeInOut(t / 0.62);
          var angle = f * Math.PI;
          var cTop = pt(0, 136);
          var cBot = pt(0, 297);

          var rightBody = [pt(0, 136), pt(105, 241), pt(105, 297), pt(0, 297)];
          var rightFlap = [pt(0, 136), pt(105, 241), pt(0, 241)];
          var hRB = hingePoly(rightBody, cTop, cBot, angle, -1);
          var hRF = hingePoly(rightFlap, cTop, cBot, angle, -1);

          addPoly(base, hRB.screen, hRB.flipped ? "ori-paper-back" : "ori-paper-front", false);
          if (!hRF.flipped) {
            addPoly(base, hRF.screen, "ori-paper-back", false);
          }

          var leftBody = [pt(0, 136), pt(-105, 241), pt(-105, 297), pt(0, 297)];
          var leftFlap = [pt(0, 136), pt(-105, 241), pt(0, 241)];
          var leftLock = [pt(0, 241), pt(-31, 241), pt(0, 210)];
          addPoly(flaps, leftBody, "ori-paper-front", true);
          addPoly(flaps, leftFlap, "ori-paper-back", false);
          addPoly(flaps, leftLock, "ori-lock-tab ori-lock-tab-locked", false);

          if (angle < Math.PI / 2) {
            var rightLock = [pt(0, 241), pt(31, 241), pt(0, 210)];
            var hRL = hingePoly(rightLock, cTop, cBot, angle, -1);
            addPoly(flaps, hRL.screen, "ori-lock-tab ori-lock-tab-locked", false);
          }

          var fade = clamp(1 - f * 2.1, 0, 1);
          if (fade > 0.04) {
            addFoldLine(guides, pt(0, 128), pt(0, 306), "mountain");
            addGuideArrow(guides, "M 488 394 Q 380 456 272 394", "amber", fade);
            addLabelPill(guides, 380, 178, "Fold AWAY — lock stays OUTSIDE!", "amber", fade);
          }
        } else {
          var r = easeInOut((t - 0.62) / 0.38);
          var theta = (Math.PI / 2) * r;
          var cosT = Math.cos(theta);
          var sinT = Math.sin(theta);
          var sc = P_SCALE + (S_SCALE - P_SCALE) * r;
          var startPivot = pt(-52.5, 216.5);
          var endPivot = spt(0, -30.5);
          var cx = startPivot[0] + (endPivot[0] - startPivot[0]) * r;
          var cy = startPivot[1] + (endPivot[1] - startPivot[1]) * r;

          function rotPt(mmX, mmY) {
            var dx = mmX + 52.5;
            var dy = mmY - 216.5;
            var rx = dx * cosT - dy * sinT;
            var ry = dx * sinT + dy * cosT;
            return [cx + rx * sc, cy + ry * sc];
          }

          var bodyPts = [rotPt(0, 136), rotPt(-105, 241), rotPt(-105, 297), rotPt(0, 297)];
          var flapPts = [rotPt(0, 136), rotPt(-105, 241), rotPt(0, 241)];
          var lockPts = [rotPt(0, 241), rotPt(-31, 241), rotPt(0, 210)];

          addPoly(flaps, bodyPts, "ori-paper-front", true);
          addPoly(flaps, flapPts, "ori-paper-back", false);
          addPoly(flaps, lockPts, "ori-lock-tab ori-lock-tab-locked", false);

          if (r > 0.7) {
            var lblOp = clamp((r - 0.7) / 0.3, 0, 1);
            addHint(guides, spt(80.5, 42)[0], spt(80.5, 42)[1], "NOSE →", "ori-hint-dim", "middle", lblOp);
            addHint(guides, spt(-80.5, 42)[0], spt(-80.5, 42)[1], "← TAIL", "ori-hint-dim", "middle", lblOp);
            addLabelPill(guides, 380, 382, "Turned sideways, nose right! ✓", "green", lblOp);
          }
        }
      }
    },
    {
      kicker: "Step 7 of 9 · Fold the Wings",
      heading: "Fold both wings straight down",
      text: "Fold the top wing straight down parallel to the bottom edge, leaving about one thumb-width (2 cm) of body keel underneath to hold onto. Flip the plane over and match the second wing identically!",
      badge: "Two Symmetric Wing Folds",
      measure: "Leave ~1 thumb (2 cm) keel",
      check: "Both left and right wings line up identically with a sturdy 2 cm handle underneath.",
      why: "Big, even wings catch more air and keep the Sky King from banking sideways.",
      doneLabel: "Both wings matched! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var a = spt(-80.5, 0);
        var b = spt(58.5, 0);

        var keel = [spt(-80.5, 0), spt(58.5, 0), spt(80.5, 22), spt(-80.5, 22)];
        addPoly(base, keel, "ori-paper-keel", true);
        addPoly(base, [spt(-24.5, 22), spt(-24.5, 0), spt(6.5, 22)], "ori-lock-tab ori-lock-tab-locked", false);

        var wing = [spt(-80.5, 0), spt(58.5, 0), spt(-24.5, -83), spt(-80.5, -83)];
        var wingInner = [spt(-24.5, 0), spt(58.5, 0), spt(-24.5, -83)];
        var hW = hingePoly(wing, a, b, angle, 1);
        var hWI = hingePoly(wingInner, a, b, angle, 1);

        addCastShadow(shadows, hW.shadow, hW.lift);

        if (!hW.flipped) {
          addPoly(flaps, hW.screen, "ori-paper-front", false);
          addPoly(flaps, hWI.screen, "ori-paper-back", false);
        } else {
          addPoly(flaps, hW.screen, "ori-paper-front", false);
          var pTop = hingePoint(spt(-24.5, 0), a, b, angle, 1).screen;
          var pTip = hingePoint(spt(-24.5, -83), a, b, angle, 1).screen;
          addCreaseDone(flaps, pTop, pTip);
        }

        addBracket(guides, 208, spt(-80.5, 0)[1], spt(-80.5, 22)[1], "left", "~1 thumb", "(2 cm keel)");

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, spt(-86, 0), spt(66, 0), "wing");
          addGuideArrow(guides, "M 326 84 C 414 148 416 290 342 374", "green", fade);
          addGrabDot(guides, spt(-24.5, -83), "green", fade);
          addTargetDot(guides, spt(-24.5, 83), fade);
          addLabelPill(guides, 535, 102, "Fold down, then flip & repeat!", "green", fade);
        }
        addLabelPill(guides, 380, 140, "Fold other wing to match! ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 8 of 9 · Vertical Stabilizers",
      heading: "Fold up the winglets along both tips",
      text: "Along the straight outer edge of each wing, fold a narrow strip about one finger-width (1.8 cm) UP. Crease sharply on both wings, then stand both winglets straight up at 90°!",
      badge: "90° Winglet Folds",
      measure: "~1 finger (1.8 cm) tall",
      check: "Both wingtips have matching narrow flaps ready to stand straight up at 90°.",
      why: "Winglets act like vertical tail fins on a jet, stopping the plane from wobbling or rolling.",
      doneLabel: "Winglets folded sharp! ✓",
      render: function (t, base, shadows, flaps, guides) {
        var angle = easeInOut(t) * Math.PI;
        var a = spt(-80.5, 65);
        var b = spt(-6.5, 65);

        var keel = [spt(-80.5, 0), spt(58.5, 0), spt(80.5, 22), spt(-80.5, 22)];
        var upperWing = [spt(-80.5, 0), spt(58.5, 0), spt(-6.5, 65), spt(-80.5, 65)];
        addPoly(base, keel, "ori-paper-keel", true);
        addPoly(base, upperWing, "ori-paper-front", false);

        var strip = [spt(-80.5, 65), spt(-6.5, 65), spt(-24.5, 83), spt(-80.5, 83)];
        var hS = hingePoly(strip, a, b, angle, 1);
        addCastShadow(shadows, hS.shadow, hS.lift);
        addPoly(flaps, hS.screen, hS.flipped ? "ori-paper-winglet" : "ori-paper-front", false);

        addBracket(guides, 208, spt(-80.5, 65)[1], spt(-80.5, 83)[1], "left", "~1 finger", "(1.8 cm)");

        var fade = clamp(1 - t * 2.2, 0, 1);
        if (fade > 0.04) {
          addFoldLine(guides, spt(-86, 65), spt(2, 65), "wing");
          addGuideArrow(guides, "M 300 398 C 338 380 338 344 300 326", "green", fade);
          addGrabDot(guides, spt(-40, 83), "green", fade);
          addLabelPill(guides, 380, 168, "Fold outer tip UP on BOTH wings!", "green", fade);
        }
        addLabelPill(guides, 380, 148, "Stand winglets up at 90°! ✓", "green", clamp((t - 0.85) / 0.15, 0, 1));
      }
    },
    {
      kicker: "Step 9 of 9 · Pre-Flight Trim & Launch!",
      heading: "Open into a gentle “Y” & let it soar!",
      text: "Open the wings so from behind they form a gentle upward “Y” (tilted ~10° UP, never drooping). Gently curl the back edge of both wings UP by just 2 mm, aim slightly upward, and throw smoothly!",
      badge: "Dihedral + Up-Elevators",
      measure: "Wings ~10° UP + 2 mm curl",
      check: "Rear view makes a slight “Y” with tall 90° winglets. Throw gently—never hard like a dart!",
      why: "A gentle upward toss lets the Sky King climb smoothly, level off, and glide in slow motion!",
      doneLabel: "Ready for takeoff! ✈",
      render: function (t, base, shadows, flaps, guides) {
        if (t <= 0.56) {
          var p = easeInOut(clamp(t / 0.50, 0, 1));
          var fadeOut = t > 0.48 ? 1 - (t - 0.48) / 0.08 : 1;
          var cx = 380;
          var cy = 266;
          var wingLen = 172;
          var wingAngleDeg = -75 + p * 86;
          var rad = (wingAngleDeg * Math.PI) / 180;
          var lx = cx - Math.cos(rad) * wingLen;
          var ly = cy - Math.sin(rad) * wingLen;
          var rx = cx + Math.cos(rad) * wingLen;
          var ry = cy - Math.sin(rad) * wingLen;
          var wlLen = 42;
          var wlAngle = rad + Math.PI / 2;
          var lwx = lx + Math.cos(wlAngle) * wlLen * p;
          var lwy = ly - Math.sin(wlAngle) * wlLen * p;
          var rwx = rx - Math.cos(wlAngle) * wlLen * p;
          var rwy = ry - Math.sin(wlAngle) * wlLen * p;

          var g = el("g", { opacity: fadeOut.toFixed(2) });
          addCreaseDone(g, [150, cy], [610, cy]);
          g.appendChild(
            el("polyline", {
              points: ptsStr([
                [lwx, lwy],
                [lx, ly],
                [cx, cy],
                [rx, ry],
                [rwx, rwy]
              ]),
              class: "ori-rear-wings",
              fill: "none",
              stroke: "#1e3a5f",
              "stroke-width": "4.5",
              "stroke-linecap": "round",
              "stroke-linejoin": "round"
            })
          );
          g.appendChild(
            el("line", {
              x1: cx,
              y1: cy,
              x2: cx,
              y2: cy + 56,
              class: "ori-rear-wings",
              stroke: "#1e3a5f",
              "stroke-width": "4.5",
              "stroke-linecap": "round"
            })
          );
          addLabelPill(g, cx, 72, "REAR VIEW: OPEN WINGS INTO A “Y”", "blue", 1);
          if (p > 0.65) {
            var op = clamp((p - 0.65) / 0.35, 0, 1);
            addGuideArrow(g, "M 284 260 Q 278 232 288 208", "green", op);
            addGuideArrow(g, "M 476 260 Q 482 232 472 208", "green", op);
            addLabelPill(g, 240, 186, "Curl back edge UP 2 mm", "green", op);
            addLabelPill(g, 520, 186, "Curl back edge UP 2 mm", "green", op);
            addLabelPill(g, cx, 368, "Wings tilt slightly UP (~10°) — never droop!", "amber", op);
          } else {
            addLabelPill(g, cx, 386, "Opening wings into flight shape...", "blue", 1);
          }
          flaps.appendChild(g);
        } else {
          var fly = easeInOut(clamp((t - 0.56) / 0.44, 0, 1));
          var shiftX = -120 + fly * 120;
          var shiftY = 74 - fly * 74;
          var tilt = -14 + fly * 8;

          guides.appendChild(
            el("path", {
              d: "M 92 388 Q 270 198 656 118",
              class: "ori-flight-arc",
              fill: "none",
              stroke: "#2563eb",
              "stroke-width": "2.6",
              "stroke-dasharray": "7 5",
              "marker-end": "url(#ori-arr-blue)"
            })
          );

          var plane = el("g", {
            transform:
              "translate(" +
              shiftX.toFixed(1) +
              "," +
              shiftY.toFixed(1) +
              ") rotate(" +
              tilt.toFixed(1) +
              " 440 210)"
          });
          addPoly(plane, [[558, 154], [358, 136], [266, 174], [322, 226]], "ori-paper-back", true);
          addPoly(plane, [[358, 136], [266, 174], [259, 150], [351, 114]], "ori-paper-front", false);
          addPoly(plane, [[558, 154], [322, 226], [340, 270]], "ori-paper-keel", false);
          addPoly(plane, [[514, 167], [462, 184], [480, 206]], "ori-lock-tab ori-lock-tab-locked", false);
          addPoly(plane, [[558, 154], [322, 226], [394, 296], [488, 252]], "ori-paper-front", false);
          addPoly(plane, [[488, 252], [394, 296], [388, 268], [482, 225]], "ori-paper-winglet", false);
          plane.appendChild(
            el("line", {
              x1: 326,
              y1: 228,
              x2: 391,
              y2: 292,
              class: "ori-elevator-glow",
              stroke: "#16a34a",
              "stroke-width": "3.8",
              "stroke-linecap": "round"
            })
          );
          flaps.appendChild(plane);

          addLabelPill(guides, 380, 368, "Aim slightly UP & toss smoothly!", "blue", fly);
          addLabelPill(guides, 380, 412, "Sky King ready to fly! ✈", "green", clamp((fly - 0.55) / 0.45, 0, 1));
        }
      }
    }
  ];

  function initSkyKingOrigami() {
    var root = document.getElementById("sky-king-builder");
    if (!root) return;

    var baseLayer = document.getElementById("sky-king-layer-base");
    var shadowLayer = document.getElementById("sky-king-layer-shadows");
    var flapLayer = document.getElementById("sky-king-layer-flaps");
    var guideLayer = document.getElementById("sky-king-layer-guides");
    var svgEl = document.getElementById("sky-king-svg");
    var slider = document.getElementById("sky-king-slider");

    if (!baseLayer || !shadowLayer || !flapLayer || !guideLayer) return;

    var pills = root.querySelectorAll(".flow-step-pill");
    var progressFill = root.querySelector("[data-progress-fill]");
    var stepTag = root.querySelector("[data-step-tag]");
    var statusPill = root.querySelector("[data-status-pill]");
    var sliderPct = root.querySelector("[data-slider-pct]");
    var explainStep = root.querySelector("[data-explain-step]");
    var explainHeading = root.querySelector("[data-explain-heading]");
    var explainText = root.querySelector("[data-explain-text]");
    var cueBadge = root.querySelector("[data-cue-badge]");
    var cueMeasure = root.querySelector("[data-cue-measure]");
    var checkText = root.querySelector("[data-check-text]");
    var whyText = root.querySelector("[data-why-text]");
    var foldBtn = root.querySelector("[data-fold-btn]");
    var foldCta = root.querySelector("[data-fold-cta]");
    var nextCta = root.querySelector("[data-next-cta]");
    var autoBtn = root.querySelector('[data-action="autoplay"]');

    var reducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var currentStep = 0;
    var foldT = 0;
    var rafId = null;
    var autoPlaying = false;
    var autoTimer = null;

    function clearLayers() {
      clearNode(baseLayer);
      clearNode(shadowLayer);
      clearNode(flapLayer);
      clearNode(guideLayer);
    }

    function updateFoldUI() {
      var st = STEPS[currentStep];
      var pct = Math.round(foldT * 100);
      if (slider) slider.value = String(pct);
      if (sliderPct) sliderPct.textContent = pct + "%";

      var isDone = foldT >= 0.99;
      if (statusPill) {
        statusPill.textContent = isDone ? st.doneLabel : "Tap the paper or drag slider to fold";
        statusPill.classList.toggle("is-done", isDone);
      }
      if (foldBtn) foldBtn.textContent = isDone ? "↺ Replay Fold" : "✨ Fold It!";
      if (foldCta) foldCta.textContent = isDone ? "↺ Replay Fold" : "✨ Tap to Fold";
      if (nextCta) {
        nextCta.textContent = currentStep === STEPS.length - 1 ? "↺ Start Over" : "Next Step →";
      }
    }

    function drawFrame() {
      clearLayers();
      STEPS[currentStep].render(foldT, baseLayer, shadowLayer, flapLayer, guideLayer);
      updateFoldUI();
    }

    function stopAnim() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function stopAutoPlay() {
      autoPlaying = false;
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimer = null;
      }
      if (autoBtn) autoBtn.textContent = "▶ Auto-Play";
    }

    function animateFold(fromT, toT, durationMs, onComplete) {
      stopAnim();
      if (reducedMotion || durationMs <= 0) {
        foldT = toT;
        drawFrame();
        if (onComplete) onComplete();
        return;
      }
      var start = performance.now();
      function tick(now) {
        var u = clamp((now - start) / durationMs, 0, 1);
        foldT = fromT + (toT - fromT) * u;
        drawFrame();
        if (u < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          rafId = null;
          if (onComplete) onComplete();
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    function loadStep(idx, autoFoldNow) {
      stopAnim();
      currentStep = (idx + STEPS.length) % STEPS.length;
      var st = STEPS[currentStep];
      root.setAttribute("data-step", String(currentStep));

      pills.forEach(function (p, i) {
        var active = i === currentStep;
        p.classList.toggle("is-active", active);
        p.classList.toggle("is-done", i < currentStep);
        if (active) {
          p.setAttribute("aria-current", "step");
        } else {
          p.removeAttribute("aria-current");
        }
      });

      if (progressFill) {
        progressFill.style.width = (((currentStep + 1) / STEPS.length) * 100).toFixed(2) + "%";
      }
      if (stepTag) stepTag.textContent = "STEP " + (currentStep + 1) + " OF " + STEPS.length;
      if (explainStep) explainStep.textContent = st.kicker;
      if (explainHeading) explainHeading.textContent = st.heading;
      if (explainText) explainText.textContent = st.text;
      if (cueBadge) cueBadge.textContent = st.badge;
      if (cueMeasure) cueMeasure.textContent = st.measure;
      if (checkText) checkText.textContent = st.check;
      if (whyText) whyText.textContent = st.why;

      foldT = 0;
      drawFrame();

      if (autoFoldNow) {
        autoTimer = setTimeout(function () {
          animateFold(0, 1, currentStep === 0 || currentStep === 5 || currentStep === 8 ? 1850 : 1250, function () {
            if (!autoPlaying) return;
            if (currentStep === STEPS.length - 1) {
              stopAutoPlay();
              return;
            }
            autoTimer = setTimeout(function () {
              if (autoPlaying) loadStep(currentStep + 1, true);
            }, 1350);
          });
        }, 650);
      }
    }

    function triggerFoldOrReplay() {
      var dur = currentStep === 0 || currentStep === 5 || currentStep === 8 ? 1750 : 1150;
      if (foldT >= 0.98) {
        animateFold(0, 1, dur);
      } else {
        animateFold(foldT, 1, Math.max(350, dur * (1 - foldT)));
      }
    }

    if (svgEl) {
      svgEl.addEventListener("click", function () {
        stopAutoPlay();
        triggerFoldOrReplay();
      });
    }

    if (slider) {
      slider.addEventListener("input", function () {
        stopAutoPlay();
        stopAnim();
        foldT = clamp(parseInt(slider.value, 10) / 100, 0, 1);
        drawFrame();
      });
    }

    root.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var gotoStep = btn.getAttribute("data-goto");

      if (action === "prev") {
        stopAutoPlay();
        loadStep(currentStep - 1, false);
      } else if (action === "next") {
        stopAutoPlay();
        loadStep(currentStep + 1, false);
      } else if (action === "fold") {
        stopAutoPlay();
        triggerFoldOrReplay();
      } else if (action === "replay") {
        stopAutoPlay();
        var dur = currentStep === 0 || currentStep === 5 || currentStep === 8 ? 1750 : 1150;
        animateFold(0, 1, dur);
      } else if (action === "autoplay") {
        if (autoPlaying) {
          stopAutoPlay();
          stopAnim();
        } else {
          autoPlaying = true;
          if (autoBtn) autoBtn.textContent = "⏸ Pause";
          var startIdx = currentStep === STEPS.length - 1 && foldT >= 0.98 ? 0 : currentStep;
          loadStep(startIdx, true);
        }
      } else if (gotoStep !== null) {
        stopAutoPlay();
        loadStep(parseInt(gotoStep, 10), false);
      }
    });

    root.addEventListener("keydown", function (e) {
      if (e.target && e.target.tagName === "INPUT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stopAutoPlay();
        loadStep(currentStep + 1, false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stopAutoPlay();
        loadStep(currentStep - 1, false);
      } else if (e.key === " ") {
        e.preventDefault();
        stopAutoPlay();
        triggerFoldOrReplay();
      }
    });

    loadStep(0, false);
  }

  function initFlightTuner() {
    var tuner = document.getElementById("sky-king-tuner");
    if (!tuner) return;

    var fixes = {
      dive:
        "<strong>Fix a nose-dive:</strong> Gently curl the very back edge (trailing edge) of <strong>both wings slightly UP</strong> by 2–3 mm. Also check that your wings tilt slightly up in a gentle “Y” instead of drooping.",
      stall:
        "<strong>Fix a stall &amp; drop:</strong> You have slightly too much lift (or threw too hard). Flatten the back edge of both wings a little bit, and try a smoother, gentler toss.",
      left:
        "<strong>Fix a left turn:</strong> Check that both wings are folded to the same height. Then gently bend the <strong>left wing’s back edge down</strong> 1 mm (or the right wing’s back edge up 1 mm), and make sure both winglets stand straight up at 90°.",
      right:
        "<strong>Fix a right turn:</strong> Check that both wings are folded to the same height. Then gently bend the <strong>right wing’s back edge down</strong> 1 mm (or the left wing’s back edge up 1 mm), and make sure both winglets stand straight up at 90°."
    };

    var pills = tuner.querySelectorAll("[data-tune]");
    var output = tuner.querySelector("[data-tune-output]");

    tuner.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-tune]");
      if (!btn) return;
      var key = btn.getAttribute("data-tune");
      if (!fixes[key]) return;
      pills.forEach(function (p) {
        p.classList.toggle("is-active", p === btn);
      });
      if (output) output.innerHTML = fixes[key];
    });
  }

  function initAll() {
    initSkyKingOrigami();
    initFlightTuner();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
