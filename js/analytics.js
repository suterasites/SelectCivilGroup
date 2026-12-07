/*
 * Select Civil Group - analytics + lead tracking (Sutera Sites)
 * ONE place for all measurement. Loaded on every page via:
 *   <script defer src="/js/analytics.js"></script>
 *
 * What fires from here:
 *   - GA4 events  : generate_lead, ONCE per lead, on the thank-you page only
 *   - Google Ads  : native conversions on AW-17941564943 (quote form + call click)
 *                   plus the call-from-ads forwarding number swap
 *   - Clarity     : click_to_call + generate_lead, once a Clarity project ID is
 *                   pasted below
 *   - Attribution : visitors from a Google ad get source / gclid / landing_page
 *                   hidden fields on every Formspree form for the session, and
 *                   "(Google Ad)" on the enquiry email subject
 *
 * Count each lead once. The GA4 click_to_call event comes from the inline
 * SUTERA_LEAD_EVENTS snippet in each page <head>, so it is NOT sent from here
 * as well. Every Formspree form carries data-no-lead, which tells that snippet
 * not to fire generate_lead on submit: the thank-you page below is the one
 * confirmed signal. Until 2026-10-27 each submission sent generate_lead three
 * times (snippet, a submit listener here, thank-you) and each tap twice.
 *
 * The GA4 library (gtag.js, G-R71LED1J87) is loaded by an inline snippet in the
 * <head> of every page, so window.gtag already exists by the time this runs. The
 * Google Ads destination is registered here as a SECOND config on that same
 * loaded library - that is the supported gtag pattern and does not double-count
 * GA4 pageviews. If a page ever ships without the inline GA4 snippet, the loader
 * below brings gtag.js in so the Ads conversions still send.
 *
 * =====================  ACTION REQUIRED (James)  =====================
 *   1. Clarity - create a project at clarity.microsoft.com and paste the
 *      project ID into CLARITY_ID below. Until then Clarity no-ops safely.
 *   2. In GA4 (Admin > Events), mark "generate_lead" and "click_to_call"
 *      as KEY EVENTS so they count as conversions.
 * =====================================================================
 */
(function () {
  "use strict";

  var GA4_ID = "G-R71LED1J87";     // live - also configured inline in each page <head>
  var CLARITY_ID = "CLARITY_ID";   // <-- replace with real Microsoft Clarity project ID

  // Google Ads conversion tracking (account 862-420-4721).
  var ADS_ID = "AW-17941564943";
  var ADS_CONV = {
    // Quote form completed. Fires on the thank-you page only - that page loads
    // solely after a successful Formspree post, so it is the confirmed lead.
    form: "AW-17941564943/f_hXCLLv6oIcEI-cmutC",
    // Visitor tapped a tel: link.
    call_click: "AW-17941564943/zH8XCJj86oIcEI-cmutC",
    // Call-from-ads: swaps the displayed number for a Google forwarding number
    // on ad clicks only. The number below must match the number rendered on the
    // page character for character, or no swap happens.
    call_forward: "AW-17941564943/n3BjCNL784IcEI-cmutC"
  };
  var PHONE_DISPLAY = "0483 092 615";

  var CLARITY_READY = CLARITY_ID && CLARITY_ID !== "CLARITY_ID";

  // ---- gtag bootstrap ----
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  // Load gtag.js only if the inline <head> snippet did not already do it.
  if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4_ID;
    document.head.appendChild(s);
    window.gtag("js", new Date());
    window.gtag("config", GA4_ID);
  }

  // ---- Google Ads destination + call-from-ads number swap ----
  // Since 2026-12-08 every page configures AW-17941564943 in its own inline
  // <head> snippet (Google checks for the Ads tag in the raw <head> when it
  // verifies the call-asset phone number against the domain). Configure it here
  // only if a page lacks that line, so no page sends the Ads page_view twice.
  var adsInline = (window.dataLayer || []).some(function (a) {
    return a && a[0] === "config" && a[1] === ADS_ID;
  });
  if (!adsInline) window.gtag("config", ADS_ID);
  window.gtag("config", ADS_CONV.call_forward, { phone_conversion_number: PHONE_DISPLAY });

  // ---- Microsoft Clarity (heatmaps + session recordings) ----
  if (CLARITY_READY) {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1;
      t.src = "https://www.clarity.ms/tag/" + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", CLARITY_ID);
  }

  function track(name, params) {
    try { window.gtag("event", name, params || {}); } catch (e) {}
    try { if (window.clarity) window.clarity("event", name); } catch (e) {}
  }

  function adsConversion(sendTo) {
    try { window.gtag("event", "conversion", { send_to: sendTo }); } catch (e) {}
  }

  // ---- Ad-click attribution on enquiries (added 2026-12-08, driveways campaign) ----
  // A visitor who lands from a Google ad carries gclid (auto-tagging is on) or
  // gbraid/wbraid. Remember it for the session, so an enquiry sent from ANY page
  // they reach afterwards carries source / gclid / landing_page fields (same field
  // names as the Defiant site, which the Formspree poller logs into the CRM lead
  // file), and its email subject ends "(Google Ad)" so Andrew can see it too.
  // The gclid is what an offline "won job" import would need later.
  var ATTR_KEY = "scg_attr";
  var attr = null;
  try { attr = JSON.parse(window.sessionStorage.getItem(ATTR_KEY) || "null"); } catch (e) {}
  if (!attr) {
    try {
      var qs = new URLSearchParams(location.search);
      var clickId = qs.get("gclid") || qs.get("gbraid") || qs.get("wbraid") || "";
      if (clickId || qs.get("utm_source")) {
        attr = {
          source: clickId ? "google-ads" : qs.get("utm_source"),
          campaign: qs.get("utm_campaign") || "",
          gclid: clickId,
          landing_page: location.pathname
        };
        try { window.sessionStorage.setItem(ATTR_KEY, JSON.stringify(attr)); } catch (e) {}
      }
    } catch (e) {}
  }

  function tagForm(form) {
    if (!attr) return;
    Object.keys(attr).forEach(function (k) {
      if (!attr[k] || form.querySelector('input[name="' + k + '"]')) return;
      var i = document.createElement("input");
      i.type = "hidden"; i.name = k; i.value = attr[k];
      form.appendChild(i);
    });
    var subj = form.querySelector('input[name="_subject"]');
    if (subj && attr.source === "google-ads" && !/\(Google Ad\)$/.test(subj.value)) {
      subj.value = subj.value + " (Google Ad)";
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    // 0. Label enquiries from ad clicks (see above). Formspree forms only.
    document.querySelectorAll('form[action*="formspree"]').forEach(tagForm);

    // 1. Click-to-call: any tel: link. Google Ads conversion (+ Clarity).
    document.querySelectorAll('a[href^="tel:"]').forEach(function (a) {
      a.addEventListener("click", function () {
        // GA4 click_to_call is sent by the inline SUTERA_LEAD_EVENTS snippet.
        try { if (window.clarity) window.clarity("event", "click_to_call"); } catch (e) {}
        adsConversion(ADS_CONV.call_click);
      });
    });

    // 2. Confirmed conversion: the thank-you page only loads after a successful
    //    Formspree submit. This is the signal Google Ads bids against.
    if (/\/thank-you(\.html)?$/.test(location.pathname)) {
      track("generate_lead", { method: "form_confirmed" });
      adsConversion(ADS_CONV.form);
    }
  });
})();
