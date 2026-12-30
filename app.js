/**
 * VoltSpec Electrical Services — Interactive Estimator Logic
 * Zero-dependency vanilla JS designed to work both hosted and via file://
 */
(function () {
  "use strict";

  const CONFIG = window.APP_CONFIG;
  if (!CONFIG) {
    console.error("APP_CONFIG missing. Ensure config.js loads before app.js.");
    return;
  }

  // === APPLICATION STATE ===
  const state = {
    zoneId: CONFIG.zones[0].id,
    propertyId: CONFIG.propertyTypes[0].id,
    selectedServices: {}, // { [serviceId]: { qty?, meters?, variantId? } }
    afterHours: false,
    materialModeId: CONFIG.materialModes[0].id,
    scheduleSlotId: CONFIG.scheduleSlots[0].id,
    customer: {
      name: "",
      mobile: "",
      building: "",
      notes: "",
    },
  };

  // === UTILITIES ===
  function formatPHP(amount) {
    return "₱" + Math.round(amount).toLocaleString("en-PH");
  }

  function formatRange(min, max) {
    if (min === max) return formatPHP(min);
    return `${formatPHP(min)} – ${formatPHP(max)}`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  async function copyTextSafe(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fall through to legacy textarea copy
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function getZone() {
    return CONFIG.zones.find((z) => z.id === state.zoneId) || CONFIG.zones[0];
  }

  function getProperty() {
    return CONFIG.propertyTypes.find((p) => p.id === state.propertyId) || CONFIG.propertyTypes[0];
  }

  function getMaterialMode() {
    return CONFIG.materialModes.find((m) => m.id === state.materialModeId) || CONFIG.materialModes[0];
  }

  function getScheduleSlot() {
    return CONFIG.scheduleSlots.find((s) => s.id === state.scheduleSlotId) || CONFIG.scheduleSlots[0];
  }

  // === PRICING ENGINE ===
  function computeServiceItem(service, selection) {
    let labor = 0;
    let detailLabel = "";
    let matMin = 0;
    let matMax = 0;
    let duration = service.estDuration || "";

    switch (service.pricingType) {
      case "fixed": {
        labor = service.basePrice;
        detailLabel = "Fixed package";
        matMin = service.materialRange ? service.materialRange[0] : 0;
        matMax = service.materialRange ? service.materialRange[1] : 0;
        break;
      }
      case "tiered_qty": {
        const qty = selection.qty || service.defaultQty;
        const extra = Math.max(0, qty - service.includedQty);
        labor = service.basePrice + extra * service.unitPrice;
        detailLabel =
          extra > 0
            ? `${qty} ${service.unitPlural} (incl. ${service.includedQty} + ${extra} extra)`
            : `${qty} ${qty === 1 ? service.unitLabel : service.unitPlural} (up to ${service.includedQty} included)`;
        if (service.materialRangePerUnit) {
          matMin = service.materialRangePerUnit[0] * qty;
          matMax = service.materialRangePerUnit[1] * qty;
        }
        break;
      }
      case "per_unit": {
        const qty = selection.qty || service.defaultQty;
        labor = qty * service.unitPrice;
        detailLabel = `${qty} ${qty === 1 ? service.unitLabel : service.unitPlural} × ${formatPHP(service.unitPrice)}`;
        if (service.materialRangePerUnit) {
          matMin = service.materialRangePerUnit[0] * qty;
          matMax = service.materialRangePerUnit[1] * qty;
        }
        break;
      }
      case "meter_run": {
        const meters = selection.meters || service.defaultMeters;
        const extraMeters = Math.max(0, meters - service.includedMeters);
        labor = service.basePrice + extraMeters * service.unitPrice;
        detailLabel =
          extraMeters > 0
            ? `${meters}m run (10m base + ${extraMeters}m extra)`
            : `${meters}m run (standard base)`;
        matMin = (service.materialRange ? service.materialRange[0] : 0) +
          extraMeters * (service.extraMeterMaterial ? service.extraMeterMaterial[0] : 0);
        matMax = (service.materialRange ? service.materialRange[1] : 0) +
          extraMeters * (service.extraMeterMaterial ? service.extraMeterMaterial[1] : 0);
        break;
      }
      case "variant": {
        const variant =
          service.variants.find((v) => v.id === selection.variantId) || service.variants[0];
        labor = variant.price;
        detailLabel = variant.label;
        duration = variant.estDuration || duration;
        matMin = variant.materialRange ? variant.materialRange[0] : 0;
        matMax = variant.materialRange ? variant.materialRange[1] : 0;
        break;
      }
    }

    return {
      service,
      labor,
      detailLabel,
      matMin,
      matMax,
      duration,
    };
  }

  function calculateEstimate() {
    const items = [];
    let rawLaborSubtotal = 0;
    let nonDiagnosticRepairSubtotal = 0;
    let hasDiagnostics = false;
    let materialsMin = 0;
    let materialsMax = 0;

    CONFIG.services.forEach((service) => {
      const sel = state.selectedServices[service.id];
      if (!sel) return;
      const computed = computeServiceItem(service, sel);
      items.push(computed);
      rawLaborSubtotal += computed.labor;
      materialsMin += computed.matMin;
      materialsMax += computed.matMax;

      if (service.diagnosticsWaiverEligible) {
        hasDiagnostics = true;
      } else {
        nonDiagnosticRepairSubtotal += computed.labor;
      }
    });

    const minCallAdjustment =
      items.length > 0 && rawLaborSubtotal < CONFIG.minServiceCall
        ? CONFIG.minServiceCall - rawLaborSubtotal
        : 0;

    const waiverApplied =
      hasDiagnostics && nonDiagnosticRepairSubtotal >= CONFIG.diagnosticWaiverThreshold
        ? CONFIG.diagnosticWaiverAmount
        : 0;

    const waiverEligibleHint =
      hasDiagnostics &&
      !waiverApplied &&
      nonDiagnosticRepairSubtotal < CONFIG.diagnosticWaiverThreshold;

    const zone = getZone();
    const travelSurcharge = items.length > 0 ? zone.surcharge : 0;
    const afterHoursFee = items.length > 0 && state.afterHours ? CONFIG.urgentAfterHoursFee : 0;

    const totalLabor = Math.max(
      0,
      rawLaborSubtotal + minCallAdjustment + travelSurcharge + afterHoursFee - waiverApplied
    );

    const materialMode = getMaterialMode();
    let sourcingFee = 0;
    let materialsDisplay = "";
    let allInMin = totalLabor;
    let allInMax = totalLabor;

    if (items.length > 0) {
      if (materialMode.id === "pec_bundle") {
        // Indicative bundle range includes typical 15-20% sourcing/convenience built in
        const bundleMin = Math.round((materialsMin * 1.15) / 50) * 50;
        const bundleMax = Math.round((materialsMax * 1.2) / 50) * 50;
        materialsDisplay =
          bundleMax === 0
            ? "₱0 (typically none needed)"
            : `${formatRange(bundleMin, bundleMax)} (est. PEC bundle)`;
        allInMin = totalLabor + bundleMin;
        allInMax = totalLabor + bundleMax;
      } else if (materialMode.id === "receipt_cost") {
        sourcingFee = CONFIG.hardwareSourcingFee;
        materialsDisplay =
          materialsMax === 0
            ? `Receipt at cost + ${formatPHP(sourcingFee)} fee`
            : `${formatRange(materialsMin, materialsMax)} + ${formatPHP(sourcingFee)} sourcing fee`;
        allInMin = totalLabor + materialsMin + sourcingFee;
        allInMax = totalLabor + materialsMax + sourcingFee;
      } else {
        materialsDisplay = "₱0 (Customer-supplied; labor only)";
        allInMin = totalLabor;
        allInMax = totalLabor;
      }
    }

    return {
      items,
      rawLaborSubtotal,
      minCallAdjustment,
      waiverApplied,
      waiverEligibleHint,
      travelSurcharge,
      afterHoursFee,
      totalLabor,
      materialMode,
      materialsMin,
      materialsMax,
      sourcingFee,
      materialsDisplay,
      allInMin,
      allInMax,
      zone,
      property: getProperty(),
      slot: getScheduleSlot(),
    };
  }

  // === BOOKING TICKET TEXT ===
  function buildBookingSummary() {
    const est = calculateEstimate();
    const lines = [
      `[${CONFIG.brandName.toUpperCase()} — BOOKING REQUEST]`,
      `Location: ${est.zone.label}${est.travelSurcharge > 0 ? ` (+${formatPHP(est.travelSurcharge)} outside-belt fee)` : " (₱0 travel fee)"}`,
      `Property: ${est.property.label}${est.property.isCondo ? " (PMO Work Permit Pack Requested)" : ""}`,
      `Preferred Slot: ${est.slot.label}`,
      "",
      "Selected Services:",
    ];

    est.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.service.name} — ${item.detailLabel} = ${formatPHP(item.labor)}`
      );
    });

    if (est.minCallAdjustment > 0) {
      lines.push(`Minimum Service Call Adjustment: +${formatPHP(est.minCallAdjustment)}`);
    }
    if (est.afterHoursFee > 0) {
      lines.push(`Priority / After-Hours Quiet Slot: +${formatPHP(est.afterHoursFee)}`);
    }
    if (est.waiverApplied > 0) {
      lines.push(`Diagnostic Waiver Applied (Repair ≥ ${formatPHP(CONFIG.diagnosticWaiverThreshold)}): -${formatPHP(est.waiverApplied)}`);
    }

    lines.push("");
    lines.push(`Estimated Total Labor: ${formatPHP(est.totalLabor)}`);
    lines.push(`Materials Mode: ${est.materialMode.label}`);
    lines.push(`Est. Materials: ${est.materialsDisplay}`);
    lines.push(`Est. All-In Range: ${formatRange(est.allInMin, est.allInMax)}`);

    lines.push("");
    lines.push("Customer Details:");
    lines.push(`Name: ${state.customer.name.trim() || "(To confirm)"}`);
    lines.push(`Mobile / Viber: ${state.customer.mobile.trim() || "(To confirm)"}`);
    lines.push(`Building / Unit: ${state.customer.building.trim() || "(To confirm)"}`);
    if (state.customer.notes.trim()) {
      lines.push(`Notes: ${state.customer.notes.trim()}`);
    }

    lines.push("");
    lines.push("Please confirm slot availability, PMO Work Permit form requirements, and final scope.");
    return lines.join("\n");
  }

  // === RENDER FUNCTIONS ===
  function bindStaticConfig() {
    document.querySelectorAll("[data-bind]").forEach((el) => {
      const key = el.getAttribute("data-bind");
      if (CONFIG[key]) el.textContent = CONFIG[key];
    });
    document.title = `Fixed-Price Condo Electrical Estimator | ${CONFIG.brandName}`;

    const afterHoursPrice = document.getElementById("after-hours-price");
    if (afterHoursPrice) {
      afterHoursPrice.textContent = `+${formatPHP(CONFIG.urgentAfterHoursFee)}`;
    }

    const supEl = document.getElementById("footer-supervisors");
    if (supEl && Array.isArray(CONFIG.reeSupervisors)) {
      supEl.innerHTML = CONFIG.reeSupervisors
        .map(
          (s) =>
            `<p><strong>${escapeHtml(s.name)}</strong><br/><span style="color:#94a3b8;">${escapeHtml(s.licenseNo)}</span></p>`
        )
        .join("");
    }

    // Show subtle setup banner if placeholder values are still present
    const hasPlaceholders =
      CONFIG.messengerUsername === "YourFBPageUsername" ||
      String(CONFIG.viberNumber).includes("XXX") ||
      JSON.stringify(CONFIG.reeSupervisors).includes("[");
    const setupBanner = document.getElementById("setup-banner");
    if (setupBanner && hasPlaceholders) {
      setupBanner.style.display = "block";
    }
  }

  function renderZones() {
    const el = document.getElementById("zone-container");
    if (!el) return;
    el.innerHTML = CONFIG.zones
      .map((z) => {
        const active = z.id === state.zoneId;
        const tag = z.outOfCoreZone
          ? `<span class="pill-tag warn">+${formatPHP(z.surcharge)}</span>`
          : `<span class="pill-tag">₱0 Fee</span>`;
        return `
          <button type="button" class="choice-pill ${active ? "active" : ""}" data-zone="${escapeHtml(z.id)}" aria-pressed="${active}">
            <span class="title">${escapeHtml(z.label)} ${tag}</span>
            <span class="desc">${escapeHtml(z.detail)}</span>
          </button>
        `;
      })
      .join("");

    const callout = document.getElementById("zone-callout");
    const current = getZone();
    if (callout) {
      if (current.outOfCoreZone) {
        callout.style.display = "flex";
        callout.innerHTML = `<span><strong>Outside Central Condo Belt:</strong> We prioritize Makati, BGC, Mandaluyong &amp; Ortigas to keep prices low. Out-of-zone dispatches carry a flat <strong>+${formatPHP(current.surcharge)}</strong> transport surcharge and depend on technician availability.</span>`;
      } else {
        callout.style.display = "none";
      }
    }
  }

  function renderProperties() {
    const el = document.getElementById("property-container");
    if (!el) return;
    el.innerHTML = CONFIG.propertyTypes
      .map((p) => {
        const active = p.id === state.propertyId;
        return `
          <button type="button" class="choice-pill ${active ? "active" : ""}" data-property="${escapeHtml(p.id)}" aria-pressed="${active}">
            <span class="title">${escapeHtml(p.label)}</span>
            <span class="desc">${escapeHtml(p.detail)}</span>
          </button>
        `;
      })
      .join("");

    const condoCallout = document.getElementById("condo-callout");
    if (condoCallout) {
      condoCallout.style.display = getProperty().isCondo ? "flex" : "none";
    }
  }

  function getServiceDisplayPrice(service) {
    if (service.pricingType === "fixed") return { amt: formatPHP(service.basePrice), unit: "fixed labor" };
    if (service.pricingType === "tiered_qty") {
      return { amt: formatPHP(service.basePrice), unit: `up to ${service.includedQty} ${service.unitPlural}, +${formatPHP(service.unitPrice)}/ea` };
    }
    if (service.pricingType === "per_unit") {
      return { amt: formatPHP(service.unitPrice), unit: `per ${service.unitLabel}` };
    }
    if (service.pricingType === "meter_run") {
      return { amt: formatPHP(service.basePrice), unit: `up to ${service.includedMeters}m, +${formatPHP(service.unitPrice)}/m` };
    }
    if (service.pricingType === "variant") {
      const min = Math.min(...service.variants.map((v) => v.price));
      return { amt: `From ${formatPHP(min)}`, unit: "choose option" };
    }
    return { amt: "", unit: "" };
  }

  function renderServiceControls(service, sel) {
    if (!sel) return "";
    if (service.pricingType === "tiered_qty" || service.pricingType === "per_unit") {
      const qty = sel.qty || service.defaultQty;
      const computed = computeServiceItem(service, sel);
      return `
        <div class="service-controls">
          <div>
            <div class="control-label">How many ${escapeHtml(service.unitPlural)}?</div>
            <small style="color:#64748b;font-size:0.74rem;">${escapeHtml(computed.detailLabel)}</small>
          </div>
          <div class="stepper">
            <button type="button" data-action="qty-dec" data-service="${escapeHtml(service.id)}" aria-label="Decrease quantity">−</button>
            <span>${qty} ${escapeHtml(qty === 1 ? service.unitLabel : service.unitPlural)}</span>
            <button type="button" data-action="qty-inc" data-service="${escapeHtml(service.id)}" aria-label="Increase quantity">+</button>
          </div>
        </div>
      `;
    }

    if (service.pricingType === "meter_run") {
      const meters = sel.meters || service.defaultMeters;
      const computed = computeServiceItem(service, sel);
      return `
        <div class="service-controls">
          <div>
            <div class="control-label">Estimated Distance (Panel to Appliance)</div>
            <small style="color:#64748b;font-size:0.74rem;">${escapeHtml(computed.detailLabel)}</small>
          </div>
          <div class="stepper">
            <button type="button" data-action="meter-dec" data-service="${escapeHtml(service.id)}" aria-label="Decrease meters">−</button>
            <span>${meters} m</span>
            <button type="button" data-action="meter-inc" data-service="${escapeHtml(service.id)}" aria-label="Increase meters">+</button>
          </div>
        </div>
      `;
    }

    if (service.pricingType === "variant") {
      return `
        <div class="service-controls">
          <div class="control-label" style="width:100%;">Select Scope Option</div>
          <div class="variant-group">
            ${service.variants
              .map((v) => {
                const active = sel.variantId === v.id;
                return `
                  <button type="button" class="variant-btn ${active ? "active" : ""}" data-action="variant" data-service="${escapeHtml(service.id)}" data-variant="${escapeHtml(v.id)}">
                    <div class="v-title">${escapeHtml(v.label)}</div>
                    <div class="v-price">${formatPHP(v.price)} labor · ${escapeHtml(v.estDuration)}</div>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    return "";
  }

  function renderServices() {
    const el = document.getElementById("service-container");
    if (!el) return;
    el.innerHTML = CONFIG.services
      .map((s) => {
        const sel = state.selectedServices[s.id];
        const isSelected = Boolean(sel);
        const priceDisplay = getServiceDisplayPrice(s);
        return `
          <div class="service-card ${isSelected ? "selected" : ""}">
            <div class="service-top" data-toggle-service="${escapeHtml(s.id)}">
              <div class="service-check-wrap">
                <input
                  type="checkbox"
                  class="service-checkbox"
                  data-checkbox-service="${escapeHtml(s.id)}"
                  ${isSelected ? "checked" : ""}
                  aria-label="Select ${escapeHtml(s.name)}"
                />
                <div>
                  <h4 class="service-name">${escapeHtml(s.name)}</h4>
                  <p class="service-desc">${escapeHtml(s.shortDesc)}</p>
                  <div class="service-meta">
                    <span class="scope-badge">${escapeHtml(s.scopeGuardrail)}</span>
                    <span class="duration-badge">Est. ${escapeHtml(s.estDuration)}</span>
                  </div>
                </div>
              </div>
              <div class="service-price">
                <span class="amt">${escapeHtml(priceDisplay.amt)}</span>
                <span class="unit">${escapeHtml(priceDisplay.unit)}</span>
              </div>
            </div>
            ${renderServiceControls(s, sel)}
          </div>
        `;
      })
      .join("");
  }

  function renderMaterials() {
    const el = document.getElementById("material-container");
    if (!el) return;
    el.innerHTML = CONFIG.materialModes
      .map((m) => {
        const active = m.id === state.materialModeId;
        const badgeCls = m.id === "pec_bundle" ? "pill-tag" : "scope-badge";
        return `
          <label class="radio-card ${active ? "active" : ""}">
            <input type="radio" name="materialMode" value="${escapeHtml(m.id)}" ${active ? "checked" : ""} />
            <div>
              <div class="radio-title-row">
                <span>${escapeHtml(m.label)}</span>
                <span class="${badgeCls}">${escapeHtml(m.badge)}</span>
              </div>
              <p>${escapeHtml(m.shortDesc)}</p>
            </div>
          </label>
        `;
      })
      .join("");
  }

  function renderScheduleSlots() {
    const el = document.getElementById("schedule-container");
    if (!el) return;
    el.innerHTML = CONFIG.scheduleSlots
      .map((slot) => {
        const active = slot.id === state.scheduleSlotId;
        return `
          <button type="button" class="choice-pill ${active ? "active" : ""}" data-slot="${escapeHtml(slot.id)}" aria-pressed="${active}">
            <span class="title">${escapeHtml(slot.label)}</span>
            <span class="desc">${escapeHtml(slot.tag)}</span>
          </button>
        `;
      })
      .join("");
  }

  function renderSummary() {
    const est = calculateEstimate();
    const ctxEl = document.getElementById("summary-context");
    const contentEl = document.getElementById("summary-content");
    const btnMsg = document.getElementById("btn-messenger");
    const btnCopy = document.getElementById("btn-copy");
    const btnPrint = document.getElementById("btn-print");
    const mbCount = document.getElementById("mb-count");
    const mbTotal = document.getElementById("mb-total");

    if (ctxEl) {
      ctxEl.innerHTML = `
        <span class="ctx-chip">${escapeHtml(est.zone.label)}</span>
        <span class="ctx-chip">${escapeHtml(est.property.label)}</span>
        <span class="ctx-chip">${escapeHtml(est.materialMode.badge)}</span>
      `;
    }

    const hasItems = est.items.length > 0;
    if (btnMsg) btnMsg.disabled = !hasItems;
    if (btnCopy) btnCopy.disabled = !hasItems;
    if (btnPrint) btnPrint.disabled = !hasItems;

    if (mbCount) {
      mbCount.textContent = hasItems
        ? `${est.items.length} service${est.items.length > 1 ? "s" : ""} selected (labor)`
        : "No services selected";
    }
    if (mbTotal) {
      mbTotal.textContent = hasItems ? formatPHP(est.totalLabor) : "₱0";
    }

    if (!contentEl) return;
    if (!hasItems) {
      contentEl.innerHTML = `
        <div class="summary-empty">
          <strong>Select at least 1 service</strong><br/>
          Your fixed labor quote, materials estimate, and ready-to-send booking ticket will appear here instantly.
        </div>
      `;
      return;
    }

    let linesHtml = est.items
      .map(
        (item) => `
        <div class="sum-line">
          <div class="lbl">${escapeHtml(item.service.name)}<small>${escapeHtml(item.detailLabel)}</small></div>
          <div class="val">${formatPHP(item.labor)}</div>
        </div>
      `
      )
      .join("");

    if (est.minCallAdjustment > 0) {
      linesHtml += `
        <div class="sum-line muted">
          <div class="lbl">Minimum Service Call Floor<small>Protects dispatch &amp; QA standards</small></div>
          <div class="val">+${formatPHP(est.minCallAdjustment)}</div>
        </div>
      `;
    }

    if (est.travelSurcharge > 0) {
      linesHtml += `
        <div class="sum-line muted">
          <div class="lbl">Outside Central Belt Fee<small>${escapeHtml(est.zone.label)}</small></div>
          <div class="val">+${formatPHP(est.travelSurcharge)}</div>
        </div>
      `;
    }

    if (est.afterHoursFee > 0) {
      linesHtml += `
        <div class="sum-line muted">
          <div class="lbl">Priority / After-Hours Slot<small>Quiet troubleshooting (6–9 PM)</small></div>
          <div class="val">+${formatPHP(est.afterHoursFee)}</div>
        </div>
      `;
    }

    if (est.waiverApplied > 0) {
      linesHtml += `
        <div class="sum-line discount">
          <div class="lbl">Diagnostic Waiver Applied<small>Repair subtotal ≥ ${formatPHP(CONFIG.diagnosticWaiverThreshold)}</small></div>
          <div class="val">−${formatPHP(est.waiverApplied)}</div>
        </div>
      `;
    }

    let waiverHtml = "";
    if (est.waiverApplied > 0) {
      waiverHtml = `<div class="waiver-note">✓ You saved ${formatPHP(est.waiverApplied)} with the Diagnostic Waiver!</div>`;
    } else if (est.waiverEligibleHint) {
      waiverHtml = `<div class="waiver-note hint">Tip: If our audit leads to a repair ≥ ${formatPHP(CONFIG.diagnosticWaiverThreshold)}, we waive ${formatPHP(CONFIG.diagnosticWaiverAmount)} off your diagnostic fee.</div>`;
    }

    contentEl.innerHTML = `
      <div class="summary-lines">${linesHtml}</div>
      <div class="summary-totals">
        <div class="total-row">
          <span class="t-label">Estimated Fixed Labor</span>
          <span class="t-amount">${formatPHP(est.totalLabor)}</span>
        </div>
        <div class="total-row sub">
          <span class="t-label">Est. Materials (${escapeHtml(est.materialMode.badge)})</span>
          <span class="t-amount">${escapeHtml(est.materialsDisplay)}</span>
        </div>
        <div class="total-row sub">
          <span class="t-label">Est. All-In Budget</span>
          <span class="t-amount">${escapeHtml(formatRange(est.allInMin, est.allInMax))}</span>
        </div>
      </div>
      ${waiverHtml}
      <p style="font-size:0.74rem;color:#64748b;margin:10px 0 0;">
        <strong>Slot:</strong> ${escapeHtml(est.slot.label)}<br/>
        *Final materials confirmed after scope verification or exact hardware receipt.
      </p>
    `;
  }

  function renderFaqs() {
    const el = document.getElementById("faq-container");
    if (!el) return;
    el.innerHTML = CONFIG.faqs
      .map(
        (faq, idx) => `
        <div class="faq-item ${idx === 0 ? "open" : ""}">
          <button type="button" class="faq-q" aria-expanded="${idx === 0 ? "true" : "false"}">
            <span>${escapeHtml(faq.q)}</span>
            <span class="faq-icon" aria-hidden="true">+</span>
          </button>
          <div class="faq-a">${escapeHtml(faq.a)}</div>
        </div>
      `
      )
      .join("");
  }

  // === STATE MUTATIONS ===
  function toggleService(serviceId) {
    if (state.selectedServices[serviceId]) {
      delete state.selectedServices[serviceId];
    } else {
      const svc = CONFIG.services.find((s) => s.id === serviceId);
      if (!svc) return;
      const init = {};
      if (svc.pricingType === "tiered_qty" || svc.pricingType === "per_unit") {
        init.qty = svc.defaultQty;
      } else if (svc.pricingType === "meter_run") {
        init.meters = svc.defaultMeters;
      } else if (svc.pricingType === "variant") {
        init.variantId = svc.defaultVariantId || svc.variants[0].id;
      }
      state.selectedServices[serviceId] = init;
    }
    renderServices();
    renderSummary();
  }

  // === EVENT LISTENERS ===
  function attachEvents() {
    // Zone selector
    document.getElementById("zone-container")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-zone]");
      if (!btn) return;
      state.zoneId = btn.getAttribute("data-zone");
      renderZones();
      renderSummary();
    });

    // Property selector
    document.getElementById("property-container")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-property]");
      if (!btn) return;
      state.propertyId = btn.getAttribute("data-property");
      renderProperties();
      renderSummary();
    });

    // Service card interactions
    document.getElementById("service-container")?.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        const action = actionBtn.getAttribute("data-action");
        const svcId = actionBtn.getAttribute("data-service");
        const svc = CONFIG.services.find((s) => s.id === svcId);
        const sel = state.selectedServices[svcId];
        if (!svc || !sel) return;

        if (action === "qty-inc") {
          sel.qty = Math.min(svc.maxQty, (sel.qty || svc.defaultQty) + 1);
        } else if (action === "qty-dec") {
          sel.qty = Math.max(svc.minQty, (sel.qty || svc.defaultQty) - 1);
        } else if (action === "meter-inc") {
          sel.meters = Math.min(svc.maxMeters, (sel.meters || svc.defaultMeters) + 1);
        } else if (action === "meter-dec") {
          sel.meters = Math.max(svc.minMeters, (sel.meters || svc.defaultMeters) - 1);
        } else if (action === "variant") {
          sel.variantId = actionBtn.getAttribute("data-variant");
        }
        renderServices();
        renderSummary();
        return;
      }

      const checkbox = e.target.closest("[data-checkbox-service]");
      if (checkbox) {
        toggleService(checkbox.getAttribute("data-checkbox-service"));
        return;
      }

      const topRow = e.target.closest("[data-toggle-service]");
      if (topRow) {
        toggleService(topRow.getAttribute("data-toggle-service"));
      }
    });

    // After-hours toggle
    document.getElementById("after-hours-toggle")?.addEventListener("change", (e) => {
      state.afterHours = Boolean(e.target.checked);
      renderSummary();
    });

    // Material mode radios
    document.getElementById("material-container")?.addEventListener("change", (e) => {
      if (e.target.name === "materialMode") {
        state.materialModeId = e.target.value;
        renderMaterials();
        renderSummary();
      }
    });

    // Schedule slot pills
    document.getElementById("schedule-container")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-slot]");
      if (!btn) return;
      state.scheduleSlotId = btn.getAttribute("data-slot");
      renderScheduleSlots();
      renderSummary();
    });

    // Customer inputs
    const fieldMap = [
      ["cust-name", "name"],
      ["cust-mobile", "mobile"],
      ["cust-building", "building"],
      ["cust-notes", "notes"],
    ];
    fieldMap.forEach(([id, key]) => {
      const input = document.getElementById(id);
      input?.addEventListener("input", (e) => {
        state.customer[key] = e.target.value;
      });
    });

    // Action buttons
    document.getElementById("btn-copy")?.addEventListener("click", async () => {
      const ticket = buildBookingSummary();
      const ok = await copyTextSafe(ticket);
      showToast(
        ok
          ? "Booking ticket copied! Paste it into Viber, SMS, or Messenger."
          : "Could not auto-copy. Please use Print / Save Quote PDF."
      );
    });

    document.getElementById("btn-messenger")?.addEventListener("click", async () => {
      const ticket = buildBookingSummary();
      await copyTextSafe(ticket);
      const user = encodeURIComponent(CONFIG.messengerUsername || "");
      const text = encodeURIComponent(ticket);
      const url = `https://m.me/${user}?text=${text}`;

      if (CONFIG.messengerUsername === "YourFBPageUsername") {
        showToast("Ticket copied! Update messengerUsername in config.js to link your FB Page.");
      } else {
        showToast("Booking ticket copied! Opening Facebook Messenger...");
        window.open(url, "_blank", "noopener,noreferrer");
      }
    });

    document.getElementById("btn-print")?.addEventListener("click", () => {
      window.print();
    });

    // Mobile bar jump
    document.getElementById("mb-jump-btn")?.addEventListener("click", () => {
      document.getElementById("summary-panel")?.scrollIntoView({ behavior: "smooth" });
    });

    // FAQ accordion
    document.getElementById("faq-container")?.addEventListener("click", (e) => {
      const qBtn = e.target.closest(".faq-q");
      if (!qBtn) return;
      const item = qBtn.closest(".faq-item");
      const isOpen = item.classList.toggle("open");
      qBtn.setAttribute("aria-expanded", String(isOpen));
    });
  }

  // === INIT ===
  function init() {
    bindStaticConfig();
    renderZones();
    renderProperties();
    renderServices();
    renderMaterials();
    renderScheduleSlots();
    renderFaqs();
    renderSummary();
    attachEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
