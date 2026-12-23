/**
 * Reads electronic invoices (EN 16931) in both XML syntaxes: UBL (XRechnung) and CII
 * (XRechnung, ZUGFeRD, Factur-X, also ZUGFeRD 1.0 with its older element names) into one plain model. Runs on the browser's own XML parser.
 */
export type Party = { name: string; lines: string[]; vatId: string; taxId: string; register: string; contact: string; phone: string; email: string };
export type Extra = { charge: boolean; amount: number; reason: string; percent: number };
export type Item = { id: string; name: string; desc: string; note: string; qty: number; unit: string; price: number; per: number; rate: number; cat: string; total: number; extras: Extra[]; /** heading or remark inside the list, its amount is already part of other lines */ info?: boolean };
export type Tax = { cat: string; rate: number; basis: number; amount: number; reason: string };
export type Invoice = {
  /** TEXT: read from the printed words of an ordinary PDF, see text.ts */
  syntax: "UBL" | "CII" | "TEXT";
  profile: string;
  type: string;
  number: string;
  date: string;
  due: string;
  delivery: string;
  period: [string, string] | null;
  currency: string;
  notes: string[];
  terms: string;
  buyerRef: string;
  order: string;
  contract: string;
  preceding: string;
  seller: Party;
  buyer: Party;
  payee: string;
  pay: { code: string; iban: string; bic: string; name: string; reference: string; mandate: string };
  items: Item[];
  extras: Extra[];
  taxes: Tax[];
  sums: { lines: number; allowances: number; charges: number; net: number; tax: number; gross: number; prepaid: number; rounding: number; payable: number };
  files: { name: string; mime: string; data: string; url: string }[];
};

type N = Element | null | undefined;
/** ZUGFeRD 1.0 (2014) has the same structure as today's CII, but other names for some elements. */
const OLD: Record<string, string> = {
  SpecifiedExchangedDocumentContext: "ExchangedDocumentContext",
  HeaderExchangedDocument: "ExchangedDocument",
  SpecifiedSupplyChainTradeTransaction: "SupplyChainTradeTransaction",
  ApplicableSupplyChainTradeAgreement: "ApplicableHeaderTradeAgreement",
  ApplicableSupplyChainTradeDelivery: "ApplicableHeaderTradeDelivery",
  ApplicableSupplyChainTradeSettlement: "ApplicableHeaderTradeSettlement",
  SpecifiedSupplyChainTradeAgreement: "SpecifiedLineTradeAgreement",
  SpecifiedSupplyChainTradeDelivery: "SpecifiedLineTradeDelivery",
  SpecifiedSupplyChainTradeSettlement: "SpecifiedLineTradeSettlement",
  ApplicablePercent: "RateApplicablePercent",
};
const nameOf = (e: Element) => {
  const up = e.parentElement?.localName ?? "";
  if (e.localName === "SpecifiedTradeSettlementMonetarySummation") return up === "SpecifiedSupplyChainTradeSettlement" ? "SpecifiedTradeSettlementLineMonetarySummation" : "SpecifiedTradeSettlementHeaderMonetarySummation";
  if (e.localName === "ID" && up.endsWith("ReferencedDocument") && isOld(e)) return "IssuerAssignedID";
  return OLD[e.localName] ?? e.localName;
};
const isOld = (e: Element) => e.ownerDocument.documentElement.localName === "CrossIndustryDocument";
const kids = (n: N, name: string) => (n ? [...n.children].filter((c) => nameOf(c) === name) : []);
/** Follow a path of local names, first match at each step. */
const at = (n: N, path: string): Element | null => path.split("/").reduce<Element | null>((e, k) => kids(e, k)[0] ?? null, n ?? null);
const tx = (n: N, path = "") => ((path ? at(n, path) : n)?.textContent ?? "").trim();
const nu = (n: N, path: string) => {
  const t = tx(n, path);
  return t === "" ? NaN : Number(t);
};
const or0 = (v: number) => (Number.isFinite(v) ? v : 0);
/** CII dates are 20260809, UBL dates 2026-08-09. */
const cdate = (s: string) => (/^\d{8}/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s.slice(0, 10));
const place = (zip: string, city: string, country: string, region = "") => [[zip, city].filter(Boolean).join(" "), region && region !== city ? region : "", country].filter(Boolean);

