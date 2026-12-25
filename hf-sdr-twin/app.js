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

function render() {
  const model = evaluate(state);
  const scene = sceneFor(state);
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
