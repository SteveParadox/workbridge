import test from "node:test";
import assert from "node:assert/strict";
import { parseJobRequirements } from "../lib/job-requirements.mjs";

test("existing multiline requirements become separate list items", () => {
  assert.deepEqual(parseJobRequirements("Good communication and writing skills.\nBasic knowledge of social media platforms.\nAbility to engage and interact with customers online."), [
    "Good communication and writing skills.", "Basic knowledge of social media platforms.", "Ability to engage and interact with customers online."
  ]);
});
test("handles CRLF, CR, blank lines and surrounding spaces", () => {
  assert.deepEqual(parseJobRequirements("  First \r\n\r\n Second\r Third\n "), ["First", "Second", "Third"]);
});
test("removes existing list markers without doubling bullets", () => {
  assert.deepEqual(parseJobRequirements("- First\n* Second\n+ Third\n•Fourth\n1. Fifth\n2) Sixth"), ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"]);
});
test("preserves sentences, qualifications and punctuation within an item", () => {
  assert.deepEqual(parseJobRequirements("B.Sc. or equivalent. Experience preferred.\n3+ years of experience\n-10°C certification\nC++ knowledge"), ["B.Sc. or equivalent. Experience preferred.", "3+ years of experience", "-10°C certification", "C++ knowledge"]);
});
test("omits blank requirements and marker-only Unicode bullets", () => {
  assert.deepEqual(parseJobRequirements(" \n\r\t"), []);
  assert.deepEqual(parseJobRequirements("•\n◦\n "), []);
});
test("keeps markup as literal text for React to escape", () => {
  assert.deepEqual(parseJobRequirements("<script>alert(1)</script>\nHTML & CSS"), ["<script>alert(1)</script>", "HTML & CSS"]);
});