export function looksLikeInvoice(xml: string) {
  return /<(?:\w+:)?(?:CrossIndustryInvoice|CrossIndustryDocument)[\s>]/.test(xml) || (/<(?:\w+:)?(?:Invoice|CreditNote)[\s>]/.test(xml) && /oasis:names:specification:ubl/.test(xml));
}

export function parseInvoice(xml: string): Invoice | null {
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, "").trim(), "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return null;
  const root = doc.documentElement;
  if (root.localName === "CrossIndustryInvoice" || root.localName === "CrossIndustryDocument") return cii(root);
  if (root.localName === "Invoice" || root.localName === "CreditNote") return ubl(root);
  return null;
}

/* ---------- UBL ---------- */
function ublParty(p: N): Party {
  const a = at(p, "PostalAddress");
  const tax = (id: string) => tx(kids(p, "PartyTaxScheme").find((t) => tx(t, "TaxScheme/ID") === id), "CompanyID");
  return {
    name: tx(p, "PartyLegalEntity/RegistrationName") || tx(p, "PartyName/Name"),
    lines: [tx(a, "StreetName"), tx(a, "AdditionalStreetName"), tx(a, "AddressLine/Line"), ...place(tx(a, "PostalZone"), tx(a, "CityName"), tx(a, "Country/IdentificationCode"), tx(a, "CountrySubentity"))].filter(Boolean),
    vatId: tax("VAT"),
    taxId: kids(p, "PartyTaxScheme").filter((t) => tx(t, "TaxScheme/ID") !== "VAT").map((t) => tx(t, "CompanyID"))[0] ?? "",
    register: tx(p, "PartyLegalEntity/CompanyID"),
    contact: tx(p, "Contact/Name"),
    phone: tx(p, "Contact/Telephone"),
    email: tx(p, "Contact/ElectronicMail"),
  };
}
const ublExtra = (e: Element): Extra => ({ charge: tx(e, "ChargeIndicator") === "true", amount: or0(nu(e, "Amount")), reason: tx(e, "AllowanceChargeReason") || tx(e, "AllowanceChargeReasonCode"), percent: nu(e, "MultiplierFactorNumeric") });

