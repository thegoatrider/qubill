import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateGstPaise,
  formatPaise,
  generateInvoiceNumber,
  getIndianStateName,
  isValidGstin,
  paiseToIndianWords,
} from "../src/lib/gst.ts";

describe("GST calculation & invoice helpers", () => {
  it("splits intra-state 18% GST evenly into CGST + SGST", () => {
    const gst = calculateGstPaise(1000, 18, "29", "29");
    assert.equal(gst.isIntraState, true);
    assert.equal(gst.subtotalPaise, 100000);
    assert.equal(gst.taxPaise, 18000);
    assert.equal(gst.cgstPaise, 9000);
    assert.equal(gst.sgstPaise, 9000);
    assert.equal(gst.igstPaise, 0);
    assert.equal(gst.totalPaise, 118000);
  });

  it("applies inter-state 18% GST as IGST when state codes differ", () => {
    const gst = calculateGstPaise(1000, 18, "29", "27");
    assert.equal(gst.isIntraState, false);
    assert.equal(gst.cgstPaise, 0);
    assert.equal(gst.sgstPaise, 0);
    assert.equal(gst.igstPaise, 18000);
    assert.equal(gst.totalPaise, 118000);
  });

  it("formats paise into INR cleanly and generates structured invoice numbers", () => {
    assert.equal(formatPaise(118000, "INR"), "₹1,180.00");
    const inv = generateInvoiceNumber(new Date("2026-12-03T00:00:00Z"), "424242");
    assert.equal(inv, "INV-202612-424242");
  });

  it("validates Indian GSTIN format, resolves state names, and formats paise into Indian words", () => {
    assert.equal(isValidGstin("29ABCDE1234F1Z5"), true);
    assert.equal(isValidGstin(""), true);
    assert.equal(isValidGstin("INVALID123"), false);
    assert.equal(getIndianStateName("29"), "Karnataka (29)");
    assert.equal(
      paiseToIndianWords(176882),
      "Rupees One Thousand Seven Hundred Sixty Eight and Eighty Two Paise Only"
    );
    assert.equal(paiseToIndianWords(10000000), "Rupees One Lakh Only");
  });
});
