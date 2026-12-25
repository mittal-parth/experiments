const TERRAIN = {
  mountain: {
    label: "High post",
    kicker: "High post",
    title: "Hills block the long path",
    image: "assets/scene-mountain.jpg",
    alt: "Signallers at a high mountain post",
  },
  desert: {
    label: "Open desert",
    kicker: "Open desert",
    title: "A long, clear HF path",
    image: "assets/scene-desert.jpg",
    alt: "Signallers with the radio in open desert",
  },
  coast: {
    label: "The coast",
    kicker: "The coast",
    title: "Short and medium range to the water",
    image: "assets/scene-coast.jpg",
    alt: "Coastal post with the HF-SDR",
  },
  cantonment: {
    label: "Cantonment",
    kicker: "Cantonment",
    title: "Halted, with the set laid out",
    image: "assets/scene-cantonment.jpg",
    alt: "Signallers on a cantonment lawn",
  },
};

const ANTENNA = {
  whip: { label: "Whip", image: "assets/radio-whip.jpg" },
  dipole: { label: "Dipole", image: "assets/radio-kit.jpg" },
  nvis: { label: "NVIS", image: "assets/radio-front.jpg" },
};

const POWER = {
  off: { label: "Off" },
  battery: { label: "Battery" },
  vehicle: { label: "Vehicle 12 V" },
  field: { label: "Field supply" },
};

const state = {
  terrain: "mountain",
  antenna: "nvis",
  power: "battery",
  freq: 7.25,
  modulation: "USB",
  mode: "clear",
  ale: "3g",
  traffic: "voice",
  phase: "idle",
};

const $ = (id) => document.getElementById(id);

function choiceRow(host, items, key) {
  host.innerHTML = "";
  Object.entries(items).forEach(([id, item]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice";
    btn.textContent = item.label;
    btn.dataset.value = id;
    btn.setAttribute("aria-pressed", state[key] === id ? "true" : "false");
    btn.addEventListener("click", () => {
      state[key] = id;
      state.phase = "idle";
      renderChoices();
      render();
    });
    host.appendChild(btn);
  });
}

function renderChoices() {
  choiceRow($("terrainChoices"), TERRAIN, "terrain");
  choiceRow($("antennaChoices"), ANTENNA, "antenna");
  choiceRow($("powerChoices"), POWER, "power");
}

function antennaFit(terrain, antenna) {
  const table = {
    mountain: { whip: 0.46, dipole: 0.58, nvis: 0.94 },
    desert: { whip: 0.8, dipole: 0.92, nvis: 0.68 },
    coast: { whip: 0.76, dipole: 0.9, nvis: 0.6 },
    cantonment: { whip: 0.62, dipole: 0.88, nvis: 0.56 },
  };
  return table[terrain][antenna];
}

function frequencyFit(terrain, antenna, freq) {
  if (terrain === "mountain" && antenna === "nvis") {
    return freq >= 2.5 && freq <= 8.5 ? 1 : 0.58;
  }
  if (terrain === "desert" || terrain === "coast") {
    return freq >= 8 && freq <= 22 ? 1 : 0.64;
  }
  if (terrain === "cantonment") {
    return freq >= 5 && freq <= 18 ? 0.96 : 0.7;
  }
  return freq >= 4 && freq <= 16 ? 0.86 : 0.66;
}

function baseRangeKm(terrain, antenna) {
  const table = {
    mountain: { whip: 35, dipole: 55, nvis: 70 },
    desert: { whip: 140, dipole: 220, nvis: 80 },
    coast: { whip: 120, dipole: 200, nvis: 70 },
    cantonment: { whip: 90, dipole: 160, nvis: 60 },
  };
  return table[terrain][antenna];
}

function dataRate(modulation) {
  return { AM: 9.6, CW: 0.1, USB: 48, LSB: 48, ISB: 96 }[modulation];
}