function ubl(r: Element): Invoice {
  const credit = r.localName === "CreditNote";
  const cur = tx(r, "DocumentCurrencyCode") || "EUR";
  const m = at(r, "LegalMonetaryTotal");
  const taxTotal = kids(r, "TaxTotal").find((t) => at(t, "TaxAmount")?.getAttribute("currencyID") === cur) ?? at(r, "TaxTotal");
  const pay = kids(r, "PaymentMeans").find((p) => tx(p, "PayeeFinancialAccount/ID")) ?? at(r, "PaymentMeans");
  const period = at(r, "InvoicePeriod");
  return {
    syntax: "UBL",
    profile: tx(r, "CustomizationID"),
    type: tx(r, credit ? "CreditNoteTypeCode" : "InvoiceTypeCode") || (credit ? "381" : "380"),
    number: tx(r, "ID"),
    date: tx(r, "IssueDate").slice(0, 10),
    due: (tx(r, "DueDate") || tx(pay, "PaymentDueDate")).slice(0, 10),
    delivery: tx(r, "Delivery/ActualDeliveryDate").slice(0, 10),
    period: period ? [tx(period, "StartDate").slice(0, 10), tx(period, "EndDate").slice(0, 10)] : null,
    currency: cur,
    notes: kids(r, "Note").map((n) => tx(n)).filter(Boolean),
    terms: kids(r, "PaymentTerms").map((n) => tx(n, "Note")).filter(Boolean).join("\n"),
    buyerRef: tx(r, "BuyerReference"),
    order: tx(r, "OrderReference/ID"),
    contract: tx(r, "ContractDocumentReference/ID"),
    preceding: kids(r, "BillingReference").map((b) => tx(b, "InvoiceDocumentReference/ID")).filter(Boolean).join(", "),
    seller: ublParty(at(r, "AccountingSupplierParty/Party")),
    buyer: ublParty(at(r, "AccountingCustomerParty/Party")),
    payee: tx(r, "PayeeParty/PartyName/Name"),
    pay: {
      code: tx(pay, "PaymentMeansCode"),
      iban: tx(pay, "PayeeFinancialAccount/ID").replace(/\s/g, "").toUpperCase(),
      bic: tx(pay, "PayeeFinancialAccount/FinancialInstitutionBranch/ID"),
      name: tx(pay, "PayeeFinancialAccount/Name"),
      reference: tx(pay, "PaymentID"),
      mandate: tx(pay, "PaymentMandate/ID"),
    },
    items: kids(r, credit ? "CreditNoteLine" : "InvoiceLine").map((l) => {
      const q = at(l, credit ? "CreditedQuantity" : "InvoicedQuantity");
      return {
        id: tx(l, "ID"),
        name: tx(l, "Item/Name"),
        desc: tx(l, "Item/Description"),
        note: tx(l, "Note"),
        qty: nu(q, ""),
        unit: q?.getAttribute("unitCode") ?? "",
        price: nu(l, "Price/PriceAmount"),
        per: nu(l, "Price/BaseQuantity") || 1,
        rate: nu(l, "Item/ClassifiedTaxCategory/Percent"),
        cat: tx(l, "Item/ClassifiedTaxCategory/ID"),
        total: nu(l, "LineExtensionAmount"),
        extras: kids(l, "AllowanceCharge").map(ublExtra),
      };
    }),
    extras: kids(r, "AllowanceCharge").map(ublExtra),
    taxes: kids(taxTotal, "TaxSubtotal").map((t) => ({ cat: tx(t, "TaxCategory/ID"), rate: nu(t, "TaxCategory/Percent"), basis: nu(t, "TaxableAmount"), amount: nu(t, "TaxAmount"), reason: tx(t, "TaxCategory/TaxExemptionReason") || tx(t, "TaxCategory/TaxExemptionReasonCode") })),
    sums: {
      lines: nu(m, "LineExtensionAmount"),
      allowances: or0(nu(m, "AllowanceTotalAmount")),
      charges: or0(nu(m, "ChargeTotalAmount")),
      net: nu(m, "TaxExclusiveAmount"),
      tax: or0(nu(taxTotal, "TaxAmount")),
      gross: nu(m, "TaxInclusiveAmount"),
      prepaid: or0(nu(m, "PrepaidAmount")),
      rounding: or0(nu(m, "PayableRoundingAmount")),
      payable: nu(m, "PayableAmount"),
    },
    files: kids(r, "AdditionalDocumentReference").flatMap((d) => {
      const b = at(d, "Attachment/EmbeddedDocumentBinaryObject");
      const url = tx(d, "Attachment/ExternalReference/URI");
      return b || url ? [{ name: b?.getAttribute("filename") || tx(d, "DocumentDescription") || tx(d, "ID"), mime: b?.getAttribute("mimeCode") ?? "", data: tx(b).replace(/\s/g, ""), url }] : [];
    }),
  };
}

