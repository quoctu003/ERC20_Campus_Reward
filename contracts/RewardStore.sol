// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Reward Store - spend Campus Token on campus items
/// @notice Purchases transfer tokens to the store treasury. Delivery is tracked off-chain.
contract RewardStore is AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant STORE_MANAGER_ROLE = keccak256("STORE_MANAGER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    struct Item {
        string name;
        uint256 price; // In CRT base units (18 decimals).
        uint256 stock;
        bool active;
    }

    IERC20 public immutable token;
    mapping(uint256 => Item) public items;
    uint256 public nextItemId = 1;
    uint256 public nextOrderId = 1;

    event ItemListed(uint256 indexed itemId, string name, uint256 price, uint256 stock);
    event ItemRestocked(uint256 indexed itemId, uint256 additional, uint256 newStock);
    event ItemPriceUpdated(uint256 indexed itemId, uint256 oldPrice, uint256 newPrice);
    event ItemStatusChanged(uint256 indexed itemId, bool active);
    event RewardRedeemed(
        uint256 indexed orderId,
        address indexed student,
        uint256 indexed itemId,
        uint256 quantity,
        uint256 totalPrice
    );
    event TreasuryWithdrawal(address indexed recipient, uint256 amount);

    constructor(address tokenAddress, address admin) {
        require(tokenAddress != address(0), "Invalid token");
        require(admin != address(0), "Invalid admin");
        require(tokenAddress.code.length > 0, "Token has no code");
        token = IERC20(tokenAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(STORE_MANAGER_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    function addItem(string calldata name, uint256 price, uint256 stock)
        external
        onlyRole(STORE_MANAGER_ROLE)
        returns (uint256 itemId)
    {
        require(bytes(name).length != 0, "Name required");
        require(price > 0, "Price must be positive");
        require(stock > 0, "Stock must be positive");
        itemId = nextItemId++;
        items[itemId] = Item(name, price, stock, true);
        emit ItemListed(itemId, name, price, stock);
    }

    function restockItem(uint256 itemId, uint256 additional)
        external
        onlyRole(STORE_MANAGER_ROLE)
    {
        _requireItem(itemId);
        require(additional > 0, "Invalid quantity");
        items[itemId].stock += additional;
        emit ItemRestocked(itemId, additional, items[itemId].stock);
    }

    function updateItemPrice(uint256 itemId, uint256 newPrice)
        external
        onlyRole(STORE_MANAGER_ROLE)
    {
        _requireItem(itemId);
        require(newPrice > 0, "Price must be positive");
        uint256 oldPrice = items[itemId].price;
        items[itemId].price = newPrice;
        emit ItemPriceUpdated(itemId, oldPrice, newPrice);
    }

    function setItemActive(uint256 itemId, bool active)
        external
        onlyRole(STORE_MANAGER_ROLE)
    {
        _requireItem(itemId);
        require(items[itemId].active != active, "Status unchanged");
        items[itemId].active = active;
        emit ItemStatusChanged(itemId, active);
    }

    /// @dev Requires the student to approve the store first (ERC20 allowance).
    function redeem(uint256 itemId, uint256 quantity)
        external
        whenNotPaused
        nonReentrant
    {
        _requireItem(itemId);
        require(quantity > 0, "Invalid quantity");
        Item storage item = items[itemId];
        require(item.active, "Item inactive");
        require(item.stock >= quantity, "Out of stock");

        uint256 totalPrice = item.price * quantity;
        item.stock -= quantity; // Effects before interaction; reverts if transfer fails.
        token.safeTransferFrom(msg.sender, address(this), totalPrice);
        uint256 orderId = nextOrderId++;
        emit RewardRedeemed(orderId, msg.sender, itemId, quantity, totalPrice);
    }

    /// @notice Move spent CRT from the treasury; does not mint new tokens.
    function withdrawRevenue(address recipient, uint256 amount)
        external
        onlyRole(STORE_MANAGER_ROLE)
        nonReentrant
    {
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Invalid amount");
        token.safeTransfer(recipient, amount);
        emit TreasuryWithdrawal(recipient, amount);
    }

    function pauseStore() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpauseStore() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function _requireItem(uint256 itemId) private view {
        require(itemId > 0 && itemId < nextItemId, "Item not found");
    }
}