function evaluate(s) {
  const reasons = [];
  if (s.power === "off") {
    return {
      quality: 0,
      link: "No power",
      seconds: null,
      rangeKm: 0,
      rangeClass: "No usable range",
      title: "The set is dark",
      reasons: ["Power is off. The HF-SDR runs from 12 V DC: battery, vehicle, or field supply."],
    };
  }

  reasons.push(
    s.power === "vehicle"
      ? "Vehicle supply is holding the set on 12 V DC."
      : s.power === "field"
        ? "Field supply is holding the set on 12 V DC."
        : "Battery is holding the set on 12 V DC."
  );

  if (s.freq < 1.5 || s.freq > 30) {
    return {
      quality: 0,
      link: "Out of band",
      seconds: null,
      rangeKm: 0,
      rangeClass: "No usable range",
      title: "Frequency is outside the radio",
      reasons: ["The operating range is 1.5 MHz to 30 MHz."],
    };
  }

  const inChannel = s.freq >= 5 && s.freq <= 29.999999;
  if (inChannel) {
    reasons.push(`Channel ${s.freq.toFixed(6)} MHz sits inside the listed 5 to 29.999999 MHz coverage.`);
  } else {
    reasons.push(`Channel ${s.freq.toFixed(6)} MHz is inside 1.5 to 30 MHz, and outside the listed 5 to 29.999999 MHz coverage.`);
  }

  const fit = antennaFit(s.terrain, s.antenna);
  const freqFit = frequencyFit(s.terrain, s.antenna, s.freq);
  if (s.terrain === "mountain" && s.antenna === "nvis") {
    reasons.push("NVIS is the better antenna here. The hills block the long sky path, so the link stays high and short.");
  } else if (s.antenna === "dipole" && s.terrain !== "mountain") {
    reasons.push("A dipole suits a halted set on this ground.");
  } else if (s.antenna === "whip") {
    reasons.push("The whip is the antenna that travels with the set. It is usable, and it is not always the best match for this ground.");
  } else if (s.terrain === "mountain" && s.antenna !== "nvis") {
    reasons.push("On a high post, a whip or a dipole has to fight the hills. NVIS is the stronger choice in this model.");
  } else {
    reasons.push("NVIS is built for blocked ground. On open desert or coast it is usually not the first choice.");
  }

  if (freqFit > 0.9) {
    reasons.push("This frequency suits the antenna and the ground in the demonstration model.");
  } else {
    reasons.push("This frequency is a weaker match for the antenna and the ground. Move it and the link score changes.");
  }

  reasons.push("The in-built automatic antenna tuning unit matches the set to the antenna that is fitted.");

  let quality = Math.round(100 * fit * freqFit);
  if (!inChannel) quality = Math.round(quality * 0.86);
  if (s.ale === "2g") {
    quality = Math.min(100, quality + 3);
    reasons.push("2G ALE, to MIL-STD-188-141B, searches for a working channel instead of a manual call.");
  } else if (s.ale === "3g") {
    quality = Math.min(100, quality + 6);
    reasons.push("3G ALE, to STANAG 4538, is the faster automatic link in this model.");
  } else {
    reasons.push("Manual linking. The operator stays on the chosen channel.");
  }

  if (s.mode === "secure") {
    reasons.push("Secure mode is on. Voice and data are marked protected. Keys and waveforms are not shown.");
  } else if (s.mode === "fh") {
    reasons.push("Frequency hopping is on. The model treats the link as harder to disturb. Hop sequences are not shown.");
    quality = Math.min(100, quality + 2);
  } else {
    reasons.push("Clear mode. The traffic is not marked protected.");
  }

  if (s.traffic === "data") {
    reasons.push(`Data on ${s.modulation} is modelled at ${dataRate(s.modulation)} kbps. The set supports up to 120 kbps.`);
  } else {
    reasons.push(`Voice is on ${s.modulation}. AM, CW, USB, LSB, and ISB are the published modulation schemes.`);
  }

  let seconds = s.ale === "3g" ? 4 : s.ale === "2g" ? 8 : 16;
  if (quality < 55) seconds += 7;
  if (quality < 35) seconds += 6;

  let link = "Weak";
  let title = "Link is marginal";
  if (quality >= 75) {
    link = "Linked";
    title = "Link holds";
  } else if (quality >= 50) {
    link = "Usable";
    title = "Link is usable";
  } else if (quality < 30) {
    link = "No link";
    title = "Link does not hold";
  }

  let rangeKm = 0;
  let rangeClass = "No usable range";
  if (quality >= 30) {
    rangeKm = Math.round(baseRangeKm(s.terrain, s.antenna) * freqFit * (inChannel ? 1 : 0.86));
    rangeClass = rangeKm >= 100 ? "Medium" : "Short";
    reasons.push(`Demonstration range is ${rangeKm} km, classed as ${rangeClass.toLowerCase()}. The published claim is short and medium range. This kilometre figure is not a BEL trial result.`);
  } else {
    reasons.push("The link is too weak for a usable range in this demonstration model.");
  }

  return { quality, link, seconds, rangeKm, rangeClass, title, reasons };
}

