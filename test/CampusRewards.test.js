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
        .to.emit(token, "Transfer")
        .withArgs(studentA.address, studentB.address, CRT(30));
      expect(await token.balanceOf(studentA.address)).to.equal(CRT(70));
      expect(await token.balanceOf(studentB.address)).to.equal(CRT(30));
    });

    it("rejects minting by users without REWARDER_ROLE", async function () {
      await expect(token.connect(outsider).issueReward(studentA.address, CRT(1), "Fake")).to.be
        .reverted;
    });

    it("rejects invalid reward arguments", async function () {
      await expect(token.issueReward(ethers.ZeroAddress, CRT(1), "Attendance")).to.be.revertedWith(
        "Invalid student",
      );
      await expect(token.issueReward(studentA.address, 0, "Attendance")).to.be.revertedWith(
        "Zero reward",
      );
      await expect(token.issueReward(studentA.address, CRT(1), "")).to.be.revertedWith(
        "Reason required",
      );
    });

    it("caps the maximum supply", async function () {
      await (await token.issueReward(studentA.address, CRT(1_000_000), "Capped issuance")).wait();
      await expect(token.issueReward(studentA.address, 1, "Exceeds cap")).to.be.reverted;
    });

    it("pauses minting and transfers until authorized unpause", async function () {
      await (await token.issueReward(studentA.address, CRT(100), "Attendance")).wait();
      await expect(token.connect(outsider).pause()).to.be.reverted;
      await (await token.pause()).wait();
      expect(await token.paused()).to.equal(true);
      await expect(token.issueReward(studentB.address, CRT(1), "Attendance")).to.be.reverted;
      await expect(token.connect(studentA).transfer(studentB.address, CRT(1))).to.be.reverted;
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
      await expect(store.connect(outsider).addItem("Sneaky item", CRT(1), 99)).to.be.reverted;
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
      await expect(store.connect(outsider).withdrawRevenue(admin.address, CRT(1))).to.be.reverted;
      await expect(store.withdrawRevenue(admin.address, CRT(25)))
        .to.emit(store, "TreasuryWithdrawal")
        .withArgs(admin.address, CRT(25));
      expect(await token.balanceOf(admin.address)).to.equal(CRT(25));
    });
  });
});

