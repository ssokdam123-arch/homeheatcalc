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

  function initialCode(select) {
    var code = select.getAttribute ? select.getAttribute('data-default-state') : null;
    var search = (window.location && window.location.search) ? window.location.search : '';
    var m = /[?&]state=([A-Za-z]{2})(?:&|$)/.exec(search);
    if (m) { code = m[1]; }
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
      var base = 'Propane and heating oil use the same AFUE you entered and EIA state prices for the week of December 14, 2026 where published.';
      if (s.propane === null && s.oil === null && stateSel.value !== 'US') {
        base += ' EIA does not publish ' + missing.join(' or ') + ' prices for ' + s.name + ' — select “U.S. average” to see national figures, or enter your local price.';
      } else if (missing.length) {
        base += ' Not published for ' + s.name + ': ' + missing.join(' and ') + '.';
      }
      txt('hpOtherNote', base);
      updateChips();
    }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('hpElec').value = nf2.format(s.elec);
      if (s.gas !== null && s.gas !== undefined) {
        $('hpGas').value = nf2.format(s.gas);
        txt('hpPriceNote', s.name + ': EIA September 2026 residential averages. Natural gas converts at 10.37 therms per Mcf.');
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
  }

  /* ============================================================
     2. Tankless Water Heater Sizing
     ============================================================ */
  function initTL() {
    var stateSel = $('tlState');
    if (!stateSel) { return; }
    fillStates(stateSel, 'U.S. — enter manually (50°F default)');

    var fixtures = ['shower', 'tub', 'kitchen', 'bath', 'dish', 'washer'];
    var fuelSel = $('tlFuel');
    var voltageSel = $('tlVoltage');
    var voltageField = $('tlVoltageField');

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
      var gasInput = q / (eff / 100);            // at entered gas efficiency
      var gasInput93 = q / 0.93;
      var elecKw = q / 3412.14 / 0.99;
      var amps = elecKw * 1000 / voltage;
      var gpmMax = 199000 * 0.93 / (500 * dt);
      var showers = gpmMax / 2.0;
      var unitClass = gasClass(gasInput93);

      txt('tlHeadline', nf0.format(q) + ' BTU/h');
      txt('tlSubline', 'at ' + nf1.format(gpm) + ' GPM and a ' + nf0.format(dt) + '°F rise (' + nf0.format(inlet) + '°F → ' + nf0.format(outlet) + '°F)');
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
      txt('tlStatMaxGpm', nf2.format(gpmMax) + ' GPM');
      txt('tlStatShowers', '≈ ' + nf1.format(showers) + ' showers');
      txt('tlStatGas', nf0.format(gasInput93) + ' BTU/h');
      txt('tlStatElec', nf1.format(elecKw) + ' kW · ' + Math.ceil(amps) + ' A at ' + voltage + ' V');
      txt('tlStatFixtures', nf1.format(gpm) + ' GPM');

      var warnBox = $('tlWarnBox');
      if (warnBox) {
        if (gasInput93 > 199000) {
          warnBox.innerHTML = '<p><strong>Larger than a single residential tankless unit</strong>Your required gas input is ' + nf0.format(gasInput93) +
            ' BTU/h, above the largest common residential model (199,000 BTU/h). Reduce the number of simultaneous fixtures, use a storage buffer tank, or install two units in a cascade. Confirm the design with a licensed plumber.</p>';
        } else {
          warnBox.innerHTML = '<p><strong>Before you buy</strong>Check the unit\'s flow-vs-temperature-rise chart at your exact ΔT, confirm your gas line size, venting, and electrical needs with a licensed plumber or electrician, and note that most tankless heaters need about 0.5 GPM to activate.</p>';
        }
      }
      updateChips();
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
  }

  /* ============================================================
     3. Heat Pump Water Heater vs Gas Tank
     ============================================================ */
  function initWH() {
    var stateSel = $('whState');
    if (!stateSel) { return; }
    fillStates(stateSel);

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
    }

    function isNum(n) { return typeof n === 'number' && isFinite(n); }

    function applyState() {
      var s = stateEntry(stateSel.value);
      $('whElec').value = nf2.format(s.elec);
      if (s.gas !== null && s.gas !== undefined) {
        $('whGas').value = nf2.format(s.gas);
        txt('whPriceNote', s.name + ': EIA September 2026 residential averages. $' + nf2.format(s.gas) + '/Mcf = $' + nf2.format(s.gas / THERMS_PER_MCF) + ' per therm (10.37 therms per Mcf).');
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
  }

  function boot() {
    initHP();
    initTL();
    initWH();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