/* ---------- CII ---------- */
function ciiParty(p: N): Party {
  const a = at(p, "PostalTradeAddress");
  const tax = (id: string) => kids(p, "SpecifiedTaxRegistration").map((t) => at(t, "ID")).find((x) => x?.getAttribute("schemeID") === id);
  const c = at(p, "DefinedTradeContact");
  return {
    name: tx(p, "Name"),
    lines: [tx(a, "LineOne"), tx(a, "LineTwo"), tx(a, "LineThree"), ...place(tx(a, "PostcodeCode"), tx(a, "CityName"), tx(a, "CountryID"), tx(a, "CountrySubDivisionName"))].filter(Boolean),
    vatId: tx(tax("VA")),
    taxId: tx(tax("FC")),
    register: tx(p, "SpecifiedLegalOrganization/ID"),
    contact: tx(c, "PersonName") || tx(c, "DepartmentName"),
    phone: tx(c, "TelephoneUniversalCommunication/CompleteNumber"),
    email: tx(c, "EmailURIUniversalCommunication/URIID"),
  };
}
const ciiExtra = (e: Element): Extra => ({ charge: tx(e, "ChargeIndicator/Indicator") === "true", amount: or0(nu(e, "ActualAmount")), reason: tx(e, "Reason") || tx(e, "ReasonCode"), percent: nu(e, "CalculationPercent") });
/** Shipping and packing have an element of their own in the extended profiles. */
const ciiShipping = (e: Element): Extra => ({ charge: true, amount: or0(nu(e, "AppliedAmount")), reason: tx(e, "Description"), percent: NaN });
/** ZUGFeRD 1.0 files write the amount of a discount with or without a minus sign. */
const unsigned = (e: Extra): Extra => ({ ...e, amount: Math.abs(e.amount) });

