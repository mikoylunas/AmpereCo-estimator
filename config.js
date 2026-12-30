/**
 * VoltSpec Electrical Services — Single-Source Configuration
 * ---------------------------------------------------------------------------
 * Edit the values marked [EDIT ME] below. The entire estimator page, pricing
 * engine, booking ticket, and footer automatically read from this file.
 * No build step or coding experience needed — just save and refresh.
 */
window.APP_CONFIG = {
  // === BRAND & CONTACT INFO [EDIT ME] ===
  brandName: "Ampere & Co. Electrical Services",
  tagline: "Fixed-Price, PEC-Compliant Condo & Home Electrical Service",
  subTagline:
    "Remotely QA-checked and warrantied by PRC-Licensed Registered Electrical Engineers across Makati, BGC, Mandaluyong & Ortigas.",
  messengerUsername: "Ampere & Co.", // [EDIT ME] e.g. "voltspecph" -> opens https://m.me/voltspecph
  viberNumber: "+63 927 592 4019", // [EDIT ME]
  mobileDisplay: "+63 927 592 4019", // [EDIT ME]
  email: "johnmicsonlunas@gmail.com", // [EDIT ME]
  paymentAccountNote: "GCash / Bank Transfer to Official Company Account Only",
  warrantyDays: 30,

  // === SUPERVISING PRC-LICENSED ENGINEERS [EDIT ME] ===
  reeSupervisors: [
    { name: "Engr. Herbert Jesus Sendon, REE", licenseNo: "PRC No. 0072181" },
    { name: "Engr. John Micson Lunas, REE", licenseNo: "PRC No. 0073123" },
  ],

  // === PRICING GUARDRAILS ===
  minServiceCall: 1200,
  hardwareSourcingFee: 400,
  urgentAfterHoursFee: 500,
  diagnosticWaiverThreshold: 3000, // Waive ₱500 on diagnostics when repair subtotal >= ₱3,000
  diagnosticWaiverAmount: 500,

  // === SERVICE ZONES ===
  zones: [
    {
      id: "makati",
      label: "Makati",
      detail: "Salcedo, Legazpi, Rockwell, Poblacion & CBD",
      surcharge: 0,
      outOfCoreZone: false,
    },
    {
      id: "bgc",
      label: "BGC / Taguig",
      detail: "BGC, McKinley Hill, Kapitolyo edge & nearby",
      surcharge: 0,
      outOfCoreZone: false,
    },
    {
      id: "mandaluyong",
      label: "Mandaluyong",
      detail: "Sheridan, Pioneer, Shaw, Light, Fame & Acqua",
      surcharge: 0,
      outOfCoreZone: false,
    },
    {
      id: "ortigas",
      label: "Pasig / Ortigas",
      detail: "Ortigas Center, Capitol Commons & Kapitolyo",
      surcharge: 0,
      outOfCoreZone: false,
    },
    {
      id: "outside",
      label: "Outside Central Belt",
      detail: "QC, San Juan, Manila, Parañaque / South",
      surcharge: 500,
      outOfCoreZone: true,
    },
  ],

  // === PROPERTY TYPES ===
  propertyTypes: [
    {
      id: "condo",
      label: "Condominium",
      detail: "PMO Work Permit Pack Included",
      isCondo: true,
    },
    {
      id: "house",
      label: "House / Townhouse",
      detail: "Standard Gate Pass Ready",
      isCondo: false,
    },
    {
      id: "commercial",
      label: "Small Commercial / Office",
      detail: "Cafes, Clinics & Studios",
      isCondo: false,
    },
  ],

  // === FIXED-PRICE SERVICE MENU (LABOR ONLY) ===
  // Matches ops-kit/01-pricing-matrix-and-unit-economics.md
  services: [
    {
      id: "diagnostics",
      name: "Electrical Diagnostics & Safety Audit",
      shortDesc:
        "Systematic troubleshooting for tripping breakers, dead outlets, flickering lights, or voltage/grounding issues.",
      scopeGuardrail: "45–60 min on-site · ₱500 waived if repair ≥ ₱3,000",
      pricingType: "fixed",
      basePrice: 1500,
      estDuration: "45–60 mins",
      materialRange: [0, 500],
      diagnosticsWaiverEligible: true,
    },
    {
      id: "movein_inspection",
      name: "Move-In Condo Electrical Inspection + REE Report",
      shortDesc:
        "Full outlet polarity & grounding check, panel labeling, load assessment, and a written REE-signed safety summary.",
      scopeGuardrail: "Up to 2BR condo · Ideal for buyers, tenants & landlords",
      pricingType: "fixed",
      basePrice: 2200,
      estDuration: "1–1.5 hrs",
      materialRange: [0, 300],
      diagnosticsWaiverEligible: false,
    },
    {
      id: "fixtures",
      name: "Outlet / Switch / Light Fixture Replacement",
      shortDesc:
        "Clean swap of standard wall outlets, switches, ceiling lamps, or pendant lights using existing wiring.",
      scopeGuardrail: "Existing wiring & box only · Up to 10 ft ceiling",
      pricingType: "tiered_qty",
      basePrice: 1200,
      includedQty: 3,
      unitPrice: 300,
      unitLabel: "pc",
      unitPlural: "pcs",
      defaultQty: 3,
      minQty: 1,
      maxQty: 15,
      estDuration: "1–2 hrs",
      materialRangePerUnit: [250, 600],
      diagnosticsWaiverEligible: false,
    },
    {
      id: "appliance_install",
      name: "Water Heater / Bidet / Range Hood Install",
      shortDesc:
        "Safe mounting, termination, polarity check, and GFCI/breaker verification on an existing electrical stub-out.",
      scopeGuardrail: "Existing electrical stub-out · Dedicated line priced separately",
      pricingType: "per_unit",
      unitPrice: 2200,
      unitLabel: "unit",
      unitPlural: "units",
      defaultQty: 1,
      minQty: 1,
      maxQty: 5,
      estDuration: "1.5–2 hrs/unit",
      materialRangePerUnit: [400, 1200],
      diagnosticsWaiverEligible: false,
    },
    {
      id: "dedicated_line",
      name: "Dedicated Line Install (AC / Induction / Heater)",
      shortDesc:
        "New home-run circuit from panel board to appliance with PEC-sized THHN wire, surface molding/conduit, and breaker.",
      scopeGuardrail: "Surface molding/conduit only · No concrete chipping",
      pricingType: "meter_run",
      basePrice: 4200,
      includedMeters: 10,
      unitPrice: 250,
      defaultMeters: 10,
      minMeters: 10,
      maxMeters: 25,
      estDuration: "2–4 hrs",
      materialRange: [2200, 4500],
      extraMeterMaterial: [120, 220],
      diagnosticsWaiverEligible: false,
    },
    {
      id: "panel_breaker",
      name: "Circuit Breaker Swap / Panel Upgrade",
      shortDesc:
        "Replace faulty/undersized breakers or upgrade & balance an overloaded condo/home panel board.",
      scopeGuardrail: "Requires condo admin main-shutoff coordination",
      pricingType: "variant",
      variants: [
        {
          id: "single_breaker",
          label: "Single Breaker Swap",
          price: 2800,
          estDuration: "1.5–2 hrs",
          materialRange: [800, 1800],
        },
        {
          id: "panel_upgrade",
          label: "Panel Board Upgrade & Load Balancing",
          price: 5800,
          estDuration: "3–4 hrs",
          materialRange: [3000, 6500],
        },
      ],
      defaultVariantId: "single_breaker",
      diagnosticsWaiverEligible: false,
    },
  ],

  // === MATERIALS PREFERENCE OPTIONS ===
  materialModes: [
    {
      id: "pec_bundle",
      label: "PEC-Compliant Materials Bundle",
      badge: "Recommended",
      shortDesc:
        "We bring certified brands (Phelps Dodge / Philflex wires, Schneider / GE / Koten breakers). Itemized with transparent 15–20% sourcing convenience — no hidden markups.",
    },
    {
      id: "receipt_cost",
      label: "Itemized Hardware Receipt + ₱400 Sourcing Fee",
      badge: "At-Cost",
      shortDesc:
        "Pay exact official hardware receipt value plus a flat ₱400 errand & delivery fee. Ideal for peace-of-mind transparency.",
    },
    {
      id: "customer_supplied",
      label: "Customer-Supplied Materials (Labor Only)",
      badge: "Labor Only",
      shortDesc:
        "We send you the exact PEC shopping list before dispatch. Note: unbranded/non-PEC materials are excluded from our 30-day warranty.",
    },
  ],

  // === SCHEDULE SLOTS ===
  scheduleSlots: [
    {
      id: "sat_am",
      label: "Saturday Morning (9:00 AM – 12:00 PM)",
      tag: "Most Popular",
    },
    {
      id: "sat_pm",
      label: "Saturday Afternoon (1:00 PM – 5:00 PM)",
      tag: "Condo Friendly",
    },
    {
      id: "weekday_am",
      label: "Weekday Daytime (Mon–Fri, 9:00 AM – 5:00 PM)",
      tag: "PMO Work Permit Ready",
    },
    {
      id: "weekday_eve",
      label: "Weekday Evening (6:00 PM – 9:00 PM)",
      tag: "Quiet Diagnostics Only",
    },
  ],

  // === FAQ ITEMS ===
  faqs: [
    {
      q: "Do you handle condo PMO Work Permits and gate passes?",
      a: "Yes. Every condominium booking includes a ready-to-submit Work Permit endorsement pack signed by a PRC-Licensed Electrical Engineer (REE), plus technician ID details for your Property Management Office. We recommend filing at least 24–48 hours before your scheduled slot.",
    },
    {
      q: "How do I pay? Should I pay the electrician in cash?",
      a: "No cash to technicians. All payments go strictly through our official GCash or Bank Transfer account after our supervising REE confirms the job via photo/video QA. This protects you and activates your 30-day workmanship warranty.",
    },
    {
      q: "What does the 30-day REE workmanship warranty cover?",
      a: "It covers any fault caused by our workmanship (loose terminations, tripped connections, mounting defects, or mis-sized breakers installed by us). It applies only to jobs booked and paid through our official account and excludes customer-supplied substandard/unbranded materials or third-party modifications.",
    },
    {
      q: "Why are your rates fixed instead of 'tingnan muna natin'?",
      a: "Most Facebook Marketplace quotes change once the technician arrives. Our labor prices follow fixed, engineer-benchmarked scopes so you know what to expect before anyone enters your unit. Unknown faults are covered by a flat ₱1,500 diagnostic audit (with ₱500 waived if you proceed with a repair worth ₱3,000 or more).",
    },
    {
      q: "How can I verify that my job is supervised by a licensed REE?",
      a: "Every booking confirmation, PMO endorsement letter, and post-job Digital Warranty Certificate displays the supervising engineer's full name and PRC Registered Electrical Engineer license number, which you can verify anytime on the PRC online verification portal.",
    },
  ],
};