describe("Campus Rewards | security and accounting", function () {
  let admin, student, recipient, delegate, token, store;
  beforeEach(async function () {
    [admin, student, recipient, delegate] = await ethers.getSigners();
    token = await ethers.deployContract("CampusToken", [admin.address]);
    store = await ethers.deployContract("RewardStore", [await token.getAddress(), admin.address]);
    await store.addItem("Notebook", CRT("10"), 3);
    await token.issueReward(student.address, CRT("20"), "Attendance");
  });

  it("rejects zero administrators and invalid token dependencies at deployment", async function () {
    await expect(ethers.deployContract("CampusToken", [ethers.ZeroAddress])).to.be.revertedWith(
      "Invalid admin",
    );
    await expect(
      ethers.deployContract("RewardStore", [ethers.ZeroAddress, admin.address]),
    ).to.be.revertedWith("Invalid token");
    await expect(
      ethers.deployContract("RewardStore", [student.address, admin.address]),
    ).to.be.revertedWith("Token has no code");
    await expect(
      ethers.deployContract("RewardStore", [await token.getAddress(), ethers.ZeroAddress]),
    ).to.be.revertedWith("Invalid admin");
  });
  it("enforces the exact authorization error for unauthorized reward issuance", async function () {
    await expect(token.connect(student).issueReward(recipient.address, 1n, "Invalid"))
      .to.be.revertedWithCustomError(token, "AccessControlUnauthorizedAccount")
      .withArgs(student.address, await token.REWARDER_ROLE());
  });
  it("grants and revokes reward authority without granting pause authority", async function () {
    const role = await token.REWARDER_ROLE();
    await expect(token.grantRole(role, delegate.address))
      .to.emit(token, "RoleGranted")
      .withArgs(role, delegate.address, admin.address);
    await token.connect(delegate).issueReward(recipient.address, CRT("1"), "Achievement");
    await expect(token.connect(delegate).pause()).to.be.revertedWithCustomError(
      token,
      "AccessControlUnauthorizedAccount",
    );
    await expect(token.revokeRole(role, delegate.address))
      .to.emit(token, "RoleRevoked")
      .withArgs(role, delegate.address, admin.address);
    await expect(
      token.connect(delegate).issueReward(recipient.address, 1n, "Revoked"),
    ).to.be.revertedWithCustomError(token, "AccessControlUnauthorizedAccount");
    expect(await token.balanceOf(recipient.address)).to.equal(CRT("1"));
  });
  it("prevents students from granting themselves administrative roles", async function () {
    await expect(token.connect(student).grantRole(await token.REWARDER_ROLE(), student.address))
      .to.be.revertedWithCustomError(token, "AccessControlUnauthorizedAccount")
      .withArgs(student.address, ethers.ZeroHash);
    await expect(
      store.connect(student).grantRole(await store.STORE_MANAGER_ROLE(), student.address),
    ).to.be.revertedWithCustomError(store, "AccessControlUnauthorizedAccount");
  });
  it("rejects a cap overflow without changing supply or the recipient balance", async function () {
    const cap = await token.cap();
    await expect(token.issueReward(recipient.address, cap, "Overflow"))
      .to.be.revertedWithCustomError(token, "ERC20ExceededCap")
      .withArgs(cap + CRT("20"), cap);
    expect(await token.totalSupply()).to.equal(CRT("20"));
    expect(await token.balanceOf(recipient.address)).to.equal(0n);
  });
  it("rejects insufficient-balance transfers and the zero recipient", async function () {
    await expect(token.connect(student).transfer(recipient.address, CRT("21")))
      .to.be.revertedWithCustomError(token, "ERC20InsufficientBalance")
      .withArgs(student.address, CRT("20"), CRT("21"));
    await expect(
      token.connect(student).transfer(ethers.ZeroAddress, 1n),
    ).to.be.revertedWithCustomError(token, "ERC20InvalidReceiver");
    expect(await token.balanceOf(student.address)).to.equal(CRT("20"));
  });
  it("rolls back stock, order ID, allowance and balances if payment lacks funds", async function () {
    await token.connect(student).approve(await store.getAddress(), CRT("30"));
    await expect(store.connect(student).redeem(1, 3)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientBalance",
    );
    expect((await store.items(1)).stock).to.equal(3n);
    expect(await store.nextOrderId()).to.equal(1n);
    expect(await token.allowance(student.address, await store.getAddress())).to.equal(CRT("30"));
    expect(await token.balanceOf(student.address)).to.equal(CRT("20"));
    expect(await token.balanceOf(await store.getAddress())).to.equal(0n);
  });
  it("rolls back an order when the spending allowance is too small", async function () {
    await token.connect(student).approve(await store.getAddress(), CRT("5"));
    await expect(store.connect(student).redeem(1, 1))
      .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
      .withArgs(await store.getAddress(), CRT("5"), CRT("10"));
    expect((await store.items(1)).stock).to.equal(3n);
    expect(await store.nextOrderId()).to.equal(1n);
    expect(await token.allowance(student.address, await store.getAddress())).to.equal(CRT("5"));
  });
  it("consumes exact allowance and preserves total supply during redemption", async function () {
    const address = await store.getAddress();
    await expect(token.connect(student).approve(address, CRT("20")))
      .to.emit(token, "Approval")
      .withArgs(student.address, address, CRT("20"));
    await store.connect(student).redeem(1, 2);
    expect(await token.allowance(student.address, address)).to.equal(0n);
    expect(await token.totalSupply()).to.equal(CRT("20"));
    expect(await token.balanceOf(student.address)).to.equal(0n);
    expect(await token.balanceOf(address)).to.equal(CRT("20"));
  });
  it("handles the final stock unit and rejects the next order", async function () {
    await store.addItem("Last voucher", CRT("5"), 1);
    await token.connect(student).approve(await store.getAddress(), CRT("20"));
    await store.connect(student).redeem(2, 1);
    await expect(store.connect(student).redeem(2, 1)).to.be.revertedWith("Out of stock");
    expect((await store.items(2)).stock).to.equal(0n);
    expect(await store.nextOrderId()).to.equal(2n);
    expect(await token.balanceOf(student.address)).to.equal(CRT("15"));
  });
  it("emits meaningful catalog events and rejects invalid inventory updates", async function () {
    await expect(store.restockItem(1, 2)).to.emit(store, "ItemRestocked").withArgs(1, 2, 5);
    await expect(store.updateItemPrice(1, CRT("12")))
      .to.emit(store, "ItemPriceUpdated")
      .withArgs(1, CRT("10"), CRT("12"));
    await expect(store.setItemActive(1, false))
      .to.emit(store, "ItemStatusChanged")
      .withArgs(1, false);
    await expect(store.setItemActive(1, false)).to.be.revertedWith("Status unchanged");
    await expect(store.updateItemPrice(1, 0)).to.be.revertedWith("Price must be positive");
    await expect(store.restockItem(1, 0)).to.be.revertedWith("Invalid quantity");
    await expect(store.connect(student).updateItemPrice(1, 1)).to.be.revertedWithCustomError(
      store,
      "AccessControlUnauthorizedAccount",
    );
  });
  it("keeps store pause separate from token transfers and administrative controls", async function () {
    await expect(store.pauseStore()).to.emit(store, "Paused").withArgs(admin.address);
    await token.connect(student).transfer(recipient.address, CRT("1"));
    await store.restockItem(1, 1);
    await expect(store.connect(student).redeem(1, 1)).to.be.revertedWithCustomError(
      store,
      "EnforcedPause",
    );
    await expect(store.connect(student).unpauseStore()).to.be.revertedWithCustomError(
      store,
      "AccessControlUnauthorizedAccount",
    );
    await expect(store.unpauseStore()).to.emit(store, "Unpaused").withArgs(admin.address);
    expect(await token.balanceOf(recipient.address)).to.equal(CRT("1"));
  });
  it("allows approval while the token is paused but blocks spending and unauthorized resume", async function () {
    await expect(token.pause()).to.emit(token, "Paused").withArgs(admin.address);
    await token.connect(student).approve(await store.getAddress(), CRT("10"));
    await expect(store.connect(student).redeem(1, 1)).to.be.revertedWithCustomError(
      token,
      "EnforcedPause",
    );
    await expect(token.connect(student).unpause()).to.be.revertedWithCustomError(
      token,
      "AccessControlUnauthorizedAccount",
    );
    await expect(token.unpause()).to.emit(token, "Unpaused").withArgs(admin.address);
    await store.connect(student).redeem(1, 1);
    expect(await token.balanceOf(student.address)).to.equal(CRT("10"));
  });
  it("validates withdrawals and distinguishes store pause from token pause", async function () {
    await token.connect(student).approve(await store.getAddress(), CRT("10"));
    await store.connect(student).redeem(1, 1);
    await expect(store.withdrawRevenue(ethers.ZeroAddress, 1)).to.be.revertedWith(
      "Invalid recipient",
    );
    await expect(store.withdrawRevenue(admin.address, 0)).to.be.revertedWith("Invalid amount");
    await expect(store.withdrawRevenue(admin.address, CRT("11"))).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientBalance",
    );
    await token.pause();
    await expect(store.withdrawRevenue(admin.address, CRT("10"))).to.be.revertedWithCustomError(
      token,
      "EnforcedPause",
    );
    await token.unpause();
    await store.pauseStore();
    await expect(store.withdrawRevenue(admin.address, CRT("10")))
      .to.emit(store, "TreasuryWithdrawal")
      .withArgs(admin.address, CRT("10"));
    expect(await token.totalSupply()).to.equal(CRT("20"));
  });
});