function cii(r: Element): Invoice {
  const old = isOld(r);
  const d = at(r, "ExchangedDocument");
  const t = at(r, "SupplyChainTradeTransaction");
  const ag = at(t, "ApplicableHeaderTradeAgreement");
  const de = at(t, "ApplicableHeaderTradeDelivery");
  const se = at(t, "ApplicableHeaderTradeSettlement");
  const m = at(se, "SpecifiedTradeSettlementHeaderMonetarySummation");
  const cur = tx(se, "InvoiceCurrencyCode") || "EUR";
  const pay = kids(se, "SpecifiedTradeSettlementPaymentMeans").find((p) => tx(p, "PayeePartyCreditorFinancialAccount/IBANID")) ?? at(se, "SpecifiedTradeSettlementPaymentMeans");
  const terms = kids(se, "SpecifiedTradePaymentTerms");
  const period = at(se, "BillingSpecifiedPeriod");
  const taxAmount = kids(m, "TaxTotalAmount").find((x) => (x.getAttribute("currencyID") ?? cur) === cur);
  return {
    syntax: "CII",
    profile: tx(r, "ExchangedDocumentContext/GuidelineSpecifiedDocumentContextParameter/ID"),
    type: tx(d, "TypeCode") || "380",
    number: tx(d, "ID"),
    date: cdate(tx(d, "IssueDateTime/DateTimeString")),
    due: cdate(terms.map((x) => tx(x, "DueDateDateTime/DateTimeString")).find(Boolean) ?? ""),
    delivery: cdate(tx(de, "ActualDeliverySupplyChainEvent/OccurrenceDateTime/DateTimeString")),
    period: period ? [cdate(tx(period, "StartDateTime/DateTimeString")), cdate(tx(period, "EndDateTime/DateTimeString"))] : null,
    currency: cur,
    notes: kids(d, "IncludedNote").map((n) => tx(n, "Content")).filter(Boolean),
    terms: terms.map((x) => tx(x, "Description")).filter(Boolean).join("\n"),
    buyerRef: tx(ag, "BuyerReference"),
    order: tx(ag, "BuyerOrderReferencedDocument/IssuerAssignedID"),
    contract: tx(ag, "ContractReferencedDocument/IssuerAssignedID"),
    preceding: kids(se, "InvoiceReferencedDocument").map((x) => tx(x, "IssuerAssignedID")).filter(Boolean).join(", "),
    seller: ciiParty(at(ag, "SellerTradeParty")),
    buyer: ciiParty(at(ag, "BuyerTradeParty")),
    payee: tx(se, "PayeeTradeParty/Name"),
    pay: {
      code: tx(pay, "TypeCode"),
      iban: tx(pay, "PayeePartyCreditorFinancialAccount/IBANID").replace(/\s/g, "").toUpperCase(),
      bic: tx(pay, "PayeeSpecifiedCreditorFinancialInstitution/BICID"),
      name: tx(pay, "PayeePartyCreditorFinancialAccount/AccountName"),
      reference: tx(se, "PaymentReference"),
      mandate: terms.map((x) => tx(x, "DirectDebitMandateID")).find(Boolean) ?? "",
    },
    items: kids(t, "IncludedSupplyChainTradeLineItem").map((l) => {
      const q = at(l, "SpecifiedLineTradeDelivery/BilledQuantity");
      const price = at(l, "SpecifiedLineTradeAgreement/NetPriceProductTradePrice");
      const s = at(l, "SpecifiedLineTradeSettlement");
      return {
        id: tx(l, "AssociatedDocumentLineDocument/LineID"),
        name: tx(l, "SpecifiedTradeProduct/Name"),
        desc: tx(l, "SpecifiedTradeProduct/Description"),
        note: tx(l, "AssociatedDocumentLineDocument/IncludedNote/Content"),
        qty: nu(q, ""),
        unit: q?.getAttribute("unitCode") ?? "",
        price: nu(price, "ChargeAmount"),
        per: nu(price, "BasisQuantity") || 1,
        rate: nu(s, "ApplicableTradeTax/RateApplicablePercent"),
        cat: tx(s, "ApplicableTradeTax/CategoryCode"),
        total: nu(s, "SpecifiedTradeSettlementLineMonetarySummation/LineTotalAmount"),
        ...(/^(GROUP|INFORMATION)$/.test(tx(l, "AssociatedDocumentLineDocument/LineStatusReasonCode")) ? { info: true } : {}),
        ...(old && !q && !s?.children.length ? { info: true } : {}),
        extras: kids(s, "SpecifiedTradeAllowanceCharge").map(ciiExtra),
      };
    }),
    extras: [...kids(se, "SpecifiedTradeAllowanceCharge").map(ciiExtra).map((e) => (old ? unsigned(e) : e)), ...kids(se, "SpecifiedLogisticsServiceCharge").map(ciiShipping)],
    taxes: kids(se, "ApplicableTradeTax").map((x) => ({ cat: tx(x, "CategoryCode"), rate: nu(x, "RateApplicablePercent"), basis: nu(x, "BasisAmount"), amount: nu(x, "CalculatedAmount"), reason: tx(x, "ExemptionReason") || tx(x, "ExemptionReasonCode") })),
    sums: {
      lines: nu(m, "LineTotalAmount"),
      allowances: or0(nu(m, "AllowanceTotalAmount")),
      charges: or0(nu(m, "ChargeTotalAmount")),
      net: nu(m, "TaxBasisTotalAmount"),
      tax: or0(nu(taxAmount, "")),
      gross: nu(m, "GrandTotalAmount"),
      prepaid: or0(nu(m, "TotalPrepaidAmount")),
      rounding: or0(nu(m, "RoundingAmount")),
      // The basic profile of ZUGFeRD 1.0 leaves this out when it equals the total.
      payable: old && !tx(m, "DuePayableAmount") ? nu(m, "GrandTotalAmount") - or0(nu(m, "TotalPrepaidAmount")) : nu(m, "DuePayableAmount"),
    },
    files: kids(ag, "AdditionalReferencedDocument").flatMap((x) => {
      const b = at(x, "AttachmentBinaryObject");
      const url = tx(x, "URIID");
      return b || url ? [{ name: b?.getAttribute("filename") || tx(x, "Name") || tx(x, "IssuerAssignedID"), mime: b?.getAttribute("mimeCode") ?? "", data: tx(b).replace(/\s/g, ""), url }] : [];
    }),
  };
}

