const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ethers } = require("ethers");
const C = require("../frontend/core");
test("CRT inputs preserve exact 18-decimal precision", () => {
  assert.equal(C.amount("0.000000000000000001"), 1n);
  assert.equal(C.amount("123456.123456789012345678"), 123456123456789012345678n);
});
test("reject malformed, negative, zero and out-of-range amounts", () => {
  for (const input of ["0", "-1", "1e18", "NaN", "1,000", "1.0000000000000000001", "9".repeat(90)])
    assert.throws(() => C.amount(input));
});
test("quantity validation does not round values through floating point", () => {
  assert.equal(C.integer("9007199254740993"), 9007199254740993n);
  for (const input of ["0", "-1", "1.2", "2e3", "9".repeat(80)])
    assert.throws(() => C.integer(input));
});
test("invalid checksum and zero addresses are rejected", () => {
  assert.throws(() => C.address(ethers.ZeroAddress));
  assert.throws(() => C.address("student"));
  assert.equal(
    C.address("0x0000000000000000000000000000000000000001"),
    "0x0000000000000000000000000000000000000001",
  );
});
test("formatted token values keep large integers and flag rounded fractions", () => {
  assert.equal(C.format(ethers.parseEther("1000000")), "1,000,000");
  assert.equal(C.format(1n), "≈ 0");
  assert.equal(C.format(ethers.parseEther("10.125")), "10.125");
});
test("purchase checks stock before balance and computes the exact total", () => {
  const item = { price: ethers.parseEther("10"), stock: 2n, active: true };
  assert.equal(
    C.validatePurchase(item, 2n, ethers.parseEther("20"), false, false),
    ethers.parseEther("20"),
  );
  assert.throws(() => C.validatePurchase(item, 3n, 0n, false, false), /stock/);
  assert.throws(() => C.validatePurchase(item, 1n, 0n, false, false), /balance/);
});
test("paused and hidden orders are blocked before requesting approval", () => {
  const item = { price: 1n, stock: 2n, active: true };
  assert.throws(() => C.validatePurchase(item, 1n, 2n, true, false), /paused/);
  assert.throws(() => C.validatePurchase(item, 1n, 2n, false, true), /closed/);
  assert.throws(
    () => C.validatePurchase({ ...item, active: false }, 1n, 2n, false, false),
    /unavailable/,
  );
});
