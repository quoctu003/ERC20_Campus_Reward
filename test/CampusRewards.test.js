const { expect } = require("chai");
const { ethers } = require("hardhat");

const CRT = (value) => ethers.parseUnits(String(value), 18);

describe("Team 9 | CampusToken + RewardStore", function () {
  let admin, studentA, studentB, outsider, token, store;

  beforeEach(async function () {
    [admin, studentA, studentB, outsider] = await ethers.getSigners();
    token = await ethers.deployContract("CampusToken", [admin.address]);
    await token.waitForDeployment();
    store = await ethers.deployContract("RewardStore", [await token.getAddress(), admin.address]);
    await store.waitForDeployment();
    await (await store.addItem("Notebook", CRT(25), 10)).wait();
  });

  describe("ERC-20, rewards, and roles", function () {
    it("starts with capped, zero-supply CRT and explicit admin roles", async function () {
      expect(await token.name()).to.equal("Campus Reward Token");
      expect(await token.symbol()).to.equal("CRT");
      expect(await token.decimals()).to.equal(18n);
      expect(await token.totalSupply()).to.equal(0n);
      expect(await token.cap()).to.equal(CRT(1_000_000));
      expect(await token.hasRole(await token.REWARDER_ROLE(), admin.address)).to.equal(true);
      expect(await token.hasRole(await token.REWARDER_ROLE(), outsider.address)).to.equal(false);
    });

    it("rewards attendance and emits an audit event", async function () {
      await expect(token.issueReward(studentA.address, CRT(100), "Attendance 2026-11-20"))
        .to.emit(token, "RewardIssued")
        .withArgs(studentA.address, CRT(100), admin.address, "Attendance 2026-11-20");
      expect(await token.balanceOf(studentA.address)).to.equal(CRT(100));
      expect(await token.totalSupply()).to.equal(CRT(100));
    });

    it("allows students to transfer ERC-20 tokens", async function () {
      await (await token.issueReward(studentA.address, CRT(100), "Achievement")).wait();
      await expect(token.connect(studentA).transfer(studentB.address, CRT(30)))
        .to.emit(token, "Transfer").withArgs(studentA.address, studentB.address, CRT(30));
      expect(await token.balanceOf(studentA.address)).to.equal(CRT(70));
      expect(await token.balanceOf(studentB.address)).to.equal(CRT(30));
    });

    it("rejects minting by users without REWARDER_ROLE", async function () {
      await expect(token.connect(outsider).issueReward(studentA.address, CRT(1), "Fake"))
        .to.be.reverted;
    });

    it("rejects invalid reward arguments", async function () {
      await expect(token.issueReward(ethers.ZeroAddress, CRT(1), "Attendance"))
        .to.be.revertedWith("Invalid student");
      await expect(token.issueReward(studentA.address, 0, "Attendance"))
        .to.be.revertedWith("Zero reward");
      await expect(token.issueReward(studentA.address, CRT(1), ""))
        .to.be.revertedWith("Reason required");
    });

    it("caps the maximum supply", async function () {
      await (await token.issueReward(studentA.address, CRT(1_000_000), "Capped issuance")).wait();
      await expect(token.issueReward(studentA.address, 1, "Exceeds cap"))
        .to.be.reverted;
    });

    it("pauses minting and transfers until authorized unpause", async function () {
      await (await token.issueReward(studentA.address, CRT(100), "Attendance")).wait();
      await expect(token.connect(outsider).pause()).to.be.reverted;
      await (await token.pause()).wait();
      expect(await token.paused()).to.equal(true);
      await expect(token.issueReward(studentB.address, CRT(1), "Attendance"))
        .to.be.reverted;
      await expect(token.connect(studentA).transfer(studentB.address, CRT(1)))
        .to.be.reverted;
      await (await token.unpause()).wait();
      await (await token.connect(studentA).transfer(studentB.address, CRT(1))).wait();
      expect(await token.balanceOf(studentB.address)).to.equal(CRT(1));
    });
  });

  describe("Reward catalog and redemptions", function () {
    beforeEach(async function () {
      await (await token.issueReward(studentA.address, CRT(200), "Attendance")).wait();
    });

    it("restricts product management to the manager", async function () {
      await expect(store.connect(outsider).addItem("Sneaky item", CRT(1), 99))
        .to.be.reverted;
      await expect(store.connect(studentA).restockItem(1, 2)).to.be.reverted;
      await expect(store.connect(studentA).setItemActive(1, false)).to.be.reverted;
    });

    it("rejects invalid products and unknown item IDs", async function () {
      await expect(store.addItem("", CRT(1), 1)).to.be.revertedWith("Name required");
      await expect(store.addItem("Free", 0, 1)).to.be.revertedWith("Price must be positive");
      await expect(store.addItem("Empty", CRT(1), 0)).to.be.revertedWith("Stock must be positive");
      await expect(store.restockItem(123, 1)).to.be.revertedWith("Item not found");
    });

    it("requires ERC-20 allowance before a redemption", async function () {
      await expect(store.connect(studentA).redeem(1, 1)).to.be.reverted;
      expect((await store.items(1)).stock).to.equal(10n);
    });

    it("debits tokens, reduces stock, and emits redemption event", async function () {
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(50))).wait();
      await expect(store.connect(studentA).redeem(1, 2))
        .to.emit(store, "RewardRedeemed")
        .withArgs(1, studentA.address, 1, 2, CRT(50));
      expect((await store.items(1)).stock).to.equal(8n);
      expect(await token.balanceOf(studentA.address)).to.equal(CRT(150));
      expect(await token.balanceOf(await store.getAddress())).to.equal(CRT(50));
      expect(await store.nextOrderId()).to.equal(2n);
    });

    it("rejects out-of-stock and zero-quantity redemptions", async function () {
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(200))).wait();
      await expect(store.connect(studentA).redeem(1, 11)).to.be.revertedWith("Out of stock");
      await expect(store.connect(studentA).redeem(1, 0)).to.be.revertedWith("Invalid quantity");
      await expect(store.connect(studentA).redeem(999, 1)).to.be.revertedWith("Item not found");
    });

    it("rejects inactive items, allows restock and price changes", async function () {
      await (await store.setItemActive(1, false)).wait();
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(200))).wait();
      await expect(store.connect(studentA).redeem(1, 1)).to.be.revertedWith("Item inactive");
      await (await store.setItemActive(1, true)).wait();
      await (await store.restockItem(1, 5)).wait();
      await (await store.updateItemPrice(1, CRT(20))).wait();
      expect((await store.items(1)).stock).to.equal(15n);
      expect((await store.items(1)).price).to.equal(CRT(20));
    });

    it("pauses only store purchases with authorized manager", async function () {
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(50))).wait();
      await expect(store.connect(outsider).pauseStore()).to.be.reverted;
      await (await store.pauseStore()).wait();
      await expect(store.connect(studentA).redeem(1, 1)).to.be.reverted;
      await (await store.unpauseStore()).wait();
      await (await store.connect(studentA).redeem(1, 1)).wait();
      expect((await store.items(1)).stock).to.equal(9n);
    });

    it("prevents redemption while CRT itself is paused", async function () {
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(50))).wait();
      await (await token.pause()).wait();
      await expect(store.connect(studentA).redeem(1, 1)).to.be.reverted;
      expect((await store.items(1)).stock).to.equal(10n);
    });

    it("allows manager to withdraw spent token treasury", async function () {
      await (await token.connect(studentA).approve(await store.getAddress(), CRT(25))).wait();
      await (await store.connect(studentA).redeem(1, 1)).wait();
      await expect(store.connect(outsider).withdrawRevenue(admin.address, CRT(1)))
        .to.be.reverted;
      await expect(store.withdrawRevenue(admin.address, CRT(25)))
        .to.emit(store, "TreasuryWithdrawal").withArgs(admin.address, CRT(25));
      expect(await token.balanceOf(admin.address)).to.equal(CRT(25));
    });
  });
});