/** XRechnung writes cash discounts as "#SKONTO#TAGE=14#PROZENT=2.00#BASISBETRAG=100.00#". Returns plain sentences. */
export function readTerms(terms: string, lang: "en" | "de", money: (n: number) => string) {
  return terms.split(/\r?\n/).map((line) => {
    const m = /^\s*#(SKONTO|VERZUG)#(.*)#\s*$/.exec(line);
    if (!m) return line;
    const f = Object.fromEntries(m[2].split("#").map((x) => x.split("=")));
    const days = Number(f.TAGE), pct = Number(f.PROZENT), base = Number(f.BASISBETRAG);
    if (!Number.isFinite(days) || !Number.isFinite(pct)) return line;
    const p = `${pct.toLocaleString(lang, { maximumFractionDigits: 3 })}${lang === "de" ? " %" : "%"}`;
    const on = f.BASISBETRAG && Number.isFinite(base) ? (lang === "de" ? ` auf ${money(base)}` : ` on ${money(base)}`) : "";
    if (m[1] === "SKONTO") return lang === "de" ? `${p} Skonto${on} bei Zahlung innerhalb von ${days} ${days === 1 ? "Tag" : "Tagen"}` : `${p} cash discount${on} if paid within ${days} ${days === 1 ? "day" : "days"}`;
    return lang === "de" ? `${p} Verzugszinsen${on} ab ${days} ${days === 1 ? "Tag" : "Tagen"} Verzug` : `${p} late payment interest${on} from ${days} ${days === 1 ? "day" : "days"} overdue`;
  }).join("\n");
}

/* ---------- checks ---------- */
const OLD_ZUGFERD = /crossindustrydocument:invoice:1p0/i;
export type Check = { id: string; state: "ok" | "warn" | "err"; args?: string[] };

export function ibanOk(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  let r = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) r = (r * 10 + Number(d)) % 97;
  return r === 1;
}
const near = (a: number, b: number, tol = 0.011) => Math.abs(a - b) <= tol;

const isDay = (d: string) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d) : null;
  return !!t && !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
/** Invoices do contain dates that do not exist (30 February). Those are shown as they are written. */
export const dayText = (d: string, lang: string) => (isDay(d) ? new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(d)) : d);

