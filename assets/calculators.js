/* HomeHeatCalc — vanilla JS calculators (no dependencies).
   Data comes from assets/data.js (window.HEAT_DATA), generated from build/site_data.json. */
(function () {
  'use strict';

  var DATA = window.HEAT_DATA;
  if (!DATA) { return; }

  var KWH_PER_MMBTU = 1000000 / 3412.14; // 293.071
  var BPTU_PER_THERM = 100000;          // Btu per therm
  var THERMS_PER_MCF = 10.37;           // EIA 1,037 Btu/cf
  var PROPANE_BTU_PER_GAL = 91452;
  var OIL_BTU_PER_GAL = 138500;
  var WATER_LB_PER_GAL = 8.33;

  var nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function anWord(n) { n = String(n); return (n.charAt(0) === '8' || (n.length === 2 && n.charAt(0) === '1' && '12345678'.indexOf(n.charAt(1)) >= 0)) ? 'an' : 'a'; }

  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); if (!el) { return NaN; } return parseFloat(el.value); }
  function txt(id, s) { var el = $(id); if (el) { el.textContent = s; } }
  function money0(v) { return '$' + nf0.format(Math.round(v)); }
  function pct(v) { return (Math.round(v * 100) / 100).toString(); }
  function pos(v) { return typeof v === 'number' && isFinite(v) && v > 0; }

  function stateEntry(code) {
    if (code === 'US') { return DATA.us; }
    return DATA.states[code] || DATA.us;
  }

  /* ---------- URL share parameters (?state=MN&demand=55...) ---------- */
  function readParams() {
    var out = {};
    try {
      var p = new URLSearchParams((window.location && window.location.search) ? window.location.search : '');
      p.forEach(function (value, key) { out[key] = value; });
    } catch (e) { /* very old browsers: no parameters */ }
    return out;
  }
  function numParam(params, key, min, max) {
    if (!params || params[key] === undefined) { return null; }
    var n = parseFloat(params[key]);
    if (!isFinite(n) || n < min || n > max) { return null; }
    return n;
  }
  function stateParam(params) {
    if (!params || params.state === undefined) { return null; }
    var code = String(params.state).toUpperCase();
    if (code === 'US' || Object.prototype.hasOwnProperty.call(DATA.states, code)) { return code; }
    return null;
  }
  function selectedParam(params, key, allowed) {
    if (!params || params[key] === undefined) { return null; }
    var v = String(params[key]);
    return allowed.indexOf(v) >= 0 ? v : null;
  }
  function plainNum(n) {
    return String(Math.round(n * 100) / 100);
  }
  var urlTimer = null;
  var pendingUrlWrite = null;
  function runUrlWrite(write) {
    pendingUrlWrite = null;
    try { write(); } catch (e) { /* history API unavailable */ }
  }
  function scheduleUrlWrite(write) {
    pendingUrlWrite = write;
    if (urlTimer) { clearTimeout(urlTimer); }
    urlTimer = setTimeout(function () {
      urlTimer = null;
      if (pendingUrlWrite) { runUrlWrite(pendingUrlWrite); }
    }, 300);
  }
  function flushUrlWrite() {
    if (!pendingUrlWrite) { return; }
    if (urlTimer) { clearTimeout(urlTimer); }
    urlTimer = null;
    runUrlWrite(pendingUrlWrite);
  }
  function replaceQuery(params) {
    var qs = [];
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== null && v !== undefined && v !== '') {
        qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
      }
    });
    var url = window.location.pathname + (qs.length ? '?' + qs.join('&') : '') + window.location.hash;
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', url);
    }
  }
  function differ(a, b) { return Math.abs(a - b) > 0.0001; }

  function initialCode(select) {
    var code = select.getAttribute ? select.getAttribute('data-default-state') : null;
    var fromUrl = stateParam(readParams());
    if (fromUrl) { code = fromUrl; }
    if (code) {
      code = String(code).toUpperCase();
      if (code === 'US' || Object.prototype.hasOwnProperty.call(DATA.states, code)) { return code; }
    }
    return 'US';
  }
  function pageDefaultCode(select) {
    var code = select.getAttribute ? select.getAttribute('data-default-state') : null;
    if (code) {
      code = String(code).toUpperCase();
      if (code === 'US' || Object.prototype.hasOwnProperty.call(DATA.states, code)) { return code; }
    }
    return 'US';
  }

  function fillStates(select, usLabel) {
    if (!select) { return; }
    var html = '<option value="US">' + (usLabel || 'U.S. average') + '</option>';
    var keys = Object.keys(DATA.states).sort(function (a, b) {
      return DATA.states[a].name.localeCompare(DATA.states[b].name);
    });
    keys.forEach(function (k) {
      html += '<option value="' + k + '">' + DATA.states[k].name + '</option>';
    });
    select.innerHTML = html;
    select.value = initialCode(select);
  }

  function updateChips() {
    var chips = document.querySelectorAll('.chips button[data-target]');
    for (var i = 0; i < chips.length; i++) {
      var btn = chips[i];
      var target = $(btn.dataset.target);
      if (!target) { continue; }
      var same = Math.abs(parseFloat(target.value) - parseFloat(btn.dataset.value)) < 0.001;
      if (same) { btn.setAttribute('aria-pressed', 'true'); }
      else { btn.removeAttribute('aria-pressed'); }
    }
  }

  document.addEventListener('click', function (ev) {
    var copyBtn = ev.target.closest ? ev.target.closest('[data-copy-link]') : null;
    if (copyBtn) {
      flushUrlWrite();
      var link = window.location.href;
      var label = copyBtn.getAttribute('data-label') || copyBtn.textContent;
      copyBtn.setAttribute('data-label', label);
      var done = function () {
        copyBtn.textContent = 'Copied!';
        setTimeout(function () { copyBtn.textContent = label; }, 2000);
      };
      var fallback = function () {
        try {
          var ta = document.createElement('textarea');
          ta.value = link;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          done();
        } catch (e) { /* clipboard blocked */ }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(done, fallback);
      } else {
        fallback();
      }
      return;
    }
    var btn = ev.target.closest ? ev.target.closest('.chips button[data-target]') : null;
    if (!btn) { return; }
    var target = $(btn.dataset.target);
    if (!target) { return; }
    target.value = btn.dataset.value;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* ============================================================
     1. Heat Pump vs Gas Furnace Operating Cost
     ============================================================ */
  function initHP() {
    var stateSel = $('hpState');
    if (!stateSel) { return; }
    fillStates(stateSel);
    var params = readParams();
    var ready = false;
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function writeUrl() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var baseGas = (s.gas !== null && s.gas !== undefined) ? s.gas : DATA.us.gas;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (differ(val('hpElec'), s.elec)) { out.elec = plainNum(val('hpElec')); }
      if (differ(val('hpGas'), baseGas)) { out.gas = plainNum(val('hpGas')); }
      if (differ(val('hpDemand'), htmlDefault('hpDemand'))) { out.demand = plainNum(val('hpDemand')); }
      if (differ(val('hpCop'), htmlDefault('hpCop'))) { out.cop = plainNum(val('hpCop')); }
      if (differ(val('hpAfue'), htmlDefault('hpAfue'))) { out.afue = plainNum(val('hpAfue')); }
      replaceQuery(out);
    }

    function compute() {
      var s = stateEntry(stateSel.value);
      var elec = val('hpElec');
      var gas = val('hpGas');
      var demand = val('hpDemand');
      var cop = val('hpCop');
      var afue = val('hpAfue');

      if (!pos(elec) || !pos(gas) || !pos(demand) || !pos(cop) || !pos(afue) || afue > 100) {
        ['hpHeadline', 'hpTileCost', 'hpTileKwh', 'hpGasTileCost', 'hpGasTileTherms',
          'hpBreakeven', 'hpPerMmbtu', 'hpPerMmbtuGas', 'hpStatElec', 'hpStatGas',
          'hpStatHp', 'hpStatGasCost', 'hpStatDiff', 'hpStatCop', 'hpStatAfue',
          'hpOtherHpQty', 'hpOtherHpCost', 'hpOtherGasQty', 'hpOtherGasCost',
          'hpOtherPropQty', 'hpOtherPropCost', 'hpOtherOilQty', 'hpOtherOilCost'].forEach(function (id) {
          txt(id, '—');
        });
        txt('hpSubline', 'Enter positive values above.');
        return;
      }

      var af = afue / 100;
      var hpKwh = demand * KWH_PER_MMBTU / cop;
      var hpCost = hpKwh * elec / 100;
      var gasPerTherm = gas / THERMS_PER_MCF;
      var gasTherms = demand * 10 / af;
      var gasCost = gasTherms * gasPerTherm;
      var diff = gasCost - hpCost;

      txt('hpHeadline', money0(hpCost) + ' / yr');
      if (Math.abs(diff) < 1) {
        txt('hpSubline', 'Gas furnace: ' + money0(gasCost) + '/yr — essentially a tie.');
      } else if (diff > 0) {
        txt('hpSubline', 'Gas furnace: ' + money0(gasCost) + '/yr — heat pump is cheaper by ' + money0(diff) + '/yr.');
      } else {
        txt('hpSubline', 'Gas furnace: ' + money0(gasCost) + '/yr — gas furnace is cheaper by ' + money0(-diff) + '/yr.');
      }

      txt('hpTileCost', money0(hpCost));
      txt('hpTileKwh', nf0.format(hpKwh) + ' kWh/yr');
      txt('hpGasTileCost', money0(gasCost));
      txt('hpGasTileTherms', nf0.format(gasTherms) + ' therms/yr');
      txt('hpBreakeven', nf2.format((demand * KWH_PER_MMBTU * elec / 100) / gasCost));
      txt('hpPerMmbtu', money0(hpCost / demand));
      txt('hpPerMmbtuGas', 'Gas: ' + money0(gasCost / demand) + ' / MMBtu');

      txt('hpStatElec', nf2.format(elec) + ' ¢/kWh');
      txt('hpStatGas', '$' + nf2.format(gas) + '/Mcf = $' + nf2.format(gasPerTherm) + '/therm');
      txt('hpStatHp', money0(hpCost) + '/yr (' + nf0.format(hpKwh) + ' kWh)');
      txt('hpStatGasCost', money0(gasCost) + '/yr (' + nf0.format(gasTherms) + ' therms)');
      txt('hpStatDiff', diff > 0 ? 'Heat pump saves ' + money0(diff) + '/yr' : (diff < 0 ? 'Gas furnace saves ' + money0(-diff) + '/yr' : 'Tie'));
      txt('hpStatCop', nf2.format(cop));
      txt('hpStatAfue', pct(afue) + '%');
      txt('hpHspfOut', nf1.format(cop * 3.412));

      txt('hpOtherCop', pct(cop));
      txt('hpOtherAfue1', pct(afue));
      txt('hpOtherAfue2', pct(afue));
      txt('hpOtherAfue3', pct(afue));
      txt('hpOtherHpQty', nf0.format(hpKwh) + ' kWh');
      txt('hpOtherHpCost', money0(hpCost));
      txt('hpOtherGasQty', nf0.format(gasTherms) + ' therms');
      txt('hpOtherGasCost', money0(gasCost));

      var missing = [];
      if (s.propane === null || s.propane === undefined) {
        txt('hpOtherPropQty', '—'); txt('hpOtherPropCost', '—'); missing.push('propane');
      } else {
        var propGal = demand * 1000000 / (PROPANE_BTU_PER_GAL * af);
        txt('hpOtherPropQty', nf0.format(propGal) + ' gal');
        txt('hpOtherPropCost', money0(propGal * s.propane));
      }
      if (s.oil === null || s.oil === undefined) {
        txt('hpOtherOilQty', '—'); txt('hpOtherOilCost', '—'); missing.push('heating oil');
      } else {
        var oilGal = demand * 1000000 / (OIL_BTU_PER_GAL * af);
        txt('hpOtherOilQty', nf0.format(oilGal) + ' gal');
        txt('hpOtherOilCost', money0(oilGal * s.oil));
      }
      var base = 'Propane and heating oil use the same AFUE you entered and the EIA state prices for the week of December 21, 2026 where published.';
      if (s.propane === null && s.oil === null && stateSel.value !== 'US') {
        base += ' EIA does not publish ' + missing.join(' or ') + ' prices for ' + s.name + ' — select “U.S. average” to see national figures, or enter your local price.';
      } else if (missing.length) {
        base += ' Not published for ' + s.name + ': ' + missing.join(' and ') + '.';
      }
      txt('hpOtherNote', base);
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('hpElec').value = nf2.format(s.elec);
      if (s.gas !== null && s.gas !== undefined) {
        $('hpGas').value = nf2.format(s.gas);
        txt('hpPriceNote', s.name + ': EIA October 2026 electricity and September 2026 natural gas averages. Natural gas converts at 10.37 therms per Mcf.');
      } else {
        $('hpGas').value = nf2.format(DATA.us.gas);
        txt('hpPriceNote', s.name + ': EIA did not publish a September 2026 residential gas price for this state, so the U.S. average $26.05/Mcf is loaded. Replace it with your local rate.');
      }
      compute();
    }

    stateSel.addEventListener('change', applyState);
    ['hpElec', 'hpGas', 'hpDemand', 'hpCop', 'hpAfue'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    applyState();
    var v;
    if ((v = numParam(params, 'elec', 1, 100)) !== null) { $('hpElec').value = v; }
    if ((v = numParam(params, 'gas', 0.1, 200)) !== null) { $('hpGas').value = v; }
    if ((v = numParam(params, 'demand', 1, 300)) !== null) { $('hpDemand').value = v; }
    if ((v = numParam(params, 'cop', 0.5, 6)) !== null) { $('hpCop').value = v; }
    if ((v = numParam(params, 'afue', 1, 100)) !== null) { $('hpAfue').value = v; }
    ready = true;
    compute();
  }

  /* ============================================================
     2. Tankless Water Heater Sizing
     ============================================================ */
  function initTL() {
    var stateSel = $('tlState');
    if (!stateSel) { return; }
    fillStates(stateSel, 'U.S. — enter manually (50°F default)');
    var params = readParams();
    var ready = false;
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }

    var fixtures = ['shower', 'tub', 'kitchen', 'bath', 'dish', 'washer'];
    var fuelSel = $('tlFuel');
    var voltageSel = $('tlVoltage');
    var voltageField = $('tlVoltageField');

    function writeUrl() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var fuel = fuelSel ? fuelSel.value : 'gas';
      var voltage = voltageSel ? parseFloat(voltageSel.value) : 240;
      var baseInlet = (code !== 'US' && s.gw !== null && s.gw !== undefined) ? s.gw : 50;
      var baseEff = fuel === 'electric' ? 99 : 93;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (fuel !== 'gas') { out.fuel = fuel; }
      if (differ(val('tlInlet'), baseInlet)) { out.inlet = plainNum(val('tlInlet')); }
      if (differ(val('tlOutlet'), htmlDefault('tlOutlet'))) { out.outlet = plainNum(val('tlOutlet')); }
      if (differ(val('tlEff'), baseEff)) { out.eff = plainNum(val('tlEff')); }
      if (fuel === 'electric' && voltage !== 240) { out.voltage = String(voltage); }
      fixtures.forEach(function (k) {
        if (differ(val('tlQty-' + k), htmlDefault('tlQty-' + k))) { out['q_' + k] = plainNum(val('tlQty-' + k)); }
        if (differ(val('tlGpm-' + k), htmlDefault('tlGpm-' + k))) { out['g_' + k] = plainNum(val('tlGpm-' + k)); }
      });
      replaceQuery(out);
    }

    function gasClass(input) {
      var sizes = [120000, 140000, 160000, 180000, 199000];
      for (var i = 0; i < sizes.length; i++) {
        if (input <= sizes[i]) { return nf0.format(sizes[i]) + ' BTU/h class'; }
      }
      return 'above 199,000 BTU/h';
    }

    function compute() {
      var inlet = val('tlInlet');
      var outlet = val('tlOutlet');
      var eff = val('tlEff');
      var fuel = fuelSel ? fuelSel.value : 'gas';
      var voltage = voltageSel ? parseFloat(voltageSel.value) : 240;
      var gpm = 0;
      fixtures.forEach(function (k) {
        var q = val('tlQty-' + k);
        var f = val('tlGpm-' + k);
        if (isNum(q) && isNum(f) && q > 0 && f > 0) { gpm += q * f; }
      });

      var dt = outlet - inlet;
      if (!pos(gpm) || !pos(dt) || !pos(eff) || eff > 100) {
        txt('tlHeadline', '—');
        txt('tlSubline', !pos(gpm) ? 'Add at least one fixture running at the same time.' : 'Check the temperatures and efficiency above.');
        ['tlTileDt', 'tlTileDtSub', 'tlTileGpm', 'tlTileInput', 'tlTileInputSub', 'tlTileAlt', 'tlTileAltSub',
          'tlStatOutput', 'tlStatUnit', 'tlStatMaxGpm', 'tlStatShowers', 'tlStatGas', 'tlStatElec', 'tlStatFixtures'].forEach(function (id) {
          txt(id, '—');
        });
        updateChips();
        return;
      }

      var q = 500 * gpm * dt;                    // required heat output, BTU/h
      var gasInput = q / (eff / 100);            // at the efficiency entered above
      var gasInput93 = q / 0.93;                 // condensing reference (93%)
      var gasEff = (fuel === 'electric') ? 93 : eff;
      var gasUnitInput = (fuel === 'electric') ? gasInput93 : gasInput;
      var unitClass = gasClass(gasUnitInput);    // same efficiency basis for tile and stats
      var elecKw = q / 3412.14 / 0.99;
      var amps = elecKw * 1000 / voltage;
      var gpmMax = 199000 * (gasEff / 100) / (500 * dt);
      var showers = gpmMax / 2.0;

      txt('tlHeadline', nf0.format(q) + ' BTU/h');
      txt('tlSubline', 'at ' + nf1.format(gpm) + ' GPM and ' + anWord(nf0.format(dt)) + ' ' + nf0.format(dt) + '°F rise (' + nf0.format(inlet) + '°F → ' + nf0.format(outlet) + '°F)');
      txt('tlTileDt', nf0.format(dt) + '°F');
      txt('tlTileDtSub', nf0.format(outlet) + ' − ' + nf0.format(inlet));
      txt('tlTileGpm', nf1.format(gpm) + ' GPM');

      if (fuel === 'electric') {
        txt('tlTileInputLabel', 'Electric power needed');
        txt('tlTileInput', nf1.format(elecKw) + ' kW');
        txt('tlTileInputSub', '≈ ' + Math.ceil(amps) + ' A at ' + voltage + ' V');
        txt('tlTileAltLabel', 'Gas equivalent (93%)');
        txt('tlTileAlt', nf0.format(gasInput93) + ' BTU/h');
        txt('tlTileAltSub', unitClass);
      } else {
        txt('tlTileInputLabel', 'Gas input needed');
        txt('tlTileInput', nf0.format(gasInput) + ' BTU/h');
        txt('tlTileInputSub', 'at ' + nf0.format(eff) + '% efficiency · ' + gasClass(gasInput));
        txt('tlTileAltLabel', 'Electric equivalent');
        txt('tlTileAlt', nf1.format(elecKw) + ' kW');
        txt('tlTileAltSub', '≈ ' + Math.ceil(amps) + ' A at ' + voltage + ' V');
      }

      txt('tlStatOutput', nf0.format(q) + ' BTU/h');
      txt('tlStatUnit', unitClass);
      txt('tlStatUnitLabel', fuel === 'electric'
        ? 'Gas equivalent size class (93% condensing reference)'
        : 'Suggested gas unit size (round up, at ' + nf0.format(eff) + '% efficiency)');
      txt('tlStatMaxGpmLabel', '199,000 BTU/h gas unit at ' + nf0.format(gasEff) + '% delivers at this rise');
      txt('tlStatMaxGpm', nf2.format(gpmMax) + ' GPM');
      txt('tlStatShowers', '≈ ' + nf1.format(showers) + ' showers');
      txt('tlStatGasLabel', fuel === 'electric'
        ? 'Gas equivalent at 93% efficiency'
        : 'Gas input at ' + nf0.format(eff) + '% efficiency');
      txt('tlStatGas', nf0.format(gasUnitInput) + ' BTU/h');
      txt('tlStatElec', nf1.format(elecKw) + ' kW · ' + Math.ceil(amps) + ' A at ' + voltage + ' V');
      txt('tlStatFixtures', nf1.format(gpm) + ' GPM');

      var warnBox = $('tlWarnBox');
      if (warnBox) {
        if (fuel === 'gas' && gasInput > 199000) {
          warnBox.innerHTML = '<p><strong>Larger than a single residential tankless unit</strong>Your required gas input is ' + nf0.format(gasInput) +
            ' BTU/h at ' + nf0.format(eff) + '% efficiency, above the largest common residential model (199,000 BTU/h). Reduce the number of simultaneous fixtures, use a storage buffer tank, or install two units in a cascade. Confirm the design with a licensed plumber.</p>';
        } else if (fuel === 'electric' && amps > 200) {
          warnBox.innerHTML = '<p><strong>Check your electrical service</strong>This load needs ' + nf1.format(elecKw) + ' kW, about ' + Math.ceil(amps) + ' A at ' + voltage +
            ' V. A typical 200 A residential panel rarely has room for that much dedicated load — get a load calculation and a written quote from a licensed electrician before buying.</p>';
        } else {
          warnBox.innerHTML = '<p><strong>Before you buy</strong>Check the unit\'s flow-vs-temperature-rise chart at your exact ΔT, confirm your gas line size, venting, and electrical needs with a licensed plumber or electrician, and note that most tankless heaters need about 0.5 GPM to activate.</p>';
        }
      }
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function isNum(n) { return typeof n === 'number' && isFinite(n); }

    function applyState() {
      var code = stateSel.value;
      var s = stateEntry(code);
      if (code !== 'US' && s.gw !== null && s.gw !== undefined) {
        $('tlInlet').value = s.gw;
        txt('tlGwNote', s.name + ': winter-leaning groundwater preset ' + s.gw + '°F (Rinnai/EPA shallow groundwater map, colder end of range). Actual inlet temperature varies — measure your own cold tap in winter if you can.');
      } else {
        $('tlInlet').value = 50;
        txt('tlGwNote', 'No state preset selected: 50°F is a common conservative assumption. Measure your own cold tap in the coldest month after it runs for a minute; 120°F is the standard target for most uses.');
      }
      compute();
    }

    function applyFuel() {
      var fuel = fuelSel ? fuelSel.value : 'gas';
      if (fuel === 'electric') {
        $('tlEff').value = 99;
        if (voltageField) { voltageField.hidden = false; }
        txt('tlEffNote', 'Electric tankless units are about 99% efficient, but they draw a lot of power — check the kW and amps result and your electrical service with a licensed electrician.');
      } else {
        $('tlEff').value = 93;
        if (voltageField) { voltageField.hidden = true; }
        txt('tlEffNote', 'Gas: about 93% for a condensing tankless unit, 82% for non-condensing. Electric tankless units are about 99% efficient.');
      }
      compute();
    }

    stateSel.addEventListener('change', applyState);
    if (fuelSel) { fuelSel.addEventListener('change', applyFuel); }
    if (voltageSel) { voltageSel.addEventListener('change', compute); }
    ['tlInlet', 'tlOutlet', 'tlEff'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    fixtures.forEach(function (k) {
      ['tlQty-' + k, 'tlGpm-' + k].forEach(function (id) {
        var el = $(id);
        if (el) { el.addEventListener('input', compute); }
      });
    });
    applyState();
    var p = params;
    var v;
    var f = selectedParam(p, 'fuel', ['gas', 'electric']);
    if (f && fuelSel) { fuelSel.value = f; }
    applyFuel();
    var vt = selectedParam(p, 'voltage', ['120', '208', '240']);
    if (vt && voltageSel) { voltageSel.value = vt; }
    applyState();
    if ((v = numParam(p, 'inlet', 32, 90)) !== null) { $('tlInlet').value = v; }
    if ((v = numParam(p, 'outlet', 90, 160)) !== null) { $('tlOutlet').value = v; }
    if ((v = numParam(p, 'eff', 50, 100)) !== null) { $('tlEff').value = v; }
    fixtures.forEach(function (k) {
      var qv = numParam(p, 'q_' + k, 0, 10);
      var gv = numParam(p, 'g_' + k, 0, 15);
      if (qv !== null) { $('tlQty-' + k).value = qv; }
      if (gv !== null) { $('tlGpm-' + k).value = gv; }
    });
    ready = true;
    compute();
  }

  /* ============================================================
     3. Heat Pump Water Heater vs Gas Tank
     ============================================================ */
  function initWH() {
    var stateSel = $('whState');
    if (!stateSel) { return; }
    fillStates(stateSel);
    var params = readParams();
    var ready = false;
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function writeUrl() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var baseGas = (s.gas !== null && s.gas !== undefined) ? s.gas : DATA.us.gas;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (differ(val('whElec'), s.elec)) { out.elec = plainNum(val('whElec')); }
      if (differ(val('whGas'), baseGas)) { out.gas = plainNum(val('whGas')); }
      if (differ(val('whGallons'), htmlDefault('whGallons'))) { out.gal = plainNum(val('whGallons')); }
      if (differ(val('whInlet'), htmlDefault('whInlet'))) { out.inlet = plainNum(val('whInlet')); }
      if (differ(val('whOutlet'), htmlDefault('whOutlet'))) { out.outlet = plainNum(val('whOutlet')); }
      if (differ(val('whHpwhUef'), htmlDefault('whHpwhUef'))) { out.hpuef = plainNum(val('whHpwhUef')); }
      if (differ(val('whGasUef'), htmlDefault('whGasUef'))) { out.gasuef = plainNum(val('whGasUef')); }
      if (differ(val('whHpwhCost'), htmlDefault('whHpwhCost'))) { out.hpcost = plainNum(val('whHpwhCost')); }
      if (differ(val('whGasCost'), htmlDefault('whGasCost'))) { out.gascost = plainNum(val('whGasCost')); }
      var reb = val('whRebate');
      if (isNum(reb) && differ(reb, htmlDefault('whRebate'))) { out.rebate = plainNum(reb); }
      replaceQuery(out);
    }

    function compute() {
      var s = stateEntry(stateSel.value);
      var elec = val('whElec');
      var gas = val('whGas');
      var gallons = val('whGallons');
      var inlet = val('whInlet');
      var outlet = val('whOutlet');
      var hpUef = val('whHpwhUef');
      var gasUef = val('whGasUef');
      var hpInst = val('whHpwhCost');
      var gasInst = val('whGasCost');
      var rebate = val('whRebate');
      if (!isNum(rebate) || rebate < 0) { rebate = 0; }
      var dt = outlet - inlet;

      txt('whDtOut', pos(dt) ? nf0.format(dt) + '°F' : '—');

      if (!pos(elec) || !pos(gas) || !pos(gallons) || !pos(dt) || !pos(hpUef) || !pos(gasUef) || !pos(hpInst) || !pos(gasInst)) {
        ['whHeadline', 'whTileHpCost', 'whTileHpKwh', 'whTileGasCost', 'whTileGasTherms', 'whTileSavings',
          'whTileSavingsSub', 'whTilePayback', 'whTilePaybackSub', 'whStatDt', 'whStatHeat', 'whStatHp',
          'whStatGas', 'whStatResist', 'whStatTankless', 'whStatTherm', 'whStatPremium', 'whStat10yr',
          'whStatHpUef', 'whStatGasUef'].forEach(function (id) { txt(id, '—'); });
        txt('whSubline', 'Enter positive values above.');
        updateChips();
        return;
      }

      var heatBtu = gallons * WATER_LB_PER_GAL * dt * 365;
      var heatMmbtu = heatBtu / 1000000;
      var hpKwh = heatBtu / 3412.14 / hpUef;
      var hpCost = hpKwh * elec / 100;
      var gasPerTherm = gas / THERMS_PER_MCF;
      var gasTherms = heatBtu / BPTU_PER_THERM / gasUef;
      var gasCost = gasTherms * gasPerTherm;
      var savings = gasCost - hpCost;
      var premium = hpInst - gasInst - rebate;
      var resistKwh = heatBtu / 3412.14 / 0.93;
      var resistCost = resistKwh * elec / 100;
      var tanklessTherms = heatBtu / BPTU_PER_THERM / 0.95;
      var tanklessCost = tanklessTherms * gasPerTherm;

      txt('whHeadline', money0(hpCost) + ' / yr');
      if (savings > 0) {
        txt('whSubline', 'Gas tank: ' + money0(gasCost) + '/yr — heat pump water heater is cheaper by ' + money0(savings) + '/yr.');
      } else if (savings < 0) {
        txt('whSubline', 'Gas tank: ' + money0(gasCost) + '/yr — gas tank is cheaper by ' + money0(-savings) + '/yr.');
      } else {
        txt('whSubline', 'Gas tank: ' + money0(gasCost) + '/yr — a tie.');
      }

      txt('whTileHpCost', money0(hpCost));
      txt('whTileHpKwh', nf0.format(hpKwh) + ' kWh/yr');
      txt('whTileGasCost', money0(gasCost));
      txt('whTileGasTherms', nf1.format(gasTherms) + ' therms/yr');
      txt('whTileSavings', savings >= 0 ? money0(savings) : '−' + money0(-savings));
      txt('whTileSavingsSub', savings >= 0 ? 'heat pump cheaper per year' : 'gas tank cheaper per year');

      if (savings <= 0) {
        txt('whTilePayback', '—');
        txt('whTilePaybackSub', 'no operating savings to recover a premium');
      } else if (premium <= 0) {
        txt('whTilePayback', '0 yrs');
        txt('whTilePaybackSub', 'no upfront premium after rebates');
      } else {
        txt('whTilePayback', nf1.format(premium / savings) + ' yrs');
        txt('whTilePaybackSub', 'after ' + money0(premium) + ' premium');
      }

      txt('whStatDt', nf0.format(dt) + '°F (' + nf0.format(inlet) + '°F → ' + nf0.format(outlet) + '°F)');
      txt('whStatHeat', nf2.format(heatMmbtu) + ' MMBtu');
      txt('whStatHp', nf0.format(hpKwh) + ' kWh · ' + money0(hpCost) + '/yr');
      txt('whStatGas', nf1.format(gasTherms) + ' therms · ' + money0(gasCost) + '/yr');
      txt('whStatResist', nf0.format(resistKwh) + ' kWh · ' + money0(resistCost) + '/yr');
      txt('whStatTankless', nf1.format(tanklessTherms) + ' therms · ' + money0(tanklessCost) + '/yr');
      txt('whStatTherm', '$' + nf2.format(gasPerTherm) + ' / therm');
      txt('whStatPremium', money0(premium));
      txt('whStat10yr', 'HPWH ' + money0(hpInst - rebate + 10 * hpCost) + ' · Gas ' + money0(gasInst + 10 * gasCost));
      txt('whStatHpUef', pct(hpUef));
      txt('whStatGasUef', pct(gasUef));
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function isNum(n) { return typeof n === 'number' && isFinite(n); }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('whElec').value = nf2.format(s.elec);
      if (s.gas !== null && s.gas !== undefined) {
        $('whGas').value = nf2.format(s.gas);
        txt('whPriceNote', s.name + ': EIA October 2026 electricity and September 2026 natural gas averages. $' + nf2.format(s.gas) + '/Mcf = $' + nf2.format(s.gas / THERMS_PER_MCF) + ' per therm (10.37 therms per Mcf).');
      } else {
        $('whGas').value = nf2.format(DATA.us.gas);
        txt('whPriceNote', s.name + ': EIA did not publish a September 2026 residential gas price for this state, so the U.S. average $26.05/Mcf is loaded. Replace it with your local rate.');
      }
      compute();
    }

    stateSel.addEventListener('change', applyState);
    ['whElec', 'whGas', 'whGallons', 'whInlet', 'whOutlet', 'whHpwhUef', 'whGasUef',
      'whHpwhCost', 'whGasCost', 'whRebate'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    applyState();
    var v;
    if ((v = numParam(params, 'elec', 1, 100)) !== null) { $('whElec').value = v; }
    if ((v = numParam(params, 'gas', 0.1, 200)) !== null) { $('whGas').value = v; }
    if ((v = numParam(params, 'gal', 1, 500)) !== null) { $('whGallons').value = v; }
    if ((v = numParam(params, 'inlet', 32, 90)) !== null) { $('whInlet').value = v; }
    if ((v = numParam(params, 'outlet', 90, 160)) !== null) { $('whOutlet').value = v; }
    if ((v = numParam(params, 'hpuef', 0.3, 5)) !== null) { $('whHpwhUef').value = v; }
    if ((v = numParam(params, 'gasuef', 0.3, 1.2)) !== null) { $('whGasUef').value = v; }
    if ((v = numParam(params, 'hpcost', 0, 50000)) !== null) { $('whHpwhCost').value = v; }
    if ((v = numParam(params, 'gascost', 0, 50000)) !== null) { $('whGasCost').value = v; }
    if ((v = numParam(params, 'rebate', 0, 50000)) !== null) { $('whRebate').value = v; }
    ready = true;
    compute();
  }

  /* ============================================================
     4. Heat Pump Water Heater in a Cold Garage (placement estimate)
        Estimate model from ORNL placement study (15 min COP slope:
        ~10% per 8 C / 14.4 F around 68 F) and NREL lab evaluation
        (heat pump locks out around 45 F; resistance elements only below).
     ============================================================ */
  function initCG() {
    var stateSel = $('cgState');
    if (!stateSel) { return; }
    fillStates(stateSel);
    var params = readParams();
    var ready = false;
    var RESIST_BELOW = 45;
    var COEFF = 0.10 / 14.4;
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function writeUrl() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var baseGas = (s.gas !== null && s.gas !== undefined) ? s.gas : DATA.us.gas;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (differ(val('cgElec'), s.elec)) { out.elec = plainNum(val('cgElec')); }
      if (differ(val('cgGas'), baseGas)) { out.gas = plainNum(val('cgGas')); }
      if (differ(val('cgAmbient'), htmlDefault('cgAmbient'))) { out.ambient = plainNum(val('cgAmbient')); }
      if (differ(val('cgGallons'), htmlDefault('cgGallons'))) { out.gal = plainNum(val('cgGallons')); }
      if (differ(val('cgUef'), htmlDefault('cgUef'))) { out.uef = plainNum(val('cgUef')); }
      if (differ(val('cgInlet'), htmlDefault('cgInlet'))) { out.inlet = plainNum(val('cgInlet')); }
      if (differ(val('cgOutlet'), htmlDefault('cgOutlet'))) { out.outlet = plainNum(val('cgOutlet')); }
      replaceQuery(out);
    }

    function effectiveUef(rated, ambient) {
      if (ambient < RESIST_BELOW) { return 1.0; }
      var f = 1 + COEFF * (ambient - 67.5);
      if (f < 0.4) { f = 0.4; }
      if (f > 1.35) { f = 1.35; }
      return rated * f;
    }

    function compute() {
      var elec = val('cgElec');
      var gas = val('cgGas');
      var gallons = val('cgGallons');
      var inlet = val('cgInlet');
      var outlet = val('cgOutlet');
      var uef = val('cgUef');
      var ambient = val('cgAmbient');
      var gasUef = 0.64;
      var dt = outlet - inlet;
      var zero = ['cgAdjustedUef', 'cgFactor', 'cgCost', 'cgCostSub', 'cgRatedCost', 'cgRatedSub',
        'cgExtraCost', 'cgExtraSub', 'cgGasCost', 'cgGasSub', 'cgDelta', 'cgDeltaSub', 'cgHeat', 'cgMode',
        'cgKwh', 'cgCostPerMmbtu'];
      if (!pos(elec) || !pos(gas) || !pos(gallons) || !pos(dt) || !pos(uef) || !pos(ambient) || uef > 6 || ambient > 100) {
        zero.forEach(function (id) { txt(id, '—'); });
        txt('cgHeadline', '—');
        txt('cgSubline', 'Enter positive values above.');
        updateChips();
        return;
      }
      var heatBtu = gallons * WATER_LB_PER_GAL * dt * 365;
      var adjUef = effectiveUef(uef, ambient);
      var ratedKwh = heatBtu / 3412.14 / uef;
      var ratedCost = ratedKwh * elec / 100;
      var adjKwh = heatBtu / 3412.14 / adjUef;
      var adjCost = adjKwh * elec / 100;
      var extra = adjCost - ratedCost;
      var gasTherms = heatBtu / BPTU_PER_THERM / gasUef;
      var gasPerTherm = gas / THERMS_PER_MCF;
      var gasCost = gasTherms * gasPerTherm;
      var diff = gasCost - adjCost;
      var resistance = ambient < RESIST_BELOW;

      txt('cgHeadline', money0(adjCost) + ' / yr');
      txt('cgSubline', resistance
        ? 'Resistance heat only below ' + RESIST_BELOW + '°F — heat pump locked out at ' + nf0.format(ambient) + '°F ambient.'
        : 'Heat pump running at ' + nf0.format(ambient) + '°F ambient: effective UEF about ' + nf2.format(adjUef) + ' (estimate).');
      txt('cgAdjustedUef', nf2.format(adjUef));
      txt('cgFactor', (Math.round(adjUef / uef * 1000) / 10) + '% of rated UEF');
      txt('cgCost', money0(adjCost) + ' / yr');
      txt('cgCostSub', nf0.format(adjKwh) + ' kWh/yr');
      txt('cgRatedCost', money0(ratedCost) + ' / yr');
      txt('cgRatedSub', nf0.format(ratedKwh) + ' kWh/yr at nameplate UEF ' + pct(uef));
      txt('cgExtraCost', Math.abs(extra) < 1 ? '$0' : ((extra > 0 ? '+' : '−') + money0(Math.abs(extra))) + ' / yr');
      txt('cgExtraSub', Math.abs(extra) < 1 ? 'about the same as the nameplate estimate' : (extra > 0 ? 'above the nameplate estimate' : 'below the nameplate estimate (warmer space)'));
      txt('cgGasCost', money0(gasCost) + ' / yr');
      txt('cgGasSub', 'gas tank at UEF ' + pct(gasUef) + ' (reference)');
      txt('cgDelta', diff >= 0 ? 'HPWH saves ' + money0(diff) + '/yr' : 'Gas tank saves ' + money0(-diff) + '/yr');
      txt('cgDeltaSub', diff >= 0 ? 'at ' + nf0.format(ambient) + '°F ambient' : 'gas tank is cheaper at ' + nf0.format(ambient) + '°F ambient');
      txt('cgHeat', nf2.format(heatBtu / 1000000) + ' MMBtu/yr');
      txt('cgMode', resistance ? 'Resistance only (COP ≈ 1.0)' : 'Heat pump + backup');
      txt('cgKwh', nf0.format(adjKwh) + ' kWh/yr');
      txt('cgCostPerMmbtu', money0(adjCost / (heatBtu / 1000000)) + ' / MMBtu');
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('cgElec').value = nf2.format(s.elec);
      if (s.gas !== null && s.gas !== undefined) {
        $('cgGas').value = nf2.format(s.gas);
        txt('cgPriceNote', s.name + ': EIA October 2026 electricity and September 2026 natural gas averages. Natural gas converts at 10.37 therms per Mcf.');
      } else {
        $('cgGas').value = nf2.format(DATA.us.gas);
        txt('cgPriceNote', s.name + ': EIA did not publish a September 2026 residential gas price for this state, so the U.S. average $26.05/Mcf is loaded. Replace it with your local rate.');
      }
      compute();
    }

    stateSel.addEventListener('change', applyState);
    ['cgElec', 'cgGas', 'cgGallons', 'cgInlet', 'cgOutlet', 'cgUef', 'cgAmbient'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    applyState();
    var v;
    if ((v = numParam(params, 'elec', 1, 100)) !== null) { $('cgElec').value = v; }
    if ((v = numParam(params, 'gas', 0.1, 200)) !== null) { $('cgGas').value = v; }
    if ((v = numParam(params, 'ambient', 20, 100)) !== null) { $('cgAmbient').value = v; }
    if ((v = numParam(params, 'gal', 1, 500)) !== null) { $('cgGallons').value = v; }
    if ((v = numParam(params, 'uef', 1, 5)) !== null) { $('cgUef').value = v; }
    if ((v = numParam(params, 'inlet', 32, 90)) !== null) { $('cgInlet').value = v; }
    if ((v = numParam(params, 'outlet', 90, 160)) !== null) { $('cgOutlet').value = v; }
    ready = true;
    compute();
  }

  /* ============================================================
     5. Thermostat 1 degree F setback savings (US)
        Rule of thumb: ~1% of the heating bill per 1 F of setback for 8 h
        (DOE Building America case study; NYSERDA worksheet; DOE Energy Saver:
        up to 10%/yr for a 7-10 F setback for 8 h). Estimates only.
     ============================================================ */
  function initTS() {
    var stateSel = $('tsState');
    if (!stateSel) { return; }
    fillStates(stateSel);
    var sysSel = $('tsSystem');
    var params = readParams();
    var ready = false;
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function writeUrl() {
      var code = stateSel.value;
      var sys = sysSel ? sysSel.value : 'gas80';
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (sys !== 'gas80') { out.system = sys; }
      if (differ(val('tsBill'), htmlDefault('tsBill'))) { out.bill = plainNum(val('tsBill')); }
      if (differ(val('tsDegrees'), htmlDefault('tsDegrees'))) { out.deg = plainNum(val('tsDegrees')); }
      if (differ(val('tsHours'), htmlDefault('tsHours'))) { out.hours = plainNum(val('tsHours')); }
      replaceQuery(out);
    }

    function estimatedBill(code, sys) {
      var s = stateEntry(code);
      var gas = (s.gas !== null && s.gas !== undefined) ? s.gas : DATA.us.gas;
      var prop = (s.propane !== null && s.propane !== undefined) ? s.propane : DATA.us.propane;
      var oil = (s.oil !== null && s.oil !== undefined) ? s.oil : DATA.us.oil;
      var demand = 40;
      if (sys === 'hp') { return demand * KWH_PER_MMBTU / 2.6 * s.elec / 100; }
      if (sys === 'electric') { return demand * KWH_PER_MMBTU / 1.0 * s.elec / 100; }
      var afue = sys === 'gas95' ? 0.95 : 0.80;
      if (sys === 'propane') { return demand * 1000000 / (PROPANE_BTU_PER_GAL * afue) * prop; }
      if (sys === 'oil') { return demand * 1000000 / (OIL_BTU_PER_GAL * afue) * oil; }
      return demand * 10 / afue * gas / THERMS_PER_MCF;
    }

    function compute() {
      var bill = val('tsBill');
      var deg = val('tsDegrees');
      var hours = val('tsHours');
      var zero = ['tsHeadline', 'tsSubline', 'tsTilePct', 'tsTilePctSub', 'tsTilePerDeg', 'tsTilePerDegSub',
        'tsTileMonthly', 'tsTileMonthlySub', 'tsTileNewBill', 'tsTileNewBillSub', 'tsStat710', 'tsStatPerDeg',
        'tsStatDaily', 'tsNote', 'tsPct']; 
      if (!pos(bill) || !pos(deg) || !pos(hours) || deg > 15 || hours > 24 || bill > 100000) {
        zero.forEach(function (id) { txt(id, '—'); });
        txt('tsSubline', 'Enter a heating bill, setback in °F (1–15), and hours per day (1–24).');
        updateChips();
        return;
      }
      var pctSave = Math.min(0.01 * deg * (hours / 8), 0.99);
      var annual = bill * pctSave;
      var perDeg = bill * 0.01 * (hours / 8);
      var monthly = annual / 6;
      txt('tsHeadline', money0(annual) + ' / yr');
      txt('tsSubline', 'About ' + pct(pctSave * 100) + '% of a ' + money0(bill) + ' annual heating bill for a ' + nf0.format(deg) + '°F setback, ' + nf0.format(hours) + ' hours a day.');
      txt('tsPct', pct(pctSave * 100) + '%');
      txt('tsTilePct', pct(pctSave * 100) + '%');
      txt('tsTilePctSub', '≈ 1% per °F per 8 hours');
      txt('tsTilePerDeg', money0(perDeg));
      txt('tsTilePerDegSub', 'per 1°F at ' + nf0.format(hours) + ' h/day');
      txt('tsTileMonthly', money0(monthly) + ' / mo');
      txt('tsTileMonthlySub', 'over a 6-month heating season');
      txt('tsTileNewBill', money0(bill - annual));
      txt('tsTileNewBillSub', 'new annual heating bill');
      txt('tsStat710', money0(bill * 0.07 * (hours / 8)) + ' – ' + money0(bill * 0.10 * (hours / 8)));
      txt('tsStatPerDeg', money0(perDeg) + ' per °F');
      txt('tsStatDaily', money0(annual / 12) + ' / mo averaged over 12 months');
      var note = 'Rule of thumb: about 1% of the heating bill for every 1°F of setback held for 8 hours (DOE Building America; NYSERDA). DOE Energy Saver puts the benchmark at up to 10% a year for a 7–10°F setback for 8 hours.';
      if (pctSave > 0.12) {
        note += ' Above about 10–12% (for example, more than 10°F for 8 hours, or a setback longer than 8 hours), recovery time and comfort make the linear rule less reliable — treat this as an upper-bound estimate.';
      }
      txt('tsNote', note);
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function applyState() {
      var sys = sysSel ? sysSel.value : 'gas80';
      var bill = estimatedBill(stateSel.value, sys);
      $('tsBill').value = Math.round(bill);
      var s = stateEntry(stateSel.value);
      txt('tsPriceNote', 'Estimated from ' + s.name + ' EIA prices (October 2026 electricity; September 2026 natural gas) for 40 MMBtu of delivered heat (' + (sys === 'hp' ? 'seasonal COP 2.6' : sys === 'electric' ? 'resistance COP 1.0' : sys === 'gas95' ? '95% AFUE' : sys === 'propane' ? 'propane, 80% AFUE' : sys === 'oil' ? 'heating oil, 80% AFUE' : '80% AFUE') + '). Replace it with your own annual heating bill if you know it.');
      compute();
    }

    stateSel.addEventListener('change', applyState);
    if (sysSel) { sysSel.addEventListener('change', applyState); }
    ['tsBill', 'tsDegrees', 'tsHours'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    applyState();
    var sys = selectedParam(params, 'system', ['gas80', 'gas95', 'hp', 'electric', 'propane', 'oil']);
    if (sys && sysSel) { sysSel.value = sys; }
    applyState();
    var v;
    if ((v = numParam(params, 'bill', 1, 100000)) !== null) { $('tsBill').value = v; }
    if ((v = numParam(params, 'deg', 1, 15)) !== null) { $('tsDegrees').value = v; }
    if ((v = numParam(params, 'hours', 1, 24)) !== null) { $('tsHours').value = v; }
    ready = true;
    compute();
  }

  /* ============================================================
     6. Groundwater temperature by state (Rinnai map ranges)
     ============================================================ */
  function initGW() {
    var stateSel = $('gwState');
    if (!stateSel) { return; }
    fillStates(stateSel, 'U.S. average — 50°F default');
    var params = readParams();
    var ready = false;
    var ranges = DATA.gwRanges || {};
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function writeUrl() {
      var code = stateSel.value;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (differ(val('gwFlow'), htmlDefault('gwFlow'))) { out.flow = plainNum(val('gwFlow')); }
      if (differ(val('gwOutlet'), htmlDefault('gwOutlet'))) { out.outlet = plainNum(val('gwOutlet')); }
      replaceQuery(out);
    }

    function gasClass(input) {
      var sizes = [120000, 140000, 160000, 180000, 199000];
      for (var i = 0; i < sizes.length; i++) {
        if (input <= sizes[i]) { return nf0.format(sizes[i]) + ' BTU/h class'; }
      }
      return 'above 199,000 BTU/h';
    }

    function compute() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var flow = val('gwFlow');
      var outlet = val('gwOutlet');
      var preset = (code !== 'US' && s.gw !== null && s.gw !== undefined) ? s.gw : 50;
      var rng = ranges[code];
      var rangeTxt = rng ? (rng[0] === rng[1] ? rng[0] + '°F' : rng[0] + '–' + rng[1] + '°F') : 'U.S. average — measure your own tap';
      var dt = outlet - preset;
      if (!pos(flow) || !pos(dt)) {
        ['gwHeadline', 'gwSubline', 'gwDt', 'gwTileGas', 'gwTileGasSub', 'gwTileElec', 'gwTileElecSub',
          'gwTileMax', 'gwTileMaxSub', 'gwStatShowers', 'gwStatUnit'].forEach(function (id) { txt(id, '—'); });
        return;
      }
      var q = 500 * flow * dt;
      var gasIn = q / 0.93;
      var cls = gasClass(gasIn);
      var elecKw = q / 3412.14 / 0.99;
      var amps = elecKw * 1000 / 240;
      var gasGpm = 199000 * 0.93 / (500 * dt);
      txt('gwRange', rangeTxt);
      txt('gwPreset', nf0.format(preset) + '°F');
      txt('gwDt', nf0.format(dt) + '°F');
      txt('gwHeadline', nf0.format(q) + ' BTU/h');
      txt('gwSubline', nf1.format(flow) + ' GPM at ' + anWord(nf0.format(dt)) + ' ' + nf0.format(dt) + '°F rise (' + nf0.format(preset) + '°F → ' + nf0.format(outlet) + '°F).');
      txt('gwTileGas', nf0.format(gasIn) + ' BTU/h');
      txt('gwTileGasSub', 'at 93% efficiency · ' + cls);
      txt('gwTileElec', nf1.format(elecKw) + ' kW');
      txt('gwTileElecSub', '≈ ' + Math.ceil(amps) + ' A at 240 V');
      txt('gwTileMax', nf2.format(gasGpm) + ' GPM');
      txt('gwTileMaxSub', 'from a 199,000 BTU/h gas unit at 93%');
      txt('gwStatShowers', '≈ ' + nf1.format(gasGpm / 2.0) + ' showers at 2.0 GPM');
      txt('gwStatUnit', cls);
      txt('gwStatFlow', nf1.format(flow) + ' GPM');
      txt('gwStatSource', code === 'US'
        ? 'U.S. average: enter your own winter cold-tap temperature or pick a state for the Rinnai map range.'
        : s.name + ': Rinnai map range ' + rangeTxt + '; the colder end (' + nf0.format(preset) + '°F) is used as the winter sizing preset.');
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    stateSel.addEventListener('change', compute);
    ['gwFlow', 'gwOutlet'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    compute();
    var v;
    if ((v = numParam(params, 'flow', 0.5, 15)) !== null) { $('gwFlow').value = v; }
    if ((v = numParam(params, 'outlet', 90, 160)) !== null) { $('gwOutlet').value = v; }
    ready = true;
    compute();
  }

  /* ============================================================
     7. Dual-fuel switchover (crossover) temperature
        Break-even COP = electricity $/kWh × 293.07 ÷ backup $/MMBtu.
        COP(T) is a user-editable straight line between COP at 47°F and
        COP at 5°F (inputs copied from the unit's AHRI/NEEP data).
        Economic crossover only — not the capacity balance point.
     ============================================================ */
  function initDF() {
    var stateSel = $('dfState');
    if (!stateSel) { return; }
    fillStates(stateSel);
    var fuelSel = $('dfFuel');
    var params = readParams();
    var ready = false;
    var FUELS = {
      gas: { label: 'Natural gas price', unit: '$/Mcf', short: 'Mcf', name: 'natural gas', win: 'Gas furnace', btu: 0 },
      propane: { label: 'Propane price', unit: '$/gal', short: 'gal', name: 'propane', win: 'Propane furnace', btu: PROPANE_BTU_PER_GAL },
      oil: { label: 'Heating oil price', unit: '$/gal', short: 'gal', name: 'heating oil', win: 'Oil furnace', btu: OIL_BTU_PER_GAL }
    };
    function fuelKey() { var f = fuelSel ? fuelSel.value : 'gas'; return FUELS[f] ? f : 'gas'; }
    function fuelInfo() { return FUELS[fuelKey()]; }
    function statePrice(code, fk) {
      var s = stateEntry(code);
      var v = s[fk];
      if (v !== null && v !== undefined) { return { v: v, missing: false, name: s.name }; }
      return { v: DATA.us[fk], missing: true, name: s.name };
    }
    function fuelMmbtuInput(fk, price) {
      if (fk === 'gas') { return price * 10 / THERMS_PER_MCF; }
      return price * 1000000 / FUELS[fk].btu;
    }
    function copAt(t, c5, c47) { return c5 + (c47 - c5) * (t - 5) / 42; }
    function htmlDefault(id) { var el = $(id); return el ? parseFloat(el.defaultValue) : NaN; }
    function plainNum3(n) { return String(Math.round(n * 1000) / 1000); }

    function writeUrl() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var fk = fuelKey();
      var base = statePrice(code, fk).v;
      var out = {};
      if (code !== pageDefaultCode(stateSel)) { out.state = code; }
      if (differ(val('dfElec'), s.elec)) { out.elec = plainNum(val('dfElec')); }
      if (fk !== 'gas') { out.fuel = fk; }
      if (differ(val('dfPrice'), base)) { out.price = plainNum3(val('dfPrice')); }
      if (differ(val('dfAfue'), htmlDefault('dfAfue'))) { out.afue = plainNum(val('dfAfue')); }
      if (differ(val('dfCop47'), htmlDefault('dfCop47'))) { out.cop47 = plainNum(val('dfCop47')); }
      if (differ(val('dfCop5'), htmlDefault('dfCop5'))) { out.cop5 = plainNum(val('dfCop5')); }
      if (differ(val('dfDemand'), htmlDefault('dfDemand'))) { out.demand = plainNum(val('dfDemand')); }
      if (differ(val('dfShare'), htmlDefault('dfShare'))) { out.share = plainNum(val('dfShare')); }
      replaceQuery(out);
    }

    function compute() {
      var code = stateSel.value;
      var s = stateEntry(code);
      var fk = fuelKey();
      var info = FUELS[fk];
      var elec = val('dfElec');
      var price = val('dfPrice');
      var afue = val('dfAfue');
      var c47 = val('dfCop47');
      var c5 = val('dfCop5');
      var demand = val('dfDemand');
      var share = val('dfShare');
      var rows = [47, 32, 17, 5];
      var zero = ['dfHeadline', 'dfSubline', 'dfTileBe', 'dfTileBeSub', 'dfTileFurn', 'dfTileFurnSub',
        'dfTileHp47', 'dfTileHp47Sub', 'dfTileSavings', 'dfTileSavingsSub', 'dfStatElec', 'dfStatFuel',
        'dfStatFurn', 'dfStatBe', 'dfStatCross', 'dfStatCop', 'dfStatHpMmbtu', 'dfStatHpAvg', 'dfStatShare'];

      function zeroRows() {
        rows.forEach(function (t) {
          ['Cop', 'Hp', 'Furn', 'Win'].forEach(function (k) { txt('dfRow' + t + k, '—'); });
        });
      }

      if (!pos(elec) || !pos(price) || !pos(afue) || afue > 100 || !pos(c47) || !pos(c5) || c47 <= c5 ||
          !pos(demand) || demand > 300 || !(isFinite(share) && share >= 0 && share <= 100)) {
        zero.forEach(function (id) { txt(id, '—'); });
        zeroRows();
        txt('dfSubline', 'Enter positive prices, AFUE 1–100%, COP at 47°F above COP at 5°F, and a share between 0 and 100%.');
        updateChips();
        return;
      }

      var af = afue / 100;
      var inputMmbtu = fuelMmbtuInput(fk, price);
      var furn = inputMmbtu / af;
      var be = (elec / 100) * KWH_PER_MMBTU / furn;
      var tStar = 5 + 42 * (be - c5) / (c47 - c5);
      var mode = (be <= c5) ? 'below' : (be >= c47 ? 'above' : 'in');
      var low = mode === 'below' ? 5 : (mode === 'in' ? tStar : null);

      var copAvg = NaN;
      var savings = 0;
      if (low !== null) {
        var dEn = 65 * (47 - low) - (47 * 47 - low * low) / 2;
        var nEn = 32.5 * (47 * 47 - low * low) - (47 * 47 * 47 - low * low * low) / 3;
        var tBar = nEn / dEn;
        copAvg = copAt(tBar, c5, c47);
        var hpPart = demand * share / 100;
        var hpCost = hpPart * KWH_PER_MMBTU / copAvg * elec / 100;
        var bkCost = demand * (1 - share / 100) * furn;
        savings = demand * furn - hpCost - bkCost;
        if (savings < 0) { savings = 0; }
      }

      var crossTxt = mode === 'in' ? nf0.format(tStar) + '°F' : (mode === 'below' ? '≤ 5°F' : '≥ 47°F');
      txt('dfHeadline', crossTxt);
      if (mode === 'in') {
        txt('dfSubline', 'Heat pump cheaper above ' + nf0.format(tStar) + '°F; ' + info.name + ' furnace cheaper below it (break-even COP ' + nf2.format(be) + ').');
      } else if (mode === 'below') {
        txt('dfSubline', 'Break-even COP ' + nf2.format(be) + ' is below the ' + nf2.format(c5) + ' COP at 5°F — the heat pump costs less down to 5°F. Switch to backup only for capacity or below the unit\'s rated low temperature.');
      } else {
        txt('dfSubline', 'Break-even COP ' + nf2.format(be) + ' is above the ' + nf2.format(c47) + ' COP at 47°F — the ' + info.name + ' furnace costs less across 5–47°F.');
      }

      var hp47 = (elec / 100) * KWH_PER_MMBTU / c47;
      var hp5 = (elec / 100) * KWH_PER_MMBTU / c5;
      txt('dfTileBe', nf2.format(be));
      txt('dfTileBeSub', 'heat pump wins above this COP');
      txt('dfTileFurn', '$' + nf2.format(furn));
      txt('dfTileFurnSub', 'per MMBtu delivered · ' + pct(afue) + '% AFUE');
      txt('dfTileHp47', '$' + nf2.format(hp47));
      txt('dfTileHp47Sub', 'per MMBtu at 47°F · COP ' + nf2.format(c47));
      txt('dfTileSavings', '$' + nf0.format(savings) + ' / yr');
      txt('dfTileSavingsSub', mode === 'above'
        ? 'none — backup costs less at 5–47°F'
        : nf0.format(demand) + ' MMBtu × ' + pct(share) + '% on the heat pump');

      rows.forEach(function (t) {
        var cop = copAt(t, c5, c47);
        var hpc = (elec / 100) * KWH_PER_MMBTU / cop;
        txt('dfRow' + t + 'Cop', nf2.format(cop));
        txt('dfRow' + t + 'Hp', '$' + nf2.format(hpc));
        txt('dfRow' + t + 'Furn', '$' + nf2.format(furn));
        txt('dfRow' + t + 'Win', hpc < furn ? 'Heat pump' : info.win);
      });

      txt('dfStatElec', nf2.format(elec) + ' ¢/kWh');
      txt('dfStatFuel', '$' + nf2.format(price) + '/' + info.short + ' = $' + nf2.format(inputMmbtu) + ' / MMBtu burned');
      txt('dfStatFurn', '$' + nf2.format(furn) + ' / MMBtu delivered (' + pct(afue) + '% AFUE)');
      txt('dfStatBe', nf2.format(be));
      txt('dfStatCross', crossTxt);
      txt('dfStatCop', nf2.format(c47) + ' at 47°F → ' + nf2.format(c5) + ' at 5°F');
      txt('dfStatHpMmbtu', '$' + nf2.format(hp47) + ' at 47°F · $' + nf2.format(hp5) + ' at 5°F');
      txt('dfStatHpAvg', isFinite(copAvg) ? nf2.format(copAvg) + ' (load-weighted above ' + (mode === 'below' ? '5' : nf0.format(tStar)) + '°F)' : '—');
      txt('dfStatShare', pct(share) + '% · ' + nf0.format(demand) + ' MMBtu');

      var warnBox = $('dfWarnBox');
      if (warnBox) {
        var sp = statePrice(code, fk);
        if (sp.missing && code !== 'US') {
          warnBox.innerHTML = '<p><strong>No ' + info.name + ' price for ' + sp.name + '</strong>EIA does not publish a residential ' + info.name +
            ' price for ' + sp.name + ', so the U.S. average $' + nf2.format(sp.v) + ' ' + info.unit +
            ' is loaded. Enter your supplier\'s price for a local answer.</p>';
        } else if (mode === 'above') {
          warnBox.innerHTML = '<p><strong>Backup wins at every temperature on this curve</strong>With these prices and COP curve the backup furnace is cheaper from 5°F to 47°F. Re-check the unit\'s COP at 47°F and your delivered fuel price; if both are right, a heat pump will not cut your heating bill on cost alone. Confirm capacity at your design temperature with a licensed contractor.</p>';
        } else {
          warnBox.innerHTML = '<p><strong>Before you set the switchover</strong>This is an economic crossover — the outdoor temperature where cost per MMBtu of delivered heat ties. It ignores heat pump capacity, auxiliary resistance heat, defrost, comfort during recovery, time-of-use rates, equipment cost, and rebates or tax credits. Compare it with the thermal balance point and get written quotes from licensed HVAC contractors. Results are planning estimates, not a quote or professional advice.</p>';
        }
      }
      updateChips();
      if (ready) { scheduleUrlWrite(writeUrl); }
    }

    function applyFuelPrice() {
      var code = stateSel.value;
      var fk = fuelKey();
      var info = FUELS[fk];
      var sp = statePrice(code, fk);
      txt('dfPriceLabel', info.label);
      txt('dfPriceUnit', info.unit);
      $('dfPrice').value = String(sp.v);
      var period = fk === 'gas'
        ? 'September 2026 natural gas average (released Nov 30, 2026), converted at 10.37 therms per Mcf'
        : 'week of December 21, 2026 ' + info.name + ' average (released Dec 23, 2026), taxes excluded';
      if (sp.missing && code !== 'US') {
        txt('dfPriceNote', sp.name + ': EIA does not publish a residential ' + info.name + ' price for this state, so the U.S. average $' + nf2.format(sp.v) + ' ' + info.unit + ' is loaded. Replace it with your local price.');
      } else {
        txt('dfPriceNote', (code === 'US' ? 'U.S. average' : sp.name) + ': EIA ' + period + '.');
      }
      compute();
    }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('dfElec').value = nf2.format(s.elec);
      applyFuelPrice();
    }

    stateSel.addEventListener('change', applyState);
    if (fuelSel) { fuelSel.addEventListener('change', applyFuelPrice); }
    ['dfElec', 'dfPrice', 'dfAfue', 'dfCop47', 'dfCop5', 'dfDemand', 'dfShare'].forEach(function (id) {
      var el = $(id);
      if (el) { el.addEventListener('input', compute); }
    });
    applyState();
    var p = params;
    var v;
    var f = selectedParam(p, 'fuel', ['gas', 'propane', 'oil']);
    if (f && fuelSel) { fuelSel.value = f; applyFuelPrice(); }
    if ((v = numParam(p, 'elec', 1, 100)) !== null) { $('dfElec').value = v; }
    if ((v = numParam(p, 'price', 0.01, 500)) !== null) { $('dfPrice').value = v; }
    if ((v = numParam(p, 'afue', 1, 100)) !== null) { $('dfAfue').value = v; }
    if ((v = numParam(p, 'cop47', 0.5, 10)) !== null) { $('dfCop47').value = v; }
    if ((v = numParam(p, 'cop5', 0.5, 10)) !== null) { $('dfCop5').value = v; }
    if ((v = numParam(p, 'demand', 1, 300)) !== null) { $('dfDemand').value = v; }
    if ((v = numParam(p, 'share', 0, 100)) !== null) { $('dfShare').value = v; }
    ready = true;
    compute();
  }

  function boot() {
    initHP();
    initTL();
    initWH();
    initCG();
    initTS();
    initGW();
    initDF();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
