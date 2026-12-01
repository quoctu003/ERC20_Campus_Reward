/* Shared exact-value validation. No wallet or network side effects. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("ethers"));
  else root.CampusCore = factory(root.ethers);
})(typeof globalThis !== "undefined" ? globalThis : this, function (ethers) {
  "use strict";
  function amount(raw) {
    const value = String(raw).trim();
    if (!/^\d+(\.\d{1,18})?$/.test(value))
      throw new Error("Enter a positive CRT amount with up to 18 decimal places.");
    const result = ethers.parseUnits(value, 18);
    if (result <= 0n || result > ethers.MaxUint256)
      throw new Error("The CRT amount is outside the supported range.");
    return result;
  }
  function integer(raw) {
    if (!/^[1-9]\d*$/.test(String(raw))) throw new Error("Enter a positive whole number.");
    const result = BigInt(raw);
    if (result > ethers.MaxUint256) throw new Error("The number is too large.");
    return result;
  }
  function address(raw) {
    const value = String(raw).trim();
    if (!ethers.isAddress(value) || value.toLowerCase() === ethers.ZeroAddress)
      throw new Error("Enter a valid, non-zero Ethereum address.");
    return ethers.getAddress(value);
  }
  function format(value, precision = 6) {
    const exact = ethers.formatUnits(value, 18);
    const [whole, fraction = ""] = exact.split(".");
    const shown = fraction.slice(0, precision).replace(/0+$/, "");
    const abbreviated = /[1-9]/.test(fraction.slice(precision));
    return (
      (abbreviated ? "≈ " : "") +
      whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
      (shown ? "." + shown : "")
    );
  }
  function short(value) {
    return value ? value.slice(0, 6) + "…" + value.slice(-4) : "Not connected";
  }
  function validatePurchase(item, quantity, balance, tokenPaused, storePaused) {
    if (tokenPaused)
      throw new Error("Token transfers are paused. An authorized pauser must resume the token.");
    if (storePaused)
      throw new Error("The store is temporarily closed. Please try again after it reopens.");
    if (!item.active) throw new Error("This item is currently unavailable.");
    if (quantity <= 0n) throw new Error("Enter a positive whole number.");
    if (quantity > item.stock) throw new Error("There is not enough stock for this quantity.");
    const total = item.price * quantity;
    if (total > ethers.MaxUint256) throw new Error("The order total is too large.");
    if (balance < total) throw new Error("Your CRT balance is too low for this order.");
    return total;
  }
  return { amount, integer, address, format, short, validatePurchase };
});