/** Today where the person is. UTC would still be yesterday shortly after midnight in Germany. */
const localDay = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
/** Arithmetic and plausibility. Not a substitute for a validator with the full rule set. */
export function check(v: Invoice, pdf?: string, today = localDay()): Check[] {
  const out: Check[] = [];
  const add = (id: string, state: Check["state"], ...args: string[]) => out.push({ id, state, args });
  const n = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "–");
  const s = v.sums;

  if (v.syntax === "TEXT") {
    // Read from the page, so only what can be worked out is checked, and nothing is said about the law.
    const gaps = [!v.seller.name && "seller", !v.number && "number", !v.date && "date", !Number.isFinite(s.gross) && "amount"].filter(Boolean) as string[];
    if (gaps.length) add("unread", "warn", gaps.join(","));
    if (Number.isFinite(s.net) && Number.isFinite(s.tax) && Number.isFinite(s.gross)) add("gross", near(s.net + s.tax, s.gross) ? "ok" : "err", n(s.net + s.tax), n(s.gross));
    if (v.pay.iban) add("iban", ibanOk(v.pay.iban) ? "ok" : "err");
    if (isDay(v.due) && v.due < today && !PAID.includes(v.pay.code)) add("due", "warn", v.due);
    return out;
  }

  const missing = [
    !v.number && "number",
    !v.date && "date",
    !v.seller.name && "seller",
    !v.seller.lines.length && "sellerAddress",
    !v.seller.vatId && !v.seller.taxId && "sellerTax",
    !v.buyer.name && "buyer",
  ].filter(Boolean) as string[];
  add("required", missing.length ? "err" : "ok", missing.join(","));
  const noDay = [v.date, v.due, v.delivery, ...(v.period ?? [])].filter((d) => d && !isDay(d));
  if (noDay.length) add("dates", "err", noDay.join(", "));
  if (!v.delivery && !v.period) add("delivery", "warn");
  if (/minimum|basicwl/i.test(v.profile)) add("profile", "warn");
  if (OLD_ZUGFERD.test(v.profile)) add("old", "warn");

  if (v.items.length) {
    const bad = v.items.filter((i) => !i.info && Number.isFinite(i.qty) && Number.isFinite(i.price) && !near((i.qty * i.price) / i.per + i.extras.reduce((a, e) => a + (e.charge ? e.amount : -e.amount), 0), i.total, 0.02));
    add("lines", bad.length ? "err" : "ok", bad.map((i) => i.id).join(", "));
    const sum = v.items.reduce((a, i) => a + (i.info ? 0 : or0(i.total)), 0);
    add("sum", near(sum, s.lines) ? "ok" : "err", n(sum), n(s.lines));
  }
  if (Number.isFinite(s.lines)) {
    const net = s.lines - s.allowances + s.charges;
    if (!near(net, s.net)) add("net", "err", n(net), n(s.net));
  }
  if (v.taxes.length) {
    const wrong = v.taxes.filter((t) => Number.isFinite(t.rate) && !near((t.basis * t.rate) / 100, t.amount, 0.02));
    const total = v.taxes.reduce((a, t) => a + or0(t.amount), 0);
    // The amounts the tax is worked out from have to add up to the net sum.
    const basis = v.taxes.reduce((a, t) => a + t.basis, 0);
    if (Number.isFinite(basis) && Number.isFinite(s.net) && !near(basis, s.net, 0.02)) add("basis", "err", n(basis), n(s.net));
    add("tax", wrong.length || !near(total, s.tax) ? "err" : "ok", wrong.map((t) => `${t.rate} %`).join(", ") || n(total));
  }
  const gross = s.net + s.tax;
  add("gross", near(gross, s.gross) ? "ok" : "err", n(gross), n(s.gross));
  const payable = s.gross - s.prepaid + s.rounding;
  if (!near(payable, s.payable)) add("payable", "err", n(payable), n(s.payable));

  if (v.pay.iban) add("iban", ibanOk(v.pay.iban) ? "ok" : "err");
  if (/^DE/.test(v.seller.vatId) && !/^DE\d{9}$/.test(v.seller.vatId.replace(/\s/g, ""))) add("vatId", "warn", v.seller.vatId);
  if (v.taxes.some((t) => t.cat === "AE")) add("reverse", "warn");
  if (isDay(v.due) && v.due < today) add("due", "warn", v.due);

  // Hybrid invoices: what a person reads in the PDF must match what the software books from the XML.
  if (pdf != null && pdf.trim().length > 40) {
    const flat = pdf.replace(/[\s'’]/g, "");
    const [i, c] = Math.abs(s.payable).toFixed(2).split(".");
    const gde = i.replace(/\B(?=(\d{3})+$)/g, ".");
    const sum = Math.abs(s.gross).toFixed(2).split(".");
    const forms = [`${i},${c}`, `${i}.${c}`, `${gde},${c}`, `${gde.replace(/\./g, ",")}.${c}`, `${sum[0]},${sum[1]}`, `${sum[0]}.${sum[1]}`, `${sum[0].replace(/\B(?=(\d{3})+$)/g, ".")},${sum[1]}`, `${sum[0].replace(/\B(?=(\d{3})+$)/g, ",")}.${sum[1]}`];
    const amount = forms.some((f) => new RegExp(`(?<![\\d.,])${f.replace(/\./g, "\\.")}(?!\\d)`).test(flat)) || forms.some((f) => flat.includes(f));
    const number = flat.toLowerCase().includes(v.number.replace(/\s/g, "").toLowerCase());
    const iban = !v.pay.iban || flat.toUpperCase().includes(v.pay.iban);
    const off = [!number && "number", !amount && "amount", !iban && "iban"].filter(Boolean) as string[];
    add("pdf", off.length ? "warn" : "ok", off.join(","));
  }
  return out;
}

/** Collected by the seller (49, 59) or already paid: a payment code would make people pay twice. */
const PAID = ["49", "59", "paid"];

/** Payload of the "GiroCode" (EPC069-12, version 002), read by German and Austrian banking apps. */
export function epc(v: Invoice): string | null {
  const credit = v.type === "381" || v.type === "261";
  if (credit || v.currency !== "EUR" || !ibanOk(v.pay.iban) || !(v.sums.payable > 0) || v.sums.payable > 999999999.99) return null;
  if (PAID.includes(v.pay.code)) return null;
  const clean = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
  const name = clean(v.pay.name || v.payee || v.seller.name, 70);
  const text = clean(v.pay.reference || v.number, 140);
  const bic = /^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(v.pay.bic) ? v.pay.bic : "";
  return ["BCD", "002", "1", "SCT", bic, name, v.pay.iban, `EUR${v.sums.payable.toFixed(2)}`, "", "", text].join("\n");
}

/** Unit prices often have more than two decimals (0.0345 per kWh); rounding them would show a wrong price. */
export function priceText(n: number, currency: string, lang: string) {
  if (!Number.isFinite(n)) return "–";
  const d = { minimumFractionDigits: 2, maximumFractionDigits: 6 };
  return /^[A-Z]{3}$/.test(currency) ? new Intl.NumberFormat(lang, { style: "currency", currency, ...d }).format(n) : `${new Intl.NumberFormat(lang, d).format(n)} ${currency}`;
}

/** Names of the unit codes (UN/ECE Rec. 20) that show up on everyday invoices. */
const UNITS: Record<string, [string, string]> = {
  C62: ["pcs", "Stk."], H87: ["pcs", "Stk."], EA: ["pcs", "Stk."], XPP: ["pcs", "Stk."], NAR: ["pcs", "Stk."], HUR: ["h", "Std."], MIN: ["min", "Min."], DAY: ["days", "Tage"], WEE: ["weeks", "Wochen"], MON: ["months", "Monate"], ANN: ["years", "Jahre"],
  KGM: ["kg", "kg"], GRM: ["g", "g"], TNE: ["t", "t"], MTR: ["m", "m"], KMT: ["km", "km"], CMT: ["cm", "cm"], MMT: ["mm", "mm"], MTK: ["m²", "m²"], MTQ: ["m³", "m³"], LTR: ["l", "l"], KWH: ["kWh", "kWh"], LS: ["flat", "pausch."], P1: ["%", "%"], SET: ["sets", "Sets"], PR: ["pairs", "Paar"], XPK: ["packs", "Pakete"], XBX: ["boxes", "Kartons"],
};
export const unitName = (code: string, de: boolean) => UNITS[code]?.[de ? 1 : 0] ?? code;

/** "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" → "XRechnung 3.0" */
export function profileName(v: Invoice, fromPdf: boolean) {
  const p = v.profile.toLowerCase();
  const x = /xrechnung_(\d+\.\d+)/.exec(p);
  if (x) return `XRechnung ${x[1]}${fromPdf ? " (ZUGFeRD)" : ""}`;
  if (OLD_ZUGFERD.test(p)) return ["ZUGFeRD 1.0", /:(basic|comfort|extended)\b/.exec(p)?.[1].replace(/^./, (c) => c.toUpperCase())].filter(Boolean).join(" · ");
  const base = fromPdf || /factur-x|zugferd|ferd/.test(p) ? "ZUGFeRD / Factur-X" : /peppol/.test(p) ? "Peppol BIS" : "EN 16931";
  const lvl = /minimum/.test(p) ? "Minimum" : /basicwl/.test(p) ? "Basic WL" : /basic/.test(p) ? "Basic" : /extended/.test(p) ? "Extended" : base.startsWith("ZUG") ? "EN 16931" : "";
  return [base, lvl].filter(Boolean).join(" · ");
}
