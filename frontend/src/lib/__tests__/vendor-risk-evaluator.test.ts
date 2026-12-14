import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VENDOR_CHECKLIST,
  evaluateVendorContract,
  type ContractChecklist,
} from '../vendor-risk-evaluator.ts';

test('evaluateVendorContract marks In-house placement as Low Risk with minimal score', () => {
  const res = evaluateVendorContract({
    ...DEFAULT_VENDOR_CHECKLIST,
    placementType: 'In-house',
  });
  assert.equal(res.riskScore, 10);
  assert.equal(res.riskLevel, 'Low Risk');
  assert.equal(res.redFlags.length, 0);
  assert.ok(res.statutoryNotes.length > 0);
});

test('evaluateVendorContract scores clean vendor contract at 0 Low Risk', () => {
  const res = evaluateVendorContract(DEFAULT_VENDOR_CHECKLIST);
  assert.equal(res.riskScore, 0);
  assert.equal(res.riskLevel, 'Low Risk');
  assert.equal(res.redFlags.length, 0);
});

test('evaluateVendorContract detects multiple statutory red flags as High Risk capped at 100', () => {
  const highRisk: ContractChecklist = {
    placementType: 'Vendor / Outsource',
    pp35SeveranceGuaranteed: false,
    benchPolicy: 'unpaid',
    overtimeClause: 'unpaid_professional',
    laptopProvision: 'byod_unpaid',
    clientBuyoutPenalty: 'excessive_fine',
    bpjsWageReporting: 'umr_minimum',
  };
  const res = evaluateVendorContract(highRisk);
  assert.equal(res.riskScore, 100);
  assert.equal(res.riskLevel, 'High Risk');
  assert.equal(res.redFlags.length, 6);
  assert.equal(res.negotiationPoints.length, 6);
});
