// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/// @title Campus Token - ERC-20 reward points for students
/// @notice Educational local-Ganache demo, not a production-audited token.
contract CampusToken is ERC20, ERC20Capped, ERC20Pausable, AccessControl {
    bytes32 public constant REWARDER_ROLE = keccak256("REWARDER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    uint256 public constant MAX_SUPPLY = 1_000_000 * 10 ** 18;

    event RewardIssued(
        address indexed student,
        uint256 amount,
        address indexed issuer,
        string reason
    );

    constructor(address admin)
        ERC20("Campus Reward Token", "CRT")
        ERC20Capped(MAX_SUPPLY)
    {
        require(admin != address(0), "Invalid admin");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(REWARDER_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    /// @notice Reward attendance or academic achievements; amount is in token base units.
    function issueReward(
        address student,
        uint256 amount,
        string calldata reason
    ) external onlyRole(REWARDER_ROLE) {
        require(student != address(0), "Invalid student");
        require(amount > 0, "Zero reward");
        require(bytes(reason).length > 0, "Reason required");
        _mint(student, amount); // ERC20Capped checks cap; ERC20Pausable checks pause.
        emit RewardIssued(student, amount, msg.sender, reason);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function _update(address from, address to, uint256 value)
        internal
        override(ERC20, ERC20Capped, ERC20Pausable)
    {
        super._update(from, to, value);
    }
}
