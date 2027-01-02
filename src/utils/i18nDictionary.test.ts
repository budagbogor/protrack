import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { translateUiText } from "../i18n/enDictionary";

describe("i18n enDictionary translateUiText", () => {
  it("translates exact Indonesian UI phrases accurately", () => {
    assert.equal(translateUiText("Ringkasan Eksekutif"), "Executive Summary");
    assert.equal(translateUiText("Rencana Kerja"), "Action Plans");
    assert.equal(translateUiText("Berisiko"), "At Risk");
    assert.equal(translateUiText("Belum Mulai"), "Not Started");
    assert.equal(translateUiText("Mulai Project Baru"), "Start New Project");
    assert.equal(translateUiText("Kepala Divisi"), "Dept Lead");
    assert.equal(translateUiText("Simpan & Buka Rencana Kerja"), "Save & Open Action Plans");
  });

  it("translates dynamic UI counters and status phrases", () => {
    assert.equal(translateUiText("1 Project tersimpan"), "1 Saved Project");
    assert.equal(translateUiText("3 Project tersimpan"), "3 Saved Projects");
    assert.equal(translateUiText("KPI Bersama (3)"), "Shared KPIs (3)");
    assert.equal(translateUiText("Total Bobot: 100%"), "Total Weight: 100%");
    assert.equal(translateUiText("Telat Mulai 2h"), "Late Start 2d");
    assert.equal(
      translateUiText("Prioritas Kritis (7 Hari Ke Depan)"),
      "Critical Priorities (Next 7 Days)"
    );
    assert.equal(translateUiText("Status: Belum Mulai"), "Status: Not Started");
    assert.equal(translateUiText("Hari 3/90"), "Day 3/90");
    assert.equal(translateUiText("Draft tersimpan otomatis · 10:15"), "Draft auto-saved · 10:15");
  });

  it("preserves whitespace and leaves user-entered data untouched", () => {
    assert.equal(translateUiText("  Rencana Kerja  "), "  Action Plans  ");
    assert.equal(translateUiText("understel"), "understel");
    assert.equal(translateUiText("survey"), "survey");
    assert.equal(translateUiText("budi"), "budi");
    assert.equal(translateUiText("peningkatan unit entry"), "peningkatan unit entry");
  });
});