function sceneFor(s) {
  if (s.power === "vehicle") {
    return {
      image: "assets/scene-vehicle.jpg",
      alt: "HF-SDR powered from a vehicle",
      kicker: "12 V DC",
      title: "Vehicle supply, ready when you halt",
    };
  }
  if (s.antenna === "nvis" && s.terrain === "mountain") {
    return {
      image: "assets/scene-nvis.jpg",
      alt: "NVIS antenna on open high ground",
      kicker: "NVIS",
      title: "Over the hills",
    };
  }
  return TERRAIN[s.terrain];
}

function svgEl(name, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs || {}).forEach(([key, value]) => el.setAttribute(key, value));
  if (text) el.textContent = text;
  return el;
}

function groundY(terrain) {
  if (terrain === "desert") return 236;
  if (terrain === "coast") return 228;
  if (terrain === "cantonment") return 232;
  return 246;
}

function drawGround(svg, terrain) {
  const y = groundY(terrain);
  if (terrain === "mountain") {
    svg.appendChild(svgEl("path", { d: "M0 246 L 210 246 C 250 246, 270 168, 330 150 C 390 132, 430 188, 490 176 C 560 160, 600 128, 660 156 C 710 178, 740 220, 780 232 L 920 232 L 920 340 L 0 340 Z", fill: "#d7c4a4" }));
    svg.appendChild(svgEl("path", { d: "M300 168 L 348 92 L 400 164 Z", fill: "#b7c4b0" }));
    svg.appendChild(svgEl("path", { d: "M560 168 L 628 78 L 700 170 Z", fill: "#c5d0bc" }));
    svg.appendChild(svgEl("text", { x: 470, y: 318, fill: "#6d5b45", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "High post"));
  } else if (terrain === "desert") {
    svg.appendChild(svgEl("path", { d: "M0 236 C 160 214, 280 252, 460 228 C 640 204, 760 248, 920 222 L 920 340 L 0 340 Z", fill: "#e6c98a" }));
    svg.appendChild(svgEl("path", { d: "M0 268 C 180 250, 340 286, 520 262 C 700 238, 800 274, 920 256 L 920 340 L 0 340 Z", fill: "#ddb56a" }));
    svg.appendChild(svgEl("text", { x: 470, y: 318, fill: "#7a5a28", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Open desert"));
  } else if (terrain === "coast") {
    svg.appendChild(svgEl("path", { d: "M0 228 L 300 228 L 340 250 L 340 340 L 0 340 Z", fill: "#d9c7a2" }));
    svg.appendChild(svgEl("path", { d: "M340 250 C 430 236, 520 266, 620 246 L 620 340 L 340 340 Z", fill: "#8ec4de" }));
    svg.appendChild(svgEl("path", { d: "M620 246 L 660 228 L 920 228 L 920 340 L 620 340 Z", fill: "#d9c7a2" }));
    svg.appendChild(svgEl("text", { x: 470, y: 318, fill: "#1d5f7a", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Coast"));
  } else {
    svg.appendChild(svgEl("rect", { x: 0, y: 232, width: 920, height: 108, fill: "#d5e3c8" }));
    svg.appendChild(svgEl("rect", { x: 400, y: 176, width: 64, height: 56, fill: "#efe6d6", stroke: "#cbbfae" }));
    svg.appendChild(svgEl("rect", { x: 478, y: 162, width: 78, height: 70, fill: "#f7f1e6", stroke: "#cbbfae" }));
    svg.appendChild(svgEl("polygon", { points: "400,176 432,154 464,176", fill: "#c9846a" }));
    svg.appendChild(svgEl("polygon", { points: "478,162 517,136 556,162", fill: "#b56b58" }));
    svg.appendChild(svgEl("text", { x: 470, y: 318, fill: "#3f5a38", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Cantonment"));
  }
  svg.appendChild(svgEl("rect", { x: 86, y: y, width: 128, height: 8, fill: "rgba(12,28,43,0.08)" }));
}

function antennaTop(antenna, groundY) {
  if (antenna === "whip") return groundY - 92;
  if (antenna === "dipole") return groundY - 58;
  return groundY - 40;
}

function drawAntenna(svg, antenna, x, y, live) {
  const stroke = live ? "#0c1c2b" : "#8aa0ae";
  const top = antennaTop(antenna, y);
  if (antenna === "whip") {
    svg.appendChild(svgEl("line", { x1: x, y1: y - 22, x2: x, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("circle", { cx: x, cy: top, r: 3.5, fill: stroke }));
  } else if (antenna === "dipole") {
    svg.appendChild(svgEl("line", { x1: x - 52, y1: y, x2: x - 52, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x + 52, y1: y, x2: x + 52, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x - 52, y1: top, x2: x + 52, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x, y1: y - 22, x2: x, y2: top, stroke, "stroke-width": 2 }));
  } else {
    svg.appendChild(svgEl("line", { x1: x - 70, y1: y, x2: x - 70, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x + 70, y1: y, x2: x + 70, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x - 70, y1: top, x2: x + 70, y2: top, stroke, "stroke-width": 3 }));
    svg.appendChild(svgEl("line", { x1: x, y1: y - 22, x2: x, y2: top, stroke, "stroke-width": 2 }));
  }
  svg.appendChild(svgEl("text", {
    x, y: top - 8, fill: live ? "#0c1c2b" : "#8aa0ae", "font-size": 12, "text-anchor": "middle", "font-family": "Barlow, sans-serif",
  }, antenna === "whip" ? "Whip" : antenna === "dipole" ? "Dipole" : "NVIS"));
}

function drawPower(svg, power, x, y) {
  if (power === "off") {
    svg.appendChild(svgEl("text", { x, y: y + 4, fill: "#b43333", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Power off"));
    return;
  }
  if (power === "battery") {
    svg.appendChild(svgEl("rect", { x: x - 28, y: y - 10, width: 28, height: 16, rx: 2, fill: "#1f8a4c" }));
    svg.appendChild(svgEl("rect", { x: x, y: y - 6, width: 4, height: 8, fill: "#1f8a4c" }));
  } else if (power === "vehicle") {
    svg.appendChild(svgEl("rect", { x: x - 46, y: y - 14, width: 40, height: 14, rx: 3, fill: "#3d5a45" }));
    svg.appendChild(svgEl("circle", { cx: x - 36, cy: y + 4, r: 4, fill: "#0c1c2b" }));
    svg.appendChild(svgEl("circle", { cx: x - 16, cy: y + 4, r: 4, fill: "#0c1c2b" }));
  } else {
    svg.appendChild(svgEl("rect", { x: x - 26, y: y - 12, width: 32, height: 20, rx: 3, fill: "#0b6f9c" }));
    svg.appendChild(svgEl("rect", { x: x - 20, y: y - 18, width: 8, height: 6, fill: "#0b6f9c" }));
  }
  const label = power === "battery" ? "Battery" : power === "vehicle" ? "Vehicle 12 V" : "Field supply";
  svg.appendChild(svgEl("text", { x: x + 12, y: y + 4, fill: "#173042", "font-size": 13, "font-family": "Barlow, sans-serif" }, label));
}

function farStationX(terrain, rangeKm, live) {
  if (!live) return terrain === "coast" ? 800 : 790;
  if (terrain === "coast") return Math.min(860, 700 + Math.round(rangeKm * 0.7));
  return Math.min(840, 390 + Math.round(rangeKm * 1.7));
}

function deploymentSteps(s, model) {
  const powered = s.power !== "off";
  const holds = powered && model.rangeKm > 0;
  const blocked = s.terrain === "mountain" && s.antenna !== "nvis";
  const mode = s.mode === "fh" ? "FH" : s.mode === "secure" ? "Secure" : "Clear";
  const ale = s.ale === "3g" ? "3G ALE" : s.ale === "2g" ? "2G ALE" : "Manual";
  const traffic = s.traffic === "data" ? `${dataRate(s.modulation)} kbps` : "Voice";
  const call = s.phase === "linking" ? "Calling" : `${ale} · ${mode}`;
  return [
    { title: "Site", detail: TERRAIN[s.terrain].label, state: "ok", kind: "site" },
    { title: "Supply", detail: powered ? POWER[s.power].label : "Power off", state: powered ? "ok" : "fail", kind: "supply" },
    { title: "Antenna", detail: powered ? ANTENNA[s.antenna].label : "Not erected", state: powered ? "ok" : "stop", kind: "antenna" },
    { title: "ATU", detail: powered ? "In-built match" : "Idle", state: powered ? "ok" : "stop", kind: "atu" },
    { title: "Call", detail: powered ? `${s.freq.toFixed(3)} MHz` : "No call", note: powered ? call : s.modulation, state: powered ? "ok" : "stop", kind: "call" },
    { title: "Path", detail: holds ? `${model.rangeKm} km ${model.rangeClass}` : powered ? "Does not hold" : "No path", note: holds && blocked ? "Hills on path" : "", state: !powered ? "stop" : !holds ? "fail" : blocked || model.quality < 75 ? "warn" : "ok", kind: "path" },
    { title: "Far set", detail: holds ? traffic : "No traffic", state: holds ? "ok" : "stop", kind: "far" },
  ];
}

function drawStepIcon(svg, step, s, x, y, color) {
  if (step.kind === "site") {
    if (s.terrain === "desert") {
      svg.appendChild(svgEl("path", { d: `M${x - 18} ${y + 8} Q ${x - 6} ${y - 8} ${x + 4} ${y + 4} Q ${x + 12} ${y - 4} ${x + 18} ${y + 8} Z`, fill: color }));
    } else if (s.terrain === "coast") {
      svg.appendChild(svgEl("path", { d: `M${x - 18} ${y + 2} Q ${x - 8} ${y - 6} ${x} ${y + 2} Q ${x + 8} ${y + 10} ${x + 18} ${y + 2}`, fill: "none", stroke: color, "stroke-width": 2.5 }));
      svg.appendChild(svgEl("path", { d: `M${x - 18} ${y + 8} Q ${x - 8} ${y} ${x} ${y + 8} Q ${x + 8} ${y + 16} ${x + 18} ${y + 8}`, fill: "none", stroke: color, "stroke-width": 2.5 }));
    } else if (s.terrain === "cantonment") {
      svg.appendChild(svgEl("rect", { x: x - 14, y: y - 2, width: 12, height: 12, fill: color }));
      svg.appendChild(svgEl("rect", { x: x + 2, y: y - 8, width: 14, height: 18, fill: color }));
    } else {
      svg.appendChild(svgEl("path", { d: `M${x - 16} ${y + 8} L${x - 4} ${y - 8} L${x + 6} ${y + 2} L${x + 16} ${y - 6} L${x + 18} ${y + 8} Z`, fill: color }));
    }
  } else if (step.kind === "supply") {
    if (s.power === "vehicle") {
      svg.appendChild(svgEl("rect", { x: x - 16, y: y - 6, width: 28, height: 12, rx: 2, fill: color }));
      svg.appendChild(svgEl("circle", { cx: x - 8, cy: y + 8, r: 3, fill: color }));
      svg.appendChild(svgEl("circle", { cx: x + 8, cy: y + 8, r: 3, fill: color }));
    } else if (s.power === "field") {
      svg.appendChild(svgEl("rect", { x: x - 12, y: y - 8, width: 24, height: 16, rx: 2, fill: color }));
    } else {
      svg.appendChild(svgEl("rect", { x: x - 14, y: y - 7, width: 24, height: 14, rx: 2, fill: color }));
      svg.appendChild(svgEl("rect", { x: x + 10, y: y - 3, width: 4, height: 6, fill: color }));
    }
  } else if (step.kind === "antenna") {
    if (s.antenna === "whip") {
      svg.appendChild(svgEl("line", { x1: x, y1: y + 10, x2: x, y2: y - 12, stroke: color, "stroke-width": 2.5 }));
    } else if (s.antenna === "dipole") {
      svg.appendChild(svgEl("line", { x1: x - 14, y1: y + 10, x2: x - 14, y2: y - 4, stroke: color, "stroke-width": 2 }));
      svg.appendChild(svgEl("line", { x1: x + 14, y1: y + 10, x2: x + 14, y2: y - 4, stroke: color, "stroke-width": 2 }));
      svg.appendChild(svgEl("line", { x1: x - 14, y1: y - 4, x2: x + 14, y2: y - 4, stroke: color, "stroke-width": 2 }));
    } else {
      svg.appendChild(svgEl("line", { x1: x - 16, y1: y + 10, x2: x - 16, y2: y + 2, stroke: color, "stroke-width": 2 }));
      svg.appendChild(svgEl("line", { x1: x + 16, y1: y + 10, x2: x + 16, y2: y + 2, stroke: color, "stroke-width": 2 }));
      svg.appendChild(svgEl("line", { x1: x - 16, y1: y + 2, x2: x + 16, y2: y + 2, stroke: color, "stroke-width": 2 }));
    }
  } else if (step.kind === "atu") {
    svg.appendChild(svgEl("rect", { x: x - 14, y: y - 8, width: 28, height: 18, rx: 3, fill: "none", stroke: color, "stroke-width": 2 }));
    svg.appendChild(svgEl("circle", { cx: x, cy: y + 1, r: 4, fill: color }));
  } else if (step.kind === "call") {
    svg.appendChild(svgEl("rect", { x: x - 14, y: y - 8, width: 28, height: 16, rx: 3, fill: color }));
    svg.appendChild(svgEl("line", { x1: x + 8, y1: y - 8, x2: x + 8, y2: y - 16, stroke: color, "stroke-width": 2 }));
  } else if (step.kind === "path") {
    svg.appendChild(svgEl("path", { d: `M${x - 16} ${y + 8} Q ${x} ${y - 14} ${x + 16} ${y + 8}`, fill: "none", stroke: color, "stroke-width": 2.5 }));
  } else if (s.traffic === "data") {
    svg.appendChild(svgEl("rect", { x: x - 14, y: y - 4, width: 8, height: 8, fill: color }));
    svg.appendChild(svgEl("rect", { x: x - 3, y: y - 4, width: 8, height: 8, fill: color }));
    svg.appendChild(svgEl("rect", { x: x + 8, y: y - 4, width: 8, height: 8, fill: color }));
  } else {
    svg.appendChild(svgEl("path", { d: `M${x - 14} ${y} Q ${x - 7} ${y - 8} ${x} ${y} Q ${x + 7} ${y + 8} ${x + 14} ${y}`, fill: "none", stroke: color, "stroke-width": 2 }));
  }
}

function drawDeployment(s, model) {
  const svg = $("deployment");
  const steps = deploymentSteps(s, model);
  svg.innerHTML = "";
  svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 920, height: 168, fill: "#f4fafc" }));
  svg.appendChild(svgEl("text", { x: 20, y: 24, fill: "#0c1c2b", "font-size": 14, "font-family": "Barlow, sans-serif" }, "Field deployment, end to end"));

  const width = 112;
  const gap = 16;
  const start = 18;
  steps.forEach((step, index) => {
    const x = start + index * (width + gap);
    const color = step.state === "ok" ? "#1f8a4c" : step.state === "warn" ? "#b86a12" : step.state === "fail" ? "#b43333" : "#8aa0ae";
    const fill = step.state === "ok" ? "#eef8f1" : step.state === "warn" ? "#fff6ea" : step.state === "fail" ? "#fdeeee" : "#f3f6f8";
    svg.appendChild(svgEl("rect", { x, y: 40, width, height: 112, rx: 12, fill, stroke: color, "stroke-width": 1.5 }));
    svg.appendChild(svgEl("circle", { cx: x + 16, cy: 56, r: 9, fill: color }));
    svg.appendChild(svgEl("text", { x: x + 16, y: 60, fill: "white", "font-size": 11, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, String(index + 1)));
    drawStepIcon(svg, step, s, x + width / 2, 78, color);
    svg.appendChild(svgEl("text", { x: x + width / 2, y: 112, fill: "#0c1c2b", "font-size": 13, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, step.title));
    svg.appendChild(svgEl("text", { x: x + width / 2, y: 128, fill: color, "font-size": 11, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, step.detail));
    if (step.note) {
      svg.appendChild(svgEl("text", { x: x + width / 2, y: 142, fill: "#5c7384", "font-size": 11, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, step.note));
    }
    if (index < steps.length - 1) {
      const ax = x + width + 2;
      svg.appendChild(svgEl("path", { d: `M${ax} 96 L${ax + 10} 96`, stroke: step.state === "ok" || step.state === "warn" ? color : "#c5d2da", "stroke-width": 2 }));
    }
  });

  const summary = steps.map((step, index) => `${index + 1} ${step.title}: ${step.detail}`).join(" · ");
  svg.setAttribute("aria-label", summary);
}

function drawDiagram(s, model) {
  const svg = $("diagram");
  svg.innerHTML = "";
  svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 920, height: 340, fill: "#f4fafc" }));
  svg.appendChild(svgEl("path", { d: "M0 78 C 180 58, 360 92, 540 70 C 700 52, 820 84, 920 66 L 920 108 C 760 124, 620 96, 460 112 C 280 130, 140 100, 0 118 Z", fill: "#d7eef8" }));
  svg.appendChild(svgEl("text", { x: 470, y: 96, fill: "#5c8aa3", "font-size": 12, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Sky path"));
  drawGround(svg, s.terrain);

  const live = s.power !== "off" && model.rangeKm > 0;
  const color = model.quality >= 75 ? "#1f8a4c" : model.quality >= 50 ? "#0096d1" : model.quality >= 30 ? "#b86a12" : "#b43333";
  const nearX = 150;
  const y = groundY(s.terrain);
  const farY = s.terrain === "mountain" ? 232 : y;
  const farX = farStationX(s.terrain, model.rangeKm, live);
  const blocked = s.terrain === "mountain" && s.antenna !== "nvis";
  const startY = antennaTop(s.antenna, y);

  if (s.power !== "off") {
    const peak = s.antenna === "nvis" ? 48 : blocked ? 150 : 62;
    const endY = antennaTop("nvis", farY) + 8;
    svg.appendChild(svgEl("path", {
      d: `M${nearX} ${startY} Q ${(nearX + farX) / 2} ${peak} ${farX} ${endY}`,
      fill: "none",
      stroke: color,
      "stroke-width": 3.5,
      "stroke-dasharray": live && !blocked ? "0" : "8 7",
    }));
    const controlX = (nearX + farX) / 2;
    const pointOnPath = (t) => {
      const u = 1 - t;
      return {
        x: u * u * nearX + 2 * u * t * controlX + t * t * farX,
        y: u * u * startY + 2 * u * t * peak + t * t * endY,
      };
    };
    if (s.mode === "fh" && live) {
      [0.22, 0.4, 0.58, 0.76].forEach((t) => {
        const hop = pointOnPath(t);
        svg.appendChild(svgEl("circle", { cx: hop.x, cy: hop.y, r: 4.5, fill: "#0c1c2b" }));
      });
    }
    const mid = pointOnPath(0.5);
    const midX = mid.x;
    const midY = mid.y - 16;
    if (s.traffic === "data") {
      svg.appendChild(svgEl("rect", { x: midX - 16, y: midY - 8, width: 10, height: 10, fill: color }));
      svg.appendChild(svgEl("rect", { x: midX - 2, y: midY - 8, width: 10, height: 10, fill: color }));
      svg.appendChild(svgEl("rect", { x: midX + 12, y: midY - 8, width: 10, height: 10, fill: color }));
    } else {
      svg.appendChild(svgEl("path", {
        d: `M${midX - 18} ${midY} Q ${midX - 9} ${midY - 10} ${midX} ${midY} Q ${midX + 9} ${midY + 10} ${midX + 18} ${midY}`,
        fill: "none", stroke: color, "stroke-width": 2,
      }));
    }
  }

  svg.appendChild(svgEl("rect", {
    x: nearX - 30, y: y - 22, width: 60, height: 22, rx: 4,
    fill: s.power === "off" ? "#9aabb6" : "#1f6b3a",
  }));
  svg.appendChild(svgEl("text", { x: nearX, y: y - 7, fill: "white", "font-size": 11, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "HF-SDR"));
  if (s.mode === "secure" && s.power !== "off") {
    svg.appendChild(svgEl("rect", { x: nearX + 34, y: y - 40, width: 16, height: 12, rx: 2, fill: "#0c1c2b" }));
    svg.appendChild(svgEl("path", { d: `M${nearX + 38} ${y - 40} Q ${nearX + 42} ${y - 50} ${nearX + 46} ${y - 40}`, fill: "none", stroke: "#0c1c2b", "stroke-width": 2 }));
  }
  drawAntenna(svg, s.antenna, nearX, y, s.power !== "off");
  drawPower(svg, s.power, nearX, y + 28);

  svg.appendChild(svgEl("rect", {
    x: farX - 24, y: farY - 20, width: 48, height: 20, rx: 4,
    fill: live ? "#0c1c2b" : "#c5d2da",
  }));
  svg.appendChild(svgEl("text", { x: farX, y: farY - 6, fill: live ? "white" : "#173042", "font-size": 11, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Far set"));
  svg.appendChild(svgEl("line", {
    x1: farX, y1: farY - 20, x2: farX, y2: farY - 48,
    stroke: live ? "#0c1c2b" : "#8aa0ae", "stroke-width": 2,
  }));

  if (s.power === "off") {
    svg.appendChild(svgEl("text", { x: 470, y: 64, fill: "#b43333", "font-size": 16, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "No link · set is off"));
  } else if (!live) {
    svg.appendChild(svgEl("text", { x: 470, y: 64, fill: color, "font-size": 16, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Path does not hold"));
  } else if (blocked) {
    svg.appendChild(svgEl("text", { x: 470, y: 64, fill: "#b86a12", "font-size": 15, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "Hills sit on this path"));
  } else if (s.antenna === "nvis") {
    svg.appendChild(svgEl("text", { x: 470, y: 64, fill: color, "font-size": 15, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, "NVIS path, high and short"));
  } else {
    svg.appendChild(svgEl("text", { x: 470, y: 64, fill: color, "font-size": 15, "text-anchor": "middle", "font-family": "Barlow, sans-serif" }, `${model.rangeClass} path · ${model.rangeKm} km`));
  }

  const mode = s.mode === "fh" ? "FH" : s.mode === "secure" ? "Secure" : "Clear";
  const ale = s.ale === "3g" ? "3G ALE" : s.ale === "2g" ? "2G ALE" : "Manual";
  const traffic = s.traffic === "data" ? `${dataRate(s.modulation)} kbps` : "Voice";
  const line = `${s.freq.toFixed(3)} MHz · ${s.modulation} · ${mode} · ${ale} · ${traffic}`;
  svg.appendChild(svgEl("text", { x: 24, y: 28, fill: "#0c1c2b", "font-size": 15, "font-family": "Barlow, sans-serif" }, line));
  svg.appendChild(svgEl("text", { x: 896, y: 28, fill: color, "font-size": 15, "text-anchor": "end", "font-family": "Barlow, sans-serif" }, `Strength ${model.quality} · ${model.rangeKm} km`));

  const caption = `${TERRAIN[s.terrain].label} · ${ANTENNA[s.antenna].label} · ${POWER[s.power].label} · ${line} · strength ${model.quality} · ${model.rangeKm} km ${model.rangeClass}`;
  svg.setAttribute("aria-label", caption);
  $("diagramCaption").textContent = caption;
}

function render() {
  const model = evaluate(state);
  const scene = sceneFor(state);
  drawDeployment(state, model);
  drawDiagram(state, model);
  $("sceneImg").src = scene.image;
  $("sceneImg").alt = scene.alt;
  $("sceneKicker").textContent = scene.kicker;
  $("sceneTitle").textContent = scene.title;

  const radio = document.querySelector(".radio-card");
  radio.classList.toggle("is-off", state.power === "off");
  $("radioImg").src = ANTENNA[state.antenna].image;
  $("radioImg").alt = `HF-SDR with ${ANTENNA[state.antenna].label} antenna`;

  $("freqReadout").textContent = `${state.freq.toFixed(6)} MHz`;
  $("screenFreq").textContent = state.freq.toFixed(6);
  $("screenMode").textContent = `${state.modulation} · ${state.mode === "fh" ? "FH" : state.mode.toUpperCase()}`;
  $("screenState").textContent =
    state.power === "off" ? "OFF" : state.phase === "linking" ? "LINKING" : state.phase === "done" ? model.link.toUpperCase() : "STANDBY";

  $("resultTitle").textContent = state.phase === "linking" ? "Establishing the link" : state.phase === "done" ? model.title : "Predicted link";
  $("scoreLabel").textContent = state.power === "off" ? "0" : String(model.quality);
  $("meterFill").style.width = `${model.quality}%`;
  $("meterFill").style.background = model.quality >= 75 ? "#1f8a4c" : model.quality >= 50 ? "#0096d1" : model.quality >= 30 ? "#b86a12" : "#b43333";
  $("rangeLabel").textContent = `${model.rangeKm} km`;
  $("rangeClass").textContent = `${model.rangeClass} · demonstration`;

  $("statLink").textContent = state.phase === "done" ? model.link : state.phase === "linking" ? "Calling" : model.link;
  $("statStrength").textContent = String(model.quality);
  $("statRange").textContent = `${model.rangeKm} km · ${model.rangeClass}`;
  $("statTime").textContent = model.seconds == null ? "—" : `${model.seconds} s`;
  $("statTraffic").textContent = state.traffic === "data" ? `${dataRate(state.modulation)} kbps` : "Voice";
  $("statProtect").textContent = state.mode === "secure" ? "Secure" : state.mode === "fh" ? "Hopping" : "Clear";

  const list = $("reasons");
  list.innerHTML = "";
  model.reasons.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  });
}

function bind() {
  $("freq").addEventListener("input", (event) => {
    state.freq = Number(event.target.value);
    state.phase = "idle";
    render();
  });
  ["modulation", "mode", "ale", "traffic"].forEach((id) => {
    $(id).addEventListener("change", (event) => {
      state[id] = event.target.value;
      state.phase = "idle";
      render();
    });
  });
  $("establish").addEventListener("click", () => {
    const model = evaluate(state);
    if (state.power === "off" || model.quality === 0) {
      state.phase = "done";
      render();
      return;
    }
    state.phase = "linking";
    $("establish").disabled = true;
    render();
    window.setTimeout(() => {
      state.phase = "done";
      $("establish").disabled = false;
      render();
    }, Math.min(2200, 600 + (model.seconds || 4) * 120));
  });
}

renderChoices();
bind();
render();
